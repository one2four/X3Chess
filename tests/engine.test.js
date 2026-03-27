const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../shared/game-engine');
const { ACTIONS, PHASES, PLAYERS } = require('../shared/constants');

test('forming a mill during placement enters removal state', () => {
  const state = engine.createInitialState({
    board: [
      PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE
    ],
    hands: { 1: 7, 2: 8 },
    onBoard: { 1: 2, 2: 1 },
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.PLACING
  });

  const result = engine.applyAction(state, {
    type: ACTIONS.PLACE,
    index: 2
  });

  assert.equal(result.ok, true);
  assert.equal(result.state.pendingRemoval, true);
  assert.equal(result.state.currentPlayer, PLAYERS.BLACK);
  assert.equal(result.state.board[2], PLAYERS.BLACK);
});

test('cannot remove a piece in mill when opponent still has outside pieces', () => {
  const state = engine.createInitialState({
    board: [
      PLAYERS.WHITE, PLAYERS.WHITE, PLAYERS.WHITE, PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE
    ],
    hands: { 1: 6, 2: 5 },
    onBoard: { 1: 3, 2: 4 },
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.PLACING,
    pendingRemoval: true
  });

  assert.equal(engine.canRemovePiece(state, PLAYERS.BLACK, 0), false);
  assert.equal(engine.canRemovePiece(state, PLAYERS.BLACK, 3), true);
});

test('blocked positions are cleared when placement phase ends', () => {
  const state = engine.createInitialState({
    board: [
      PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.WHITE, PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE
    ],
    hands: { 1: 0, 2: 0 },
    onBoard: { 1: 7, 2: 4 },
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.PLACING,
    pendingRemoval: true
  });

  const result = engine.applyAction(state, {
    type: ACTIONS.REMOVE,
    index: 4
  });

  assert.equal(result.ok, true);
  assert.equal(result.state.phase, PHASES.MOVING);
  assert.equal(result.state.board[4], PLAYERS.NONE);
});

test('moving phase only allows adjacent movement', () => {
  const state = engine.createInitialState({
    board: [
      PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE
    ],
    hands: { 1: 0, 2: 0 },
    onBoard: { 1: 1, 2: 0 },
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.MOVING
  });

  const invalidMove = engine.applyAction(state, {
    type: ACTIONS.MOVE,
    from: 0,
    to: 2
  });

  assert.equal(invalidMove.ok, false);
  assert.match(invalidMove.error, /相邻/);
});

test('player wins in moving phase after reducing opponent to two pieces', () => {
  const state = engine.createInitialState({
    board: [
      PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.WHITE, PLAYERS.WHITE, PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE
    ],
    hands: { 1: 0, 2: 0 },
    onBoard: { 1: 3, 2: 3 },
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.MOVING,
    pendingRemoval: true
  });

  const result = engine.applyAction(state, {
    type: ACTIONS.REMOVE,
    index: 8
  });

  assert.equal(result.ok, true);
  assert.equal(result.state.winner, PLAYERS.BLACK);
});
