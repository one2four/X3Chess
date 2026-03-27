const { WebSocketServer } = require('ws');
const engine = require('../shared/game-engine');
const { PLAYERS } = require('../shared/constants');

const PORT = Number(process.env.PORT) || 3100;
const wss = new WebSocketServer({ port: PORT });
const rooms = new Map();
const clientMeta = new WeakMap();

wss.on('connection', (socket) => {
  clientMeta.set(socket, {
    userId: '',
    nick: '',
    roomCode: '',
    seat: 0
  });

  socket.on('message', (raw) => {
    handleMessage(socket, raw.toString());
  });

  socket.on('close', () => {
    handleDisconnect(socket);
  });
});

console.log(`X3chess WebSocket server listening on ws://0.0.0.0:${PORT}`);

function handleMessage(socket, raw) {
  let packet;
  try {
    packet = JSON.parse(raw);
  } catch (error) {
    send(socket, 'error', {
      message: '消息格式错误'
    });
    return;
  }

  const payload = packet.payload || {};
  if (packet.type === 'createRoom') {
    handleCreateRoom(socket, payload);
    return;
  }
  if (packet.type === 'joinRoom') {
    handleJoinRoom(socket, payload);
    return;
  }
  if (packet.type === 'leaveRoom') {
    handleLeaveRoom(socket, payload);
    return;
  }
  if (packet.type === 'playerAction') {
    handlePlayerAction(socket, payload);
    return;
  }

  send(socket, 'error', {
    message: '未知消息类型'
  });
}

function handleCreateRoom(socket, payload) {
  const userId = normalizeUserId(payload.userId);
  const nick = normalizeNick(payload.nick);

  removeFromCurrentRoom(socket);

  const room = createRoom();
  const seat = PLAYERS.BLACK;
  room.players[seat] = {
    userId,
    nick,
    socket
  };

  const meta = clientMeta.get(socket);
  meta.userId = userId;
  meta.nick = nick;
  meta.roomCode = room.code;
  meta.seat = seat;

  rooms.set(room.code, room);
  send(socket, 'joined', {
    roomCode: room.code,
    yourSeat: seat
  });
  broadcastRoom(room);
}

function handleJoinRoom(socket, payload) {
  const roomCode = String(payload.roomCode || '').toUpperCase();
  const room = rooms.get(roomCode);
  if (!room) {
    send(socket, 'error', {
      message: '房间不存在'
    });
    return;
  }

  const userId = normalizeUserId(payload.userId);
  const nick = normalizeNick(payload.nick);

  removeFromCurrentRoom(socket);

  let seat = findSeatByUserId(room, userId);
  if (!seat) {
    if (!room.players[PLAYERS.BLACK]) {
      seat = PLAYERS.BLACK;
    } else if (!room.players[PLAYERS.WHITE]) {
      seat = PLAYERS.WHITE;
    } else {
      send(socket, 'error', {
        message: '房间已满'
      });
      return;
    }
  }

  room.players[seat] = {
    userId,
    nick,
    socket
  };

  const meta = clientMeta.get(socket);
  meta.userId = userId;
  meta.nick = nick;
  meta.roomCode = room.code;
  meta.seat = seat;

  send(socket, 'joined', {
    roomCode: room.code,
    yourSeat: seat
  });
  broadcastRoom(room);
}

function handleLeaveRoom(socket) {
  removeFromCurrentRoom(socket);
}

function handlePlayerAction(socket, payload) {
  const roomCode = String(payload.roomCode || '').toUpperCase();
  const room = rooms.get(roomCode);
  const meta = clientMeta.get(socket);

  if (!room) {
    send(socket, 'error', {
      message: '房间不存在'
    });
    return;
  }

  if (!meta || meta.roomCode !== room.code || !meta.seat) {
    send(socket, 'error', {
      message: '你当前不在该房间中'
    });
    return;
  }

  if (!room.players[PLAYERS.BLACK] || !room.players[PLAYERS.WHITE]) {
    send(socket, 'error', {
      message: '房间人数不足，无法开始'
    });
    return;
  }

  if (room.state.currentPlayer !== meta.seat) {
    send(socket, 'error', {
      message: '还没轮到你'
    });
    return;
  }

  const result = engine.applyAction(room.state, payload.action);
  if (!result.ok) {
    send(socket, 'error', {
      message: result.error
    });
    return;
  }

  room.state = result.state;
  room.version += 1;
  broadcastRoom(room);
}

function handleDisconnect(socket) {
  removeFromCurrentRoom(socket);
}

function removeFromCurrentRoom(socket) {
  const meta = clientMeta.get(socket);
  if (!meta || !meta.roomCode) {
    return;
  }

  const room = rooms.get(meta.roomCode);
  if (!room) {
    meta.roomCode = '';
    meta.seat = 0;
    return;
  }

  if (meta.seat && room.players[meta.seat] && room.players[meta.seat].socket === socket) {
    room.players[meta.seat] = null;
  } else {
    const seat = findSeatBySocket(room, socket);
    if (seat) {
      room.players[seat] = null;
    }
  }

  meta.roomCode = '';
  meta.seat = 0;

  if (!room.players[PLAYERS.BLACK] && !room.players[PLAYERS.WHITE]) {
    rooms.delete(room.code);
    return;
  }

  broadcastRoom(room);
}

function createRoom() {
  let code = generateRoomCode();
  while (rooms.has(code)) {
    code = generateRoomCode();
  }

  return {
    code,
    state: engine.createInitialState(),
    players: {
      1: null,
      2: null
    },
    version: 1
  };
}

function broadcastRoom(room) {
  [PLAYERS.BLACK, PLAYERS.WHITE].forEach((seat) => {
    const player = room.players[seat];
    if (!player || !player.socket || player.socket.readyState !== 1) {
      return;
    }
    send(player.socket, 'roomUpdate', serializeRoom(room, player.userId));
  });
}

function serializeRoom(room, userId) {
  return {
    roomCode: room.code,
    yourSeat: findSeatByUserId(room, userId),
    roomReady: Boolean(room.players[PLAYERS.BLACK] && room.players[PLAYERS.WHITE]),
    state: room.state,
    version: room.version,
    players: {
      1: room.players[PLAYERS.BLACK]
        ? {
            userId: room.players[PLAYERS.BLACK].userId,
            nick: room.players[PLAYERS.BLACK].nick
          }
        : null,
      2: room.players[PLAYERS.WHITE]
        ? {
            userId: room.players[PLAYERS.WHITE].userId,
            nick: room.players[PLAYERS.WHITE].nick
          }
        : null
    }
  };
}

function findSeatByUserId(room, userId) {
  if (room.players[PLAYERS.BLACK] && room.players[PLAYERS.BLACK].userId === userId) {
    return PLAYERS.BLACK;
  }
  if (room.players[PLAYERS.WHITE] && room.players[PLAYERS.WHITE].userId === userId) {
    return PLAYERS.WHITE;
  }
  return 0;
}

function findSeatBySocket(room, socket) {
  if (room.players[PLAYERS.BLACK] && room.players[PLAYERS.BLACK].socket === socket) {
    return PLAYERS.BLACK;
  }
  if (room.players[PLAYERS.WHITE] && room.players[PLAYERS.WHITE].socket === socket) {
    return PLAYERS.WHITE;
  }
  return 0;
}

function send(socket, type, payload) {
  if (!socket || socket.readyState !== 1) {
    return;
  }
  socket.send(JSON.stringify({
    type,
    payload
  }));
}

function generateRoomCode() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

function normalizeUserId(userId) {
  return String(userId || '').trim() || `guest_${Date.now()}`;
}

function normalizeNick(nick) {
  return String(nick || '棋手').trim().slice(0, 12) || '棋手';
}
