const test = require('node:test');
const assert = require('node:assert/strict');
const { chooseAction } = require('../utils/ai');
const engine = require('../shared/game-engine');
const { PHASES, PLAYERS } = require('../shared/constants');

test('high difficulty prefers completing a mill during placement', () => {
  const state = engine.createInitialState({
    board: [
      PLAYERS.BLACK, PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE
    ],
    hands: { 1: 7, 2: 8 },
    onBoard: { 1: 2, 2: 1 },
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.PLACING
  });

  const action = chooseAction(state, {
    player: PLAYERS.BLACK,
    difficulty: 'high'
  });

  assert.equal(action.type, 'place');
  assert.equal(action.index, 2);
});

test('high difficulty blocks opponent mill threat when possible', () => {
  const state = engine.createInitialState({
    board: [
      PLAYERS.WHITE, PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE,
      PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE, PLAYERS.NONE
    ],
    hands: { 1: 8, 2: 7 },
    onBoard: { 1: 1, 2: 2 },
    currentPlayer: PLAYERS.BLACK,
    phase: PHASES.PLACING
  });

  const action = chooseAction(state, {
    player: PLAYERS.BLACK,
    difficulty: 'high'
  });

  assert.equal(action.type, 'place');
  assert.equal(action.index, 2);
});
