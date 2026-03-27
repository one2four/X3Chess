const engine = require('../../shared/game-engine');
const { ACTIONS, PHASES, PLAYERS } = require('../../shared/constants');
const { loadSettings } = require('../../utils/storage');
const { getVisualTheme } = require('../../utils/themes');
const { trigger } = require('../../utils/audio');
const { chooseAction } = require('../../utils/ai');
const { OnlineClient } = require('../../utils/network');
const initialSettings = loadSettings();
const initialTheme = getVisualTheme(initialSettings);

const MODE_LABELS = {
  local: '本地双人',
  ai: '人机对战',
  online: '联网对战'
};

Page({
  data: {
    mode: 'local',
    modeLabel: MODE_LABELS.local,
    settings: initialSettings,
    theme: initialTheme,
    pageStyle: `background:${initialTheme.boardTheme.pageBackground};color:${initialTheme.boardTheme.text};`,
    panelStyle: `background:${initialTheme.boardTheme.panelBackground};color:${initialTheme.boardTheme.text};`,
    state: engine.createInitialState(),
    selectedIdx: -1,
    hints: [],
    statusText: '',
    hintText: '',
    phaseText: '',
    blackStatsText: '',
    whiteStatsText: '',
    blockedCount: 0,
    canTapBoard: true,
    busyText: '',
    aiPlayer: PLAYERS.WHITE,
    roomCode: '',
    joinCode: '',
    roomReady: false,
    onlineSeat: 0,
    roomStatus: '未连接联机服务',
    socketConnected: false,
    blackPlayerName: '等待玩家',
    whitePlayerName: '等待玩家'
  },

  onLoad(options) {
    this.mode = options.mode || 'local';
    this.handleSocketStatus = this.handleSocketStatus.bind(this);
    this.handleSocketError = this.handleSocketError.bind(this);
    this.handleRoomUpdate = this.handleRoomUpdate.bind(this);
    this.handleRoomJoined = this.handleRoomJoined.bind(this);

    this.refreshTheme();
    this.initializeGame();

    if (this.mode === 'online') {
      this.bindClient();
    }
  },

  onShow() {
    this.refreshTheme();
    this.refreshViewState(this.data.state, this.data.selectedIdx);
  },

  onUnload() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
    }
    this.unbindClient();
  },

  refreshTheme() {
    const settings = loadSettings();
    const theme = getVisualTheme(settings);
    this.setData({
      settings,
      theme,
      pageStyle: `background:${theme.boardTheme.pageBackground};color:${theme.boardTheme.text};`,
      panelStyle: `background:${theme.boardTheme.panelBackground};color:${theme.boardTheme.text};`,
      mode: this.mode,
      modeLabel: MODE_LABELS[this.mode] || MODE_LABELS.local
    });
  },

  initializeGame() {
    const state = engine.createInitialState();
    this.refreshViewState(state, -1);
    if (this.mode === 'ai' && state.currentPlayer === this.data.aiPlayer) {
      this.scheduleAiTurn();
    }
  },

  refreshViewState(state, selectedIdx) {
    const safeSelected = typeof selectedIdx === 'number' ? selectedIdx : -1;
    const hints = this.getHints(state, safeSelected);
    const isHumanTurn = this.isHumanTurn(state);
    const statusText = this.buildStatusText(state);
    const hintText = this.buildHintText(state, safeSelected, isHumanTurn);

    this.setData({
      state,
      selectedIdx: safeSelected,
      hints,
      statusText,
      hintText,
      phaseText: state.phase === PHASES.PLACING ? '下棋阶段' : '走棋阶段',
      blackStatsText: `待下 ${state.hands[PLAYERS.BLACK]} · 盘上 ${state.onBoard[PLAYERS.BLACK]}`,
      whiteStatsText: `待下 ${state.hands[PLAYERS.WHITE]} · 盘上 ${state.onBoard[PLAYERS.WHITE]}`,
      blockedCount: engine.countBlockedPoints(state),
      canTapBoard: !state.winner && isHumanTurn && !(this.mode === 'online' && !this.data.roomReady)
    });
  },

  buildStatusText(state) {
    if (this.mode === 'online' && !this.data.roomReady) {
      return this.data.roomCode ? `房间 ${this.data.roomCode} 等待另一位玩家加入` : '创建房间或输入房间号加入';
    }

    if (state.winner) {
      return `${engine.getPlayerName(state.winner)}获胜`;
    }

    if (this.mode === 'online' && this.data.onlineSeat && state.currentPlayer !== this.data.onlineSeat) {
      return `等待对手行动 · ${engine.describeState(state)}`;
    }

    return engine.describeState(state);
  },

  buildHintText(state, selectedIdx, isHumanTurn) {
    if (state.winner) {
      return '点击下方按钮可以重新开始或切换模式。';
    }
    if (this.mode === 'online' && !this.data.roomReady) {
      return '联机模式下，双方进入同一房间后自动开始。';
    }
    if (!isHumanTurn) {
      return this.mode === 'ai' ? 'AI 正在思考下一步。' : '当前回合由对手操作。';
    }
    if (state.pendingRemoval) {
      return '你已经成三，请揪掉对方一枚未成三的棋子。';
    }
    if (state.phase === PHASES.PLACING) {
      return '点击空位落子。下棋阶段被揪掉的位置会显示红叉，直到进入走棋阶段才重新开放。';
    }
    if (selectedIdx !== -1) {
      return '已选中己方棋子，请点击相邻空位完成走棋。';
    }
    return '先点选己方棋子，再点相邻空位。重复点击可取消选中。';
  },

  getHints(state, selectedIdx) {
    if (!this.isHumanTurn(state)) {
      return [];
    }
    if (state.pendingRemoval) {
      return engine.getRemovablePieces(state, state.currentPlayer);
    }
    if (state.phase === PHASES.MOVING && selectedIdx !== -1) {
      return engine.getLegalMoves(state)
        .filter((move) => move.from === selectedIdx)
        .map((move) => move.to);
    }
    return [];
  },

  isHumanTurn(state) {
    if (state.winner) {
      return false;
    }
    if (this.mode === 'local') {
      return true;
    }
    if (this.mode === 'ai') {
      return state.currentPlayer !== this.data.aiPlayer;
    }
    return Boolean(this.data.roomReady && this.data.onlineSeat && state.currentPlayer === this.data.onlineSeat);
  },

  handleSlotTap(event) {
    if (!this.data.canTapBoard) {
      return;
    }

    const index = Number(event.detail.index);
    const state = this.data.state;
    const board = state.board;

    if (state.pendingRemoval) {
      this.submitAction({
        type: ACTIONS.REMOVE,
        index
      });
      return;
    }

    if (state.phase === PHASES.PLACING) {
      this.submitAction({
        type: ACTIONS.PLACE,
        index
      });
      return;
    }

    if (board[index] === state.currentPlayer) {
      const nextSelected = this.data.selectedIdx === index ? -1 : index;
      this.refreshViewState(state, nextSelected);
      return;
    }

    if (board[index] === PLAYERS.NONE && this.data.selectedIdx !== -1) {
      this.submitAction({
        type: ACTIONS.MOVE,
        from: this.data.selectedIdx,
        to: index
      });
    }
  },

  submitAction(action) {
    if (this.mode === 'online') {
      this.sendOnlineAction(action);
      return;
    }
    this.applyLocalAction(action);
  },

  applyLocalAction(action) {
    const previous = engine.cloneState(this.data.state);
    const result = engine.applyAction(this.data.state, action);
    if (!result.ok) {
      wx.showToast({
        title: result.error,
        icon: 'none'
      });
      return;
    }

    this.playActionAudio(previous, action, result.state);
    this.refreshViewState(result.state, -1);
    this.setData({
      busyText: ''
    });

    if (this.mode === 'ai') {
      this.scheduleAiTurn();
    }
  },

  playActionAudio(previous, action, nextState) {
    if (action.type === ACTIONS.REMOVE) {
      trigger('capture');
    } else {
      trigger('place');
    }

    if (!previous.pendingRemoval && nextState.pendingRemoval) {
      trigger('mill');
    }
    if (!previous.winner && nextState.winner) {
      trigger('win');
    }
  },

  scheduleAiTurn() {
    if (this.mode !== 'ai') {
      return;
    }
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
    }
    if (this.data.state.winner || this.data.state.currentPlayer !== this.data.aiPlayer) {
      return;
    }

    this.setData({
      busyText: 'AI 思考中...'
    });

    this.aiTimer = setTimeout(() => {
      const currentState = this.data.state;
      if (currentState.winner || currentState.currentPlayer !== this.data.aiPlayer) {
        this.setData({
          busyText: ''
        });
        return;
      }

      const action = chooseAction(currentState, {
        player: this.data.aiPlayer
      });

      if (!action) {
        this.setData({
          busyText: 'AI 暂无可用操作'
        });
        return;
      }

      const previous = engine.cloneState(currentState);
      const result = engine.applyAction(currentState, action);
      if (!result.ok) {
        this.setData({
          busyText: result.error
        });
        return;
      }

      this.playActionAudio(previous, action, result.state);
      this.refreshViewState(result.state, -1);
      this.setData({
        busyText: ''
      });

      if (!result.state.winner && result.state.currentPlayer === this.data.aiPlayer) {
        this.scheduleAiTurn();
      }
    }, 380);
  },

  resetGame() {
    if (this.mode === 'online') {
      wx.showToast({
        title: '联机房间请重新创建或重新加入',
        icon: 'none'
      });
      return;
    }
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
    }
    this.initializeGame();
  },

  bindJoinCode(event) {
    this.setData({
      joinCode: (event.detail.value || '').toUpperCase()
    });
  },

  bindClient() {
    const app = getApp();
    let client = app.globalData.networkClient;
    if (!client) {
      client = new OnlineClient();
      app.setNetworkClient(client);
    }

    if (this.client === client) {
      return;
    }

    this.unbindClient();
    this.client = client;
    client.on('status', this.handleSocketStatus);
    client.on('error', this.handleSocketError);
    client.on('roomUpdate', this.handleRoomUpdate);
    client.on('joined', this.handleRoomJoined);
  },

  unbindClient() {
    if (!this.client) {
      return;
    }
    this.client.off('status', this.handleSocketStatus);
    this.client.off('error', this.handleSocketError);
    this.client.off('roomUpdate', this.handleRoomUpdate);
    this.client.off('joined', this.handleRoomJoined);
    this.client = null;
  },

  connectAndRun(callback) {
    this.bindClient();
    const client = this.client;
    const socketUrl = this.data.settings.network.socketUrl;

    client.connect(socketUrl).then(() => {
      callback();
    }).catch(() => {
      wx.showToast({
        title: '联机服务连接失败',
        icon: 'none'
      });
    });
  },

  createRoom() {
    this.connectAndRun(() => {
      const app = getApp();
      this.client.createRoom({
        userId: app.globalData.userId,
        nick: this.data.settings.profile.nick
      });
    });
  },

  joinRoom() {
    if (!this.data.joinCode) {
      wx.showToast({
        title: '请输入房间号',
        icon: 'none'
      });
      return;
    }

    this.connectAndRun(() => {
      const app = getApp();
      this.client.joinRoom({
        userId: app.globalData.userId,
        nick: this.data.settings.profile.nick,
        roomCode: this.data.joinCode
      });
    });
  },

  leaveRoom() {
    if (!this.client || !this.data.roomCode) {
      return;
    }

    this.client.leaveRoom({
      userId: getApp().globalData.userId,
      roomCode: this.data.roomCode
    });

    const nextState = engine.createInitialState();
    this.setData({
      roomCode: '',
      roomReady: false,
      onlineSeat: 0,
      blackPlayerName: '等待玩家',
      whitePlayerName: '等待玩家',
      roomStatus: '已离开房间'
    });
    this.refreshViewState(nextState, -1);
  },

  sendOnlineAction(action) {
    if (!this.data.roomReady || !this.data.roomCode || !this.client) {
      return;
    }
    if (this.data.state.currentPlayer !== this.data.onlineSeat) {
      wx.showToast({
        title: '还没轮到你',
        icon: 'none'
      });
      return;
    }

    this.client.sendAction({
      userId: getApp().globalData.userId,
      roomCode: this.data.roomCode,
      action
    });
  },

  handleSocketStatus(payload) {
    this.setData({
      socketConnected: payload.connected,
      roomStatus: payload.text
    });
  },

  handleSocketError(payload) {
    this.setData({
      roomStatus: payload.message || '联机服务异常'
    });
    wx.showToast({
      title: payload.message || '联机服务异常',
      icon: 'none'
    });
  },

  handleRoomJoined(payload) {
    this.setData({
      roomCode: payload.roomCode,
      onlineSeat: payload.yourSeat
    });
  },

  handleRoomUpdate(payload) {
    const previousReady = this.data.roomReady;
    const nextState = payload.state || engine.createInitialState();
    this.setData({
      roomCode: payload.roomCode || '',
      roomReady: Boolean(payload.roomReady),
      onlineSeat: payload.yourSeat || this.data.onlineSeat,
      blackPlayerName: payload.players && payload.players[PLAYERS.BLACK] ? payload.players[PLAYERS.BLACK].nick : '等待玩家',
      whitePlayerName: payload.players && payload.players[PLAYERS.WHITE] ? payload.players[PLAYERS.WHITE].nick : '等待玩家',
      roomStatus: payload.roomReady ? '对战已开始' : '等待另一位玩家加入'
    }, () => {
      this.refreshViewState(nextState, -1);
    });

    if (!previousReady && payload.roomReady) {
      trigger('battleStart');
    }
  }
});
