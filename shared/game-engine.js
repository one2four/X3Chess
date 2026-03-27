const { ACTIONS, ADJACENCY, MILLS, PHASES, PLAYERS, PLAYER_NAMES } = require('./constants');

function createInitialState(overrides) {
  const baseState = {
    board: Array(24).fill(PLAYERS.NONE),
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.PLACING,
    hands: {
      1: 9,
      2: 9
    },
    onBoard: {
      1: 0,
      2: 0
    },
    pendingRemoval: false,
    winner: PLAYERS.NONE,
    turnCount: 1,
    lastAction: null
  };

  return normalizeState(mergeState(baseState, overrides || {}));
}

function mergeState(base, overrides) {
  const next = cloneState(base);
  if (!overrides) {
    return next;
  }

  Object.keys(overrides).forEach((key) => {
    if (key === 'hands' || key === 'onBoard') {
      next[key] = Object.assign({}, next[key], overrides[key] || {});
    } else if (key === 'board') {
      next.board = (overrides.board || []).slice();
    } else {
      next[key] = overrides[key];
    }
  });

  return next;
}

function normalizeState(state) {
  const next = cloneState(state);
  if (!Array.isArray(next.board) || next.board.length !== 24) {
    next.board = Array(24).fill(PLAYERS.NONE);
  }
  next.hands = {
    1: Number(next.hands[1]) || 0,
    2: Number(next.hands[2]) || 0
  };
  next.onBoard = {
    1: Number(next.onBoard[1]) || 0,
    2: Number(next.onBoard[2]) || 0
  };
  next.currentPlayer = next.currentPlayer === PLAYERS.WHITE ? PLAYERS.WHITE : PLAYERS.BLACK;
  next.phase = next.phase === PHASES.MOVING ? PHASES.MOVING : PHASES.PLACING;
  next.pendingRemoval = Boolean(next.pendingRemoval);
  next.winner = next.winner === PLAYERS.WHITE ? PLAYERS.WHITE : (next.winner === PLAYERS.BLACK ? PLAYERS.BLACK : PLAYERS.NONE);
  next.turnCount = Number(next.turnCount) || 1;
  next.lastAction = next.lastAction || null;
  return next;
}

function cloneState(state) {
  return {
    board: (state.board || []).slice(),
    currentPlayer: state.currentPlayer,
    phase: state.phase,
    hands: {
      1: state.hands ? state.hands[1] : 0,
      2: state.hands ? state.hands[2] : 0
    },
    onBoard: {
      1: state.onBoard ? state.onBoard[1] : 0,
      2: state.onBoard ? state.onBoard[2] : 0
    },
    pendingRemoval: Boolean(state.pendingRemoval),
    winner: state.winner || PLAYERS.NONE,
    turnCount: state.turnCount || 1,
    lastAction: state.lastAction ? Object.assign({}, state.lastAction) : null
  };
}

function getOpponent(player) {
  return player === PLAYERS.BLACK ? PLAYERS.WHITE : PLAYERS.BLACK;
}

function getPlayerName(player) {
  return PLAYER_NAMES[player] || '未知方';
}

function isPartOfMill(state, player, index) {
  return MILLS.some((mill) => {
    return mill.indexOf(index) !== -1 && mill.every((pointIndex) => state.board[pointIndex] === player);
  });
}

function getRemovablePieces(state, byPlayer) {
  const opponent = getOpponent(byPlayer);
  const opponentPieces = [];

  state.board.forEach((cell, index) => {
    if (cell === opponent) {
      opponentPieces.push(index);
    }
  });

  const removable = opponentPieces.filter((index) => !isPartOfMill(state, opponent, index));
  return removable.length ? removable : opponentPieces;
}

function canRemovePiece(state, byPlayer, index) {
  return getRemovablePieces(state, byPlayer).indexOf(index) !== -1;
}

function getLegalPlacements(state, player) {
  const actor = player || state.currentPlayer;
  if (state.winner || state.pendingRemoval || state.phase !== PHASES.PLACING || actor !== state.currentPlayer) {
    return [];
  }

  const placements = [];
  state.board.forEach((cell, index) => {
    if (cell === PLAYERS.NONE) {
      placements.push(index);
    }
  });
  return placements;
}

function getLegalMoves(state, player) {
  const actor = player || state.currentPlayer;
  if (state.winner || state.pendingRemoval || state.phase !== PHASES.MOVING || actor !== state.currentPlayer) {
    return [];
  }

  const moves = [];
  state.board.forEach((cell, fromIndex) => {
    if (cell !== actor) {
      return;
    }
    (ADJACENCY[fromIndex] || []).forEach((toIndex) => {
      if (state.board[toIndex] === PLAYERS.NONE) {
        moves.push({
          type: ACTIONS.MOVE,
          from: fromIndex,
          to: toIndex
        });
      }
    });
  });

  return moves;
}

function getLegalActions(state, player) {
  const actor = player || state.currentPlayer;
  if (state.winner || actor !== state.currentPlayer) {
    return [];
  }

  if (state.pendingRemoval) {
    return getRemovablePieces(state, actor).map((index) => {
      return {
        type: ACTIONS.REMOVE,
        index
      };
    });
  }

  if (state.phase === PHASES.PLACING) {
    return getLegalPlacements(state, actor).map((index) => {
      return {
        type: ACTIONS.PLACE,
        index
      };
    });
  }

  return getLegalMoves(state, actor);
}

function advanceTurn(state) {
  if (state.phase === PHASES.PLACING && state.hands[PLAYERS.BLACK] === 0 && state.hands[PLAYERS.WHITE] === 0) {
    state.phase = PHASES.MOVING;
    state.board = state.board.map((cell) => {
      return cell === PLAYERS.BLOCKED ? PLAYERS.NONE : cell;
    });
  }

  if (!state.winner) {
    state.currentPlayer = getOpponent(state.currentPlayer);
    state.turnCount += 1;
  }
}

function validateAction(state, action) {
  if (!action || !action.type) {
    return {
      ok: false,
      error: '缺少操作类型'
    };
  }

  if (state.winner) {
    return {
      ok: false,
      error: '对局已结束'
    };
  }

  const player = state.currentPlayer;

  if (state.pendingRemoval && action.type !== ACTIONS.REMOVE) {
    return {
      ok: false,
      error: '当前必须先揪掉对方一枚棋子'
    };
  }

  if (!state.pendingRemoval && action.type === ACTIONS.REMOVE) {
    return {
      ok: false,
      error: '当前没有可揪掉的棋子'
    };
  }

  if (action.type === ACTIONS.PLACE) {
    if (state.phase !== PHASES.PLACING) {
      return {
        ok: false,
        error: '当前不是下棋阶段'
      };
    }
    if (state.hands[player] <= 0) {
      return {
        ok: false,
        error: '当前玩家已经没有可下的棋子'
      };
    }
    if (state.board[action.index] !== PLAYERS.NONE) {
      return {
        ok: false,
        error: state.board[action.index] === PLAYERS.BLOCKED ? '该位置在下棋阶段被封锁' : '该位置已经有棋子'
      };
    }
    return { ok: true };
  }

  if (action.type === ACTIONS.MOVE) {
    if (state.phase !== PHASES.MOVING) {
      return {
        ok: false,
        error: '当前不是走棋阶段'
      };
    }
    if (state.board[action.from] !== player) {
      return {
        ok: false,
        error: '起点不是当前玩家的棋子'
      };
    }
    if (state.board[action.to] !== PLAYERS.NONE) {
      return {
        ok: false,
        error: '终点不是空位'
      };
    }
    if ((ADJACENCY[action.from] || []).indexOf(action.to) === -1) {
      return {
        ok: false,
        error: '只能沿相邻线段移动一步'
      };
    }
    return { ok: true };
  }

  if (action.type === ACTIONS.REMOVE) {
    if (!canRemovePiece(state, player, action.index)) {
      return {
        ok: false,
        error: '该棋子当前不能被揪掉'
      };
    }
    return { ok: true };
  }

  return {
    ok: false,
    error: '未知操作类型'
  };
}

function applyAction(state, action) {
  const validation = validateAction(state, action);
  if (!validation.ok) {
    return {
      ok: false,
      error: validation.error
    };
  }

  const next = cloneState(state);
  const player = next.currentPlayer;
  const opponent = getOpponent(player);

  if (action.type === ACTIONS.PLACE) {
    next.board[action.index] = player;
    next.hands[player] -= 1;
    next.onBoard[player] += 1;
    next.lastAction = {
      type: ACTIONS.PLACE,
      player,
      index: action.index
    };

    if (isPartOfMill(next, player, action.index)) {
      next.pendingRemoval = true;
    } else {
      advanceTurn(next);
    }

    return {
      ok: true,
      state: next
    };
  }

  if (action.type === ACTIONS.MOVE) {
    next.board[action.from] = PLAYERS.NONE;
    next.board[action.to] = player;
    next.lastAction = {
      type: ACTIONS.MOVE,
      player,
      from: action.from,
      to: action.to
    };

    if (isPartOfMill(next, player, action.to)) {
      next.pendingRemoval = true;
    } else {
      advanceTurn(next);
    }

    return {
      ok: true,
      state: next
    };
  }

  next.board[action.index] = next.phase === PHASES.PLACING ? PLAYERS.BLOCKED : PLAYERS.NONE;
  next.onBoard[opponent] -= 1;
  next.pendingRemoval = false;
  next.lastAction = {
    type: ACTIONS.REMOVE,
    player,
    index: action.index
  };

  if (next.phase === PHASES.MOVING && next.onBoard[opponent] <= 2) {
    next.winner = player;
  } else {
    advanceTurn(next);
  }

  return {
    ok: true,
    state: next
  };
}

function countBlockedPoints(state) {
  return state.board.filter((cell) => cell === PLAYERS.BLOCKED).length;
}

function describeState(state) {
  if (state.winner) {
    return `${getPlayerName(state.winner)}获胜`;
  }
  if (state.pendingRemoval) {
    return `${getPlayerName(state.currentPlayer)}成三，可揪掉对方一枚棋子`;
  }
  return state.phase === PHASES.PLACING
    ? `${getPlayerName(state.currentPlayer)}下棋`
    : `${getPlayerName(state.currentPlayer)}走棋`;
}

module.exports = {
  advanceTurn,
  applyAction,
  canRemovePiece,
  cloneState,
  countBlockedPoints,
  createInitialState,
  describeState,
  getLegalActions,
  getLegalMoves,
  getLegalPlacements,
  getOpponent,
  getPlayerName,
  getRemovablePieces,
  isPartOfMill,
  normalizeState,
  validateAction
};
