const engine = require('../shared/game-engine');
const { ACTIONS, PHASES, PLAYERS } = require('../shared/constants');
const { getVisualTheme } = require('../utils/themes');
const { trigger } = require('../utils/audio');
const { AI_DIFFICULTIES, chooseAction, getDifficultyProfile } = require('../utils/ai');
const { OnlineClient } = require('../utils/network');

const MODE_LABELS = {
  local: '本地双人',
  ai: '人机对战',
  online: '联网对战'
};

class MatchController {
  constructor(services) {
    this.services = services;
    this.mode = 'local';
    this.client = null;
    this.aiTimer = null;
    this.onChange = null;
    this.onPiecePlaced = null;
    this.onGameReset = null;

    this.handleSocketStatus = this.handleSocketStatus.bind(this);
    this.handleSocketError = this.handleSocketError.bind(this);
    this.handleRoomUpdate = this.handleRoomUpdate.bind(this);
    this.handleRoomJoined = this.handleRoomJoined.bind(this);

    const settings = this.services.getSettings();
    const theme = getVisualTheme(settings);

    this.view = {
      mode: 'local',
      modeLabel: MODE_LABELS.local,
      settings,
      theme,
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
      aiDifficulty: settings.gameplay.aiDifficulty,
      aiDifficultyLabel: getDifficultyProfile(settings.gameplay.aiDifficulty).label,
      roomCode: '',
      joinCode: '',
      roomReady: false,
      onlineSeat: 0,
      roomStatus: '未连接联机服务',
      socketConnected: false,
      blackPlayerName: '等待玩家',
      whitePlayerName: '等待玩家'
    };

    this.refreshViewState(this.view.state, -1);
  }

  notify() {
    if (typeof this.onChange === 'function') {
      this.onChange(this.view);
    }
  }

  getViewModel() {
    return this.view;
  }

  start(mode) {
    this.clearAiTimer();

    if (this.mode === 'online' && mode !== 'online') {
      this.shutdownOnlineSession();
    }

    this.mode = mode || 'local';
    this.view.mode = this.mode;
    this.view.modeLabel = MODE_LABELS[this.mode] || MODE_LABELS.local;
    this.view.joinCode = '';
    this.view.busyText = '';

    if (this.mode === 'online') {
      this.bindClient();
    } else {
      this.resetOnlineView();
    }

    this.refreshTheme();
    this.initializeGame();
    this.notify();
  }

  leaveScene() {
    this.clearAiTimer();
    if (this.mode === 'online') {
      this.shutdownOnlineSession();
    } else {
      this.unbindClient();
    }
  }

  refreshTheme() {
    const settings = this.services.getSettings();
    const difficulty = getDifficultyProfile(settings.gameplay.aiDifficulty);

    this.view.settings = settings;
    this.view.theme = getVisualTheme(settings);
    this.view.mode = this.mode;
    this.view.modeLabel = MODE_LABELS[this.mode] || MODE_LABELS.local;
    this.view.aiDifficulty = settings.gameplay.aiDifficulty;
    this.view.aiDifficultyLabel = difficulty.label;
    this.notify();
  }

  initializeGame() {
    const state = engine.createInitialState();
    this.refreshViewState(state, -1);
    if (this.mode === 'ai' && state.currentPlayer === this.view.aiPlayer) {
      this.scheduleAiTurn();
    }
  }

  refreshViewState(state, selectedIdx) {
    const safeSelected = typeof selectedIdx === 'number' ? selectedIdx : -1;
    const hints = this.getHints(state, safeSelected);
    const isHumanTurn = this.isHumanTurn(state);

    this.view.state = state;
    this.view.selectedIdx = safeSelected;
    this.view.hints = hints;
    this.view.statusText = this.buildStatusText(state);
    this.view.hintText = this.buildHintText(state, safeSelected, isHumanTurn);
    this.view.phaseText = state.phase === PHASES.PLACING ? '下棋阶段' : '走棋阶段';
    this.view.blackStatsText = `待下 ${state.hands[PLAYERS.BLACK]} · 盘上 ${state.onBoard[PLAYERS.BLACK]}`;
    this.view.whiteStatsText = `待下 ${state.hands[PLAYERS.WHITE]} · 盘上 ${state.onBoard[PLAYERS.WHITE]}`;
    this.view.blockedCount = engine.countBlockedPoints(state);
    this.view.canTapBoard = !state.winner && isHumanTurn && !(this.mode === 'online' && !this.view.roomReady);
    this.notify();
  }

  buildStatusText(state) {
    if (this.mode === 'online' && !this.view.roomReady) {
      return this.view.roomCode
        ? `房间 ${this.view.roomCode} 等待另一位玩家加入`
        : '创建房间或输入房间号加入';
    }

    if (state.winner) {
      return `${engine.getPlayerName(state.winner)}获胜`;
    }

    if (this.mode === 'online' && this.view.onlineSeat && state.currentPlayer !== this.view.onlineSeat) {
      return `等待对手行动 · ${engine.describeState(state)}`;
    }

    if (this.mode === 'ai' && state.currentPlayer === this.view.aiPlayer) {
      return `AI ${this.view.aiDifficultyLabel} · ${engine.describeState(state)}`;
    }

    return engine.describeState(state);
  }

  buildHintText(state, selectedIdx, isHumanTurn) {
    if (state.winner) {
      return '可以重新开始，或返回首页切换模式。';
    }
    if (this.mode === 'online' && !this.view.roomReady) {
      return '联机模式下，双方进入同一房间后会自动开始。';
    }
    if (!isHumanTurn) {
      return this.mode === 'ai'
        ? `AI 正在思考下一步，当前为${this.view.aiDifficultyLabel}。`
        : '当前回合由对手操作。';
    }
    if (state.pendingRemoval) {
      return '你已经成三，请揪掉对方一枚未成三的棋子。';
    }
    if (state.phase === PHASES.PLACING) {
      return '点击空位落子。下棋阶段被揪掉的位置会暂时显示红叉。';
    }
    if (selectedIdx !== -1) {
      return '已选中己方棋子，请点击相邻空位完成走棋。';
    }
    return '先点选己方棋子，再点相邻空位。重复点击可取消选中。';
  }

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
  }

  isHumanTurn(state) {
    if (state.winner) {
      return false;
    }
    if (this.mode === 'local') {
      return true;
    }
    if (this.mode === 'ai') {
      return state.currentPlayer !== this.view.aiPlayer;
    }
    return Boolean(this.view.roomReady && this.view.onlineSeat && state.currentPlayer === this.view.onlineSeat);
  }

  handleBoardSlot(index) {
    if (!this.view.canTapBoard) {
      return;
    }

    const state = this.view.state;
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
      const nextSelected = this.view.selectedIdx === index ? -1 : index;
      this.refreshViewState(state, nextSelected);
      return;
    }

    if (board[index] === PLAYERS.NONE && this.view.selectedIdx !== -1) {
      this.submitAction({
        type: ACTIONS.MOVE,
        from: this.view.selectedIdx,
        to: index
      });
    }
  }

  submitAction(action) {
    if (this.mode === 'online') {
      this.sendOnlineAction(action);
      return;
    }
    this.applyLocalAction(action);
  }

  applyLocalAction(action) {
    const previous = engine.cloneState(this.view.state);
    const result = engine.applyAction(this.view.state, action);
    if (!result.ok) {
      this.services.showToast(result.error);
      return;
    }

    this.playActionAudio(previous, action, result.state);
    this.view.busyText = '';
    this.refreshViewState(result.state, -1);

    if (typeof this.onPiecePlaced === 'function') {
      let animIndex = -1;
      if (action.type === ACTIONS.PLACE) {
        animIndex = action.index;
      } else if (action.type === ACTIONS.MOVE) {
        animIndex = action.to;
      }
      if (animIndex !== -1) {
        this.onPiecePlaced(animIndex);
      }
    }

    if (this.mode === 'ai') {
      this.scheduleAiTurn();
    }
  }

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
  }

  clearAiTimer() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  scheduleAiTurn() {
    if (this.mode !== 'ai') {
      return;
    }

    this.clearAiTimer();
    if (this.view.state.winner || this.view.state.currentPlayer !== this.view.aiPlayer) {
      return;
    }

    this.view.busyText = `${this.view.aiDifficultyLabel} AI 思考中...`;
    this.notify();

    this.aiTimer = setTimeout(() => {
      const currentState = this.view.state;
      if (currentState.winner || currentState.currentPlayer !== this.view.aiPlayer) {
        this.view.busyText = '';
        this.notify();
        return;
      }

      const action = chooseAction(currentState, {
        player: this.view.aiPlayer,
        difficulty: this.view.aiDifficulty
      });

      if (!action) {
        this.view.busyText = 'AI 暂无可用操作';
        this.notify();
        return;
      }

      const previous = engine.cloneState(currentState);
      const result = engine.applyAction(currentState, action);
      if (!result.ok) {
        this.view.busyText = result.error;
        this.notify();
        return;
      }

      this.playActionAudio(previous, action, result.state);
      this.view.busyText = '';
      this.refreshViewState(result.state, -1);

      if (!result.state.winner && result.state.currentPlayer === this.view.aiPlayer) {
        this.scheduleAiTurn();
      }
    }, this.view.aiDifficulty === 'high' ? 480 : 320);
  }

  resetGame() {
    if (this.mode === 'online') {
      this.services.showToast('联机房间请重新创建或重新加入');
      return;
    }
    this.clearAiTimer();
    this.initializeGame();
    if (typeof this.onGameReset === 'function') {
      this.onGameReset();
    }
  }

  setJoinCode(value) {
    this.view.joinCode = String(value || '').trim().toUpperCase();
    this.notify();
  }

  bindClient() {
    let client = this.services.getNetworkClient();
    if (!client) {
      client = new OnlineClient();
      this.services.setNetworkClient(client);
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
  }

  unbindClient() {
    if (!this.client) {
      return;
    }
    this.client.off('status', this.handleSocketStatus);
    this.client.off('error', this.handleSocketError);
    this.client.off('roomUpdate', this.handleRoomUpdate);
    this.client.off('joined', this.handleRoomJoined);
    this.client = null;
  }

  resetOnlineView() {
    this.view.roomCode = '';
    this.view.roomReady = false;
    this.view.onlineSeat = 0;
    this.view.roomStatus = '未连接联机服务';
    this.view.socketConnected = false;
    this.view.blackPlayerName = '等待玩家';
    this.view.whitePlayerName = '等待玩家';
  }

  shutdownOnlineSession() {
    if (this.client && this.view.roomCode) {
      this.client.leaveRoom({
        userId: this.services.getUserId(),
        roomCode: this.view.roomCode
      });
    }

    if (this.client) {
      this.client.close();
    }

    this.unbindClient();
    this.resetOnlineView();
    this.notify();
  }

  connectAndRun(callback) {
    this.bindClient();
    const client = this.client;
    const socketUrl = this.view.settings.network.socketUrl;

    client.connect(socketUrl).then(() => {
      callback();
    }).catch(() => {
      this.services.showToast('联机服务连接失败');
    });
  }

  createRoom() {
    this.connectAndRun(() => {
      this.client.createRoom({
        userId: this.services.getUserId(),
        nick: this.view.settings.profile.nick
      });
    });
  }

  joinRoom(code) {
    if (code) {
      this.setJoinCode(code);
    }
    if (!this.view.joinCode) {
      this.services.showToast('请输入房间号');
      return;
    }

    this.connectAndRun(() => {
      this.client.joinRoom({
        userId: this.services.getUserId(),
        nick: this.view.settings.profile.nick,
        roomCode: this.view.joinCode
      });
    });
  }

  leaveRoom() {
    if (!this.client || !this.view.roomCode) {
      return;
    }

    this.client.leaveRoom({
      userId: this.services.getUserId(),
      roomCode: this.view.roomCode
    });

    this.resetOnlineView();
    this.view.roomStatus = '已离开房间';
    this.refreshViewState(engine.createInitialState(), -1);
  }

  sendOnlineAction(action) {
    if (!this.view.roomReady || !this.view.roomCode || !this.client) {
      return;
    }
    if (this.view.state.currentPlayer !== this.view.onlineSeat) {
      this.services.showToast('还没轮到你');
      return;
    }

    this.client.sendAction({
      userId: this.services.getUserId(),
      roomCode: this.view.roomCode,
      action
    });
  }

  handleSocketStatus(payload) {
    this.view.socketConnected = Boolean(payload.connected);
    this.view.roomStatus = payload.text;
    this.notify();
  }

  handleSocketError(payload) {
    this.view.roomStatus = payload.message || '联机服务异常';
    this.notify();
    this.services.showToast(payload.message || '联机服务异常');
  }

  handleRoomJoined(payload) {
    this.view.roomCode = payload.roomCode;
    this.view.onlineSeat = payload.yourSeat;
    this.notify();
  }

  handleRoomUpdate(payload) {
    const previousReady = this.view.roomReady;
    const nextState = payload.state || engine.createInitialState();
    this.view.roomCode = payload.roomCode || '';
    this.view.roomReady = Boolean(payload.roomReady);
    this.view.onlineSeat = payload.yourSeat || this.view.onlineSeat;
    this.view.blackPlayerName = payload.players && payload.players[PLAYERS.BLACK]
      ? payload.players[PLAYERS.BLACK].nick
      : '等待玩家';
    this.view.whitePlayerName = payload.players && payload.players[PLAYERS.WHITE]
      ? payload.players[PLAYERS.WHITE].nick
      : '等待玩家';
    this.view.roomStatus = payload.roomReady ? '对战已开始' : '等待另一位玩家加入';
    this.refreshViewState(nextState, -1);

    if (!previousReady && payload.roomReady) {
      trigger('battleStart');
    }
  }
}

module.exports = {
  AI_DIFFICULTIES,
  MatchController,
  MODE_LABELS
};
