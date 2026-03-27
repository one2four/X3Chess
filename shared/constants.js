const PLAYERS = {
  NONE: 0,
  BLACK: 1,
  WHITE: 2,
  BLOCKED: 3
};

const PHASES = {
  PLACING: 'placing',
  MOVING: 'moving'
};

const ACTIONS = {
  PLACE: 'place',
  MOVE: 'move',
  REMOVE: 'remove'
};

const PLAYER_NAMES = {
  1: '黑方',
  2: '白方'
};

const POINTS = [
  { index: 0, x: 10, y: 10 },
  { index: 1, x: 50, y: 10 },
  { index: 2, x: 90, y: 10 },
  { index: 3, x: 90, y: 50 },
  { index: 4, x: 90, y: 90 },
  { index: 5, x: 50, y: 90 },
  { index: 6, x: 10, y: 90 },
  { index: 7, x: 10, y: 50 },
  { index: 8, x: 25, y: 25 },
  { index: 9, x: 50, y: 25 },
  { index: 10, x: 75, y: 25 },
  { index: 11, x: 75, y: 50 },
  { index: 12, x: 75, y: 75 },
  { index: 13, x: 50, y: 75 },
  { index: 14, x: 25, y: 75 },
  { index: 15, x: 25, y: 50 },
  { index: 16, x: 40, y: 40 },
  { index: 17, x: 50, y: 40 },
  { index: 18, x: 60, y: 40 },
  { index: 19, x: 60, y: 50 },
  { index: 20, x: 60, y: 60 },
  { index: 21, x: 50, y: 60 },
  { index: 22, x: 40, y: 60 },
  { index: 23, x: 40, y: 50 }
];

const BOARD_GEOMETRY = {
  squares: [
    { left: 10, top: 10, size: 80 },
    { left: 25, top: 25, size: 50 },
    { left: 40, top: 40, size: 20 }
  ],
  connectors: [
    { left: 50, top: 10, width: 0.9, height: 30 },
    { left: 90, top: 50, width: 30, height: 0.9 },
    { left: 50, top: 60, width: 0.9, height: 30 },
    { left: 10, top: 50, width: 30, height: 0.9 }
  ]
};

const ADJACENCY = {
  0: [1, 7],
  1: [0, 2, 9],
  2: [1, 3],
  3: [2, 4, 11],
  4: [3, 5],
  5: [4, 6, 13],
  6: [5, 7],
  7: [0, 6, 15],
  8: [9, 15],
  9: [1, 8, 10, 17],
  10: [9, 11],
  11: [3, 10, 12, 19],
  12: [11, 13],
  13: [5, 12, 14, 21],
  14: [13, 15],
  15: [7, 8, 14, 23],
  16: [17, 23],
  17: [9, 16, 18],
  18: [17, 19],
  19: [11, 18, 20],
  20: [19, 21],
  21: [13, 20, 22],
  22: [21, 23],
  23: [15, 16, 22]
};

const MILLS = [
  [0, 1, 2],
  [8, 9, 10],
  [16, 17, 18],
  [6, 5, 4],
  [14, 13, 12],
  [22, 21, 20],
  [0, 7, 6],
  [8, 15, 14],
  [16, 23, 22],
  [2, 3, 4],
  [10, 11, 12],
  [18, 19, 20],
  [1, 9, 17],
  [3, 11, 19],
  [5, 13, 21],
  [7, 15, 23]
];

module.exports = {
  ACTIONS,
  ADJACENCY,
  BOARD_GEOMETRY,
  MILLS,
  PHASES,
  PLAYERS,
  PLAYER_NAMES,
  POINTS
};
