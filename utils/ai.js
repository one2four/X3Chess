const engine = require('../shared/game-engine');
const { MILLS, PHASES, PLAYERS } = require('../shared/constants');

function chooseAction(state, options) {
  const config = options || {};
  const aiPlayer = config.player || state.currentPlayer;
  const depth = config.depth || (state.phase === PHASES.PLACING ? 2 : 3);
  const actions = shuffle(engine.getLegalActions(state, aiPlayer));

  if (!actions.length) {
    return null;
  }

  let bestAction = actions[0];
  let bestScore = -Infinity;

  actions.forEach((action) => {
    const result = engine.applyAction(state, action);
    if (!result.ok) {
      return;
    }
    const score = minimax(result.state, aiPlayer, depth - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  });

  return bestAction;
}

function minimax(state, aiPlayer, depth, alpha, beta) {
  if (depth <= 0 || state.winner) {
    return evaluateState(state, aiPlayer);
  }

  const actions = engine.getLegalActions(state);
  if (!actions.length) {
    return evaluateState(state, aiPlayer);
  }

  const isMaximizing = state.currentPlayer === aiPlayer;
  let bestScore = isMaximizing ? -Infinity : Infinity;

  for (let i = 0; i < actions.length; i += 1) {
    const result = engine.applyAction(state, actions[i]);
    if (!result.ok) {
      continue;
    }

    const score = minimax(result.state, aiPlayer, depth - 1, alpha, beta);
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

  return bestScore;
}

function evaluateState(state, aiPlayer) {
  const opponent = engine.getOpponent(aiPlayer);

  if (state.winner === aiPlayer) {
    return 100000;
  }
  if (state.winner === opponent) {
    return -100000;
  }

  const aiPotential = countPotentialMills(state, aiPlayer);
  const opponentPotential = countPotentialMills(state, opponent);
  const aiClosed = countClosedMills(state, aiPlayer);
  const opponentClosed = countClosedMills(state, opponent);
  const aiMoves = state.phase === PHASES.MOVING ? getMovesForPlayer(state, aiPlayer).length : 0;
  const opponentMoves = state.phase === PHASES.MOVING ? getMovesForPlayer(state, opponent).length : 0;

  return (
    (state.onBoard[aiPlayer] - state.onBoard[opponent]) * 180 +
    (state.hands[opponent] - state.hands[aiPlayer]) * 18 +
    (aiClosed - opponentClosed) * 60 +
    (aiPotential - opponentPotential) * 22 +
    (aiMoves - opponentMoves) * 8 +
    countControlPoints(state, aiPlayer) * 4 -
    countControlPoints(state, opponent) * 4
  );
}

function getMovesForPlayer(state, player) {
  const clone = engine.cloneState(state);
  clone.currentPlayer = player;
  clone.pendingRemoval = false;
  return engine.getLegalMoves(clone, player);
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

function countControlPoints(state, player) {
  const weights = {
    1: 3,
    3: 3,
    5: 3,
    7: 3,
    9: 4,
    11: 4,
    13: 4,
    15: 4,
    17: 5,
    19: 5,
    21: 5,
    23: 5
  };

  return state.board.reduce((sum, cell, index) => {
    if (cell !== player) {
      return sum;
    }
    return sum + (weights[index] || 2);
  }, 0);
}

function shuffle(items) {
  const next = items.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = next[i];
    next[i] = next[j];
    next[j] = temp;
  }
  return next;
}

module.exports = {
  chooseAction
};
