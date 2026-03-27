const BOARD_THEMES = {
  classic: {
    key: 'classic',
    label: '梨木棋盘',
    pageBackground: 'linear-gradient(180deg, #f7f0e4 0%, #ead7b4 100%)',
    panelBackground: 'rgba(255, 250, 243, 0.86)',
    boardBackground: 'linear-gradient(135deg, #e7c48e 0%, #c78c4c 100%)',
    boardLine: '#5f3d1f',
    node: 'rgba(95, 61, 31, 0.34)',
    blocked: '#d4574a',
    selection: 'rgba(255, 210, 88, 0.42)',
    hint: 'rgba(73, 145, 200, 0.28)',
    accent: '#8b5a2b',
    text: '#2f2419'
  },
  jade: {
    key: 'jade',
    label: '玉石棋盘',
    pageBackground: 'linear-gradient(180deg, #e3f1eb 0%, #c6dfd3 100%)',
    panelBackground: 'rgba(245, 255, 251, 0.86)',
    boardBackground: 'linear-gradient(135deg, #b7e3d0 0%, #5caa86 100%)',
    boardLine: '#1f5c49',
    node: 'rgba(31, 92, 73, 0.3)',
    blocked: '#d34b57',
    selection: 'rgba(253, 209, 85, 0.38)',
    hint: 'rgba(40, 98, 181, 0.22)',
    accent: '#2b8c67',
    text: '#1d3a31'
  },
  ember: {
    key: 'ember',
    label: '熔岩棋盘',
    pageBackground: 'linear-gradient(180deg, #32221b 0%, #5b3c2f 100%)',
    panelBackground: 'rgba(47, 35, 29, 0.84)',
    boardBackground: 'linear-gradient(135deg, #8b4e2c 0%, #d1914b 100%)',
    boardLine: '#ffe3bf',
    node: 'rgba(255, 227, 191, 0.32)',
    blocked: '#ff7373',
    selection: 'rgba(255, 221, 115, 0.4)',
    hint: 'rgba(159, 214, 255, 0.28)',
    accent: '#f0b25f',
    text: '#fff4e5'
  }
};

const PIECE_PALETTES = {
  obsidianIvory: {
    key: 'obsidianIvory',
    label: '玄白',
    blackMain: '#1f242b',
    blackHighlight: '#69737d',
    blackEdge: '#06080a',
    whiteMain: '#efe7da',
    whiteHighlight: '#ffffff',
    whiteEdge: '#b9ab97'
  },
  crimsonSky: {
    key: 'crimsonSky',
    label: '赤青',
    blackMain: '#8c2f39',
    blackHighlight: '#d57379',
    blackEdge: '#59161d',
    whiteMain: '#d6f0f6',
    whiteHighlight: '#faffff',
    whiteEdge: '#7aa3af'
  },
  auroraGold: {
    key: 'auroraGold',
    label: '黛金',
    blackMain: '#31445c',
    blackHighlight: '#7d97b6',
    blackEdge: '#16212f',
    whiteMain: '#f4d487',
    whiteHighlight: '#fff5ce',
    whiteEdge: '#b8862a'
  }
};

const PIECE_STYLES = {
  glossy: {
    key: 'glossy',
    label: '高光',
    borderWidth: '4rpx',
    insetShadow: 'inset 0 -8rpx 12rpx rgba(0, 0, 0, 0.18)',
    outerShadow: '0 10rpx 16rpx rgba(0, 0, 0, 0.18)',
    innerScale: 0.45,
    ringOnly: false
  },
  flat: {
    key: 'flat',
    label: '平面',
    borderWidth: '3rpx',
    insetShadow: 'none',
    outerShadow: '0 6rpx 10rpx rgba(0, 0, 0, 0.1)',
    innerScale: 0,
    ringOnly: false
  },
  ring: {
    key: 'ring',
    label: '描边',
    borderWidth: '6rpx',
    insetShadow: 'none',
    outerShadow: '0 8rpx 12rpx rgba(0, 0, 0, 0.12)',
    innerScale: 0.38,
    ringOnly: true
  }
};

function getThemeOptions() {
  return {
    boardThemes: Object.keys(BOARD_THEMES).map((key) => BOARD_THEMES[key]),
    piecePalettes: Object.keys(PIECE_PALETTES).map((key) => PIECE_PALETTES[key]),
    pieceStyles: Object.keys(PIECE_STYLES).map((key) => PIECE_STYLES[key])
  };
}

function getVisualTheme(settings) {
  const visual = settings && settings.visual ? settings.visual : {};
  const boardTheme = BOARD_THEMES[visual.boardTheme] || BOARD_THEMES.classic;
  const piecePalette = PIECE_PALETTES[visual.piecePalette] || PIECE_PALETTES.obsidianIvory;
  const pieceStyle = PIECE_STYLES[visual.pieceStyle] || PIECE_STYLES.glossy;

  return {
    boardTheme,
    piecePalette,
    pieceStyle
  };
}

module.exports = {
  BOARD_THEMES,
  PIECE_PALETTES,
  PIECE_STYLES,
  getThemeOptions,
  getVisualTheme
};
