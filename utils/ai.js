const engine = require('../shared/game-engine');
const { ADJACENCY, MILLS, PHASES, PLAYERS } = require('../shared/constants');

const AI_DIFFICULTIES = {
  low: {
    key: 'low',
    label: '低难度',
    placingDepth: 1,
    movingDepth: 2,
    breadth: 5,
    randomness: 0.38
  },
  medium: {
    key: 'medium',
    label: '中难度',
    placingDepth: 2,
    movingDepth: 3,
    breadth: 8,
    randomness: 0.12
  },
  high: {
    key: 'high',
    label: '高难度',
    placingDepth: 3,
    movingDepth: 4,
    breadth: 12,
    randomness: 0
  }
};

function chooseAction(state, options) {
  const config = options || {};
  const aiPlayer = config.player || state.currentPlayer;
  const difficulty = getDifficultyProfile(config.difficulty);
  const depth = config.depth || (state.phase === PHASES.PLACING ? difficulty.placingDepth : difficulty.movingDepth);
  const table = new Map();
  const actions = getOrderedActions(state, aiPlayer, difficulty);

  if (!actions.length) {
    return null;
  }

  const tactical = pickImmediateTacticalAction(state, actions, aiPlayer);
  if (tactical) {
    return tactical;
  }

  const evaluated = actions.map((action) => {
    const result = engine.applyAction(state, action);
    if (!result.ok) {
      return null;
    }

    return {
      action,
      score: minimax(result.state, aiPlayer, depth - 1, -Infinity, Infinity, table, difficulty)
    };
  }).filter(Boolean);

  if (!evaluated.length) {
    return null;
  }

  evaluated.sort((left, right) => right.score - left.score);
  const candidatePool = difficulty.randomness > 0
    ? evaluated.slice(0, Math.min(3, evaluated.length))
    : evaluated.slice(0, 1);

  if (candidatePool.length > 1 && Math.random() < difficulty.randomness) {
    return candidatePool[Math.floor(Math.random() * candidatePool.length)].action;
  }

  return candidatePool[0].action;
}

function minimax(state, aiPlayer, depth, alpha, beta, table, difficulty) {
  const cacheKey = `${serializeState(state)}|${aiPlayer}|${depth}`;
  if (table.has(cacheKey)) {
    return table.get(cacheKey);
  }

  if (depth <= 0 || state.winner) {
    const score = evaluateState(state, aiPlayer);
    table.set(cacheKey, score);
    return score;
  }

  const actions = getOrderedActions(state, state.currentPlayer, difficulty);
  if (!actions.length) {
    const score = evaluateState(state, aiPlayer);
    table.set(cacheKey, score);
    return score;
  }

  const isMaximizing = state.currentPlayer === aiPlayer;
  let bestScore = isMaximizing ? -Infinity : Infinity;

  for (let i = 0; i < actions.length; i += 1) {
    const result = engine.applyAction(state, actions[i]);
    if (!result.ok) {
      continue;
    }

    const score = minimax(result.state, aiPlayer, depth - 1, alpha, beta, table, difficulty);
    if (isMaximizing) {
      bestScore = Math.max(bestScore, score);
      alpha = Math.max(alpha, bestScore);
    } else {
      bestScore = Math.min(bestScore, score);
      beta = Math.min(beta, bestScore);
    }

    if (beta <= alpha) {
      break;
    }
  }

  table.set(cacheKey, bestScore);
  return bestScore;
}

function getOrderedActions(state, player, difficulty) {
  const actions = engine.getLegalActions(state, player);
  const scored = actions.map((action) => ({
    action,
    heuristic: scoreAction(state, action, player)
  }));

  scored.sort((left, right) => right.heuristic - left.heuristic);

  if (state.pendingRemoval) {
    return scored.map((item) => item.action);
  }

  const breadth = Math.max(1, difficulty.breadth || scored.length);
  return scored.slice(0, Math.min(breadth, scored.length)).map((item) => item.action);
}

function scoreAction(state, action, player) {
  const opponent = engine.getOpponent(player);
  const result = engine.applyAction(state, action);
  if (!result.ok) {
    return -Infinity;
  }

  const next = result.state;
  let score = 0;
  const destination = getActionDestination(action);

  if (next.winner === player) {
    score += 50000;
  }
  if (!state.pendingRemoval && next.pendingRemoval) {
    score += 120000;
  }
  if (action.type === 'remove') {
    score += 10000;
    score += countPotentialMills(state, opponent) * 380;
    score += (getMobilityForPlayer(state, opponent) - getMobilityForPlayer(next, opponent)) * 44;
  }
  if (destination !== -1) {
    score += getControlWeight(destination) * 24;
    score += countNewThreats(next, player, destination) * 460;
    score += countBlockedThreats(state, next, opponent) * 620;
  }

  score += (next.onBoard[player] - state.onBoard[player]) * 120;
  score += (state.onBoard[opponent] - next.onBoard[opponent]) * 220;
  score += (getMobilityForPlayer(next, player) - getMobilityForPlayer(state, player)) * 8;
  score += Math.random() * 0.001;
  return score;
}

function evaluateState(state, aiPlayer) {
  const opponent = engine.getOpponent(aiPlayer);

  if (state.winner === aiPlayer) {
    return 1000000;
  }
  if (state.winner === opponent) {
    return -1000000;
  }

  if (state.pendingRemoval) {
    return state.currentPlayer === aiPlayer ? 250000 : -250000;
  }

  const aiMobility = getMobilityForPlayer(state, aiPlayer);
  const opponentMobility = getMobilityForPlayer(state, opponent);
  const aiPotential = countPotentialMills(state, aiPlayer);
  const opponentPotential = countPotentialMills(state, opponent);
  const aiClosed = countClosedMills(state, aiPlayer);
  const opponentClosed = countClosedMills(state, opponent);
  const aiAlmostTrapped = countBlockedPieces(state, opponent);
  const opponentAlmostTrapped = countBlockedPieces(state, aiPlayer);

  return (
    (state.onBoard[aiPlayer] - state.onBoard[opponent]) * 210 +
    (state.hands[opponent] - state.hands[aiPlayer]) * 26 +
    (aiClosed - opponentClosed) * 180 +
    (aiPotential - opponentPotential) * 68 +
    (aiMobility - opponentMobility) * 22 +
    (countControlPoints(state, aiPlayer) - countControlPoints(state, opponent)) * 9 +
    (opponentAlmostTrapped - aiAlmostTrapped) * 48
  );
}

function pickImmediateTacticalAction(state, actions, aiPlayer) {
  let winningAction = null;
  let millAction = null;
  let bestMillScore = -Infinity;

  for (let i = 0; i < actions.length; i += 1) {
    const action = actions[i];
    const result = engine.applyAction(state, action);
    if (!result.ok) {
      continue;
    }

    if (result.state.winner === aiPlayer) {
      return action;
    }

    if (!state.pendingRemoval && result.state.pendingRemoval) {
      const score = scoreAction(state, action, aiPlayer);
      if (score > bestMillScore) {
        bestMillScore = score;
        millAction = action;
      }
    }

    if (!winningAction && action.type === 'remove') {
      winningAction = action;
    }
  }

  return millAction || winningAction;
}

function getMobilityForPlayer(state, player) {
  if (state.phase !== PHASES.MOVING) {
    return 0;
  }

  const clone = engine.cloneState(state);
  clone.currentPlayer = player;
  clone.pendingRemoval = false;
  return engine.getLegalMoves(clone, player).length;
}

function countClosedMills(state, player) {
  let total = 0;
  MILLS.forEach((mill) => {
    if (mill.every((index) => state.board[index] === player)) {
      total += 1;
    }
  });
  return total;
}

function countPotentialMills(state, player) {
  let total = 0;
  MILLS.forEach((mill) => {
    let owned = 0;
    let empty = 0;
    mill.forEach((index) => {
      if (state.board[index] === player) {
        owned += 1;
      } else if (state.board[index] === PLAYERS.NONE) {
        empty += 1;
      }
    });
    if (owned === 2 && empty === 1) {
      total += 1;
    }
  });
  return total;
}

function countBlockedPieces(state, player) {
  if (state.phase !== PHASES.MOVING) {
    return 0;
  }

  return state.board.reduce((sum, cell, index) => {
    if (cell !== player) {
      return sum;
    }
    const neighbors = ADJACENCY[index] || [];
    const hasExit = neighbors.some((neighbor) => state.board[neighbor] === PLAYERS.NONE);
    return sum + (hasExit ? 0 : 1);
  }, 0);
}

function countControlPoints(state, player) {
  return state.board.reduce((sum, cell, index) => {
    if (cell !== player) {
      return sum;
    }
    return sum + getControlWeight(index);
  }, 0);
}

function countNewThreats(state, player, destination) {
  return MILLS.reduce((sum, mill) => {
    if (mill.indexOf(destination) === -1) {
      return sum;
    }

    let owned = 0;
    let empty = 0;
    mill.forEach((index) => {
      if (state.board[index] === player) {
        owned += 1;
      } else if (state.board[index] === PLAYERS.NONE) {
        empty += 1;
      }
    });

    return sum + (owned === 2 && empty === 1 ? 1 : 0);
  }, 0);
}

function countBlockedThreats(previous, next, opponent) {
  return Math.max(0, countPotentialMills(previous, opponent) - countPotentialMills(next, opponent));
}

function getActionDestination(action) {
  if (!action) {
    return -1;
  }
  if (typeof action.to === 'number') {
    return action.to;
  }
  if (typeof action.index === 'number') {
    return action.index;
  }
  return -1;
}

function getControlWeight(index) {
  const weights = {
    1: 4,
    3: 4,
    5: 4,
    7: 4,
    9: 5,
    11: 5,
    13: 5,
    15: 5,
    17: 7,
    19: 7,
    21: 7,
    23: 7
  };
  return weights[index] || 3;
}

function getDifficultyProfile(level) {
  return AI_DIFFICULTIES[level] || AI_DIFFICULTIES.medium;
}

function serializeState(state) {
  return [
    state.board.join(''),
    state.currentPlayer,
    state.phase,
    state.hands[PLAYERS.BLACK],
    state.hands[PLAYERS.WHITE],
    state.onBoard[PLAYERS.BLACK],
    state.onBoard[PLAYERS.WHITE],
    state.pendingRemoval ? 1 : 0,
    state.winner
  ].join('|');
}

module.exports = {
  AI_DIFFICULTIES,
  chooseAction,
  getDifficultyProfile
};
