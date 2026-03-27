const { BOARD_GEOMETRY, PLAYERS, POINTS } = require('../../shared/constants');
const { getVisualTheme } = require('../../utils/themes');

Component({
  properties: {
    board: {
      type: Array,
      value: []
    },
    selectedIdx: {
      type: Number,
      value: -1
    },
    hints: {
      type: Array,
      value: []
    },
    settings: {
      type: Object,
      value: {}
    },
    disabled: {
      type: Boolean,
      value: false
    }
  },

  data: {
    slots: [],
    squares: BOARD_GEOMETRY.squares,
    connectors: BOARD_GEOMETRY.connectors,
    boardStyle: '',
    squareStyle: '',
    connectorStyle: ''
  },

  lifetimes: {
    attached() {
      this.refreshVisuals();
    }
  },

  observers: {
    'board, selectedIdx, hints, settings': function () {
      this.refreshVisuals();
    }
  },

  methods: {
    refreshVisuals() {
      const board = this.properties.board || [];
      const selectedIdx = this.properties.selectedIdx;
      const hints = this.properties.hints || [];
      const theme = getVisualTheme(this.properties.settings);
      const hintMap = {};
      hints.forEach((index) => {
        hintMap[index] = true;
      });

      const slots = POINTS.map((point) => {
        return buildSlot({
          point,
          piece: board[point.index],
          isSelected: point.index === selectedIdx,
          isHint: Boolean(hintMap[point.index]),
          theme
        });
      });

      this.setData({
        slots,
        boardStyle: `background:${theme.boardTheme.boardBackground};`,
        squareStyle: `border-color:${theme.boardTheme.boardLine};`,
        connectorStyle: `background:${theme.boardTheme.boardLine};`
      });
    },

    handleTap(event) {
      if (this.properties.disabled) {
        return;
      }
      this.triggerEvent('slottap', {
        index: Number(event.currentTarget.dataset.index)
      });
    }
  }
});

function buildSlot(options) {
  const point = options.point;
  const piece = options.piece;
  const theme = options.theme;
  const pieceStyle = theme.pieceStyle;
  const palette = theme.piecePalette;
  const isBlack = piece === PLAYERS.BLACK;
  const baseColor = isBlack ? palette.blackMain : palette.whiteMain;
  const highlight = isBlack ? palette.blackHighlight : palette.whiteHighlight;
  const edge = isBlack ? palette.blackEdge : palette.whiteEdge;

  let itemType = 'empty';
  if (piece === PLAYERS.BLOCKED) {
    itemType = 'blocked';
  } else if (piece === PLAYERS.BLACK || piece === PLAYERS.WHITE) {
    itemType = 'piece';
  }

  return {
    index: point.index,
    itemType,
    isSelected: options.isSelected,
    isHint: options.isHint,
    wrapperStyle: `left:${point.x}%;top:${point.y}%;`,
    selectedStyle: `background:${theme.boardTheme.selection};`,
    hintStyle: `background:${theme.boardTheme.hint};`,
    nodeStyle: `background:${theme.boardTheme.node};`,
    blockedLineStyle: `background:${theme.boardTheme.blocked};`,
    pieceStyle: itemType === 'piece'
      ? buildPieceStyle(baseColor, highlight, edge, pieceStyle)
      : '',
    innerStyle: itemType === 'piece'
      ? buildInnerStyle(pieceStyle)
      : '',
    showInner: itemType === 'piece' && pieceStyle.innerScale > 0
  };
}

function buildPieceStyle(baseColor, highlight, edge, pieceStyle) {
  const background = pieceStyle.ringOnly
    ? `background:${highlight};`
    : `background:linear-gradient(135deg, ${highlight} 0%, ${baseColor} 68%);`;

  return [
    background,
    `border:${pieceStyle.borderWidth} solid ${edge};`,
    `box-shadow:${pieceStyle.outerShadow};`,
    'overflow:hidden;'
  ].join('');
}

function buildInnerStyle(pieceStyle) {
  const size = `${pieceStyle.innerScale * 100}%`;
  return [
    `width:${size};`,
    `height:${size};`,
    'border-radius:999rpx;',
    `background:rgba(255, 255, 255, ${pieceStyle.ringOnly ? 0.22 : 0.42});`,
    `box-shadow:${pieceStyle.insetShadow};`
  ].join('');
}
