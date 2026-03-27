const { loadSettings } = require('../../utils/storage');
const { getVisualTheme } = require('../../utils/themes');
const initialSettings = loadSettings();
const initialTheme = getVisualTheme(initialSettings);

Page({
  data: {
    settings: initialSettings,
    theme: initialTheme,
    pageStyle: `background:${initialTheme.boardTheme.pageBackground};color:${initialTheme.boardTheme.text};`,
    heroStyle: `background:${initialTheme.boardTheme.panelBackground};color:${initialTheme.boardTheme.text};`,
    accentStyle: `color:${initialTheme.boardTheme.accent};`,
    previewStyle: `background:${initialTheme.boardTheme.boardBackground};`,
    featureList: [
      '本地双人',
      '人机对战',
      '房间联机',
      '棋盘换肤',
      '音效预留'
    ]
  },

  onShow() {
    this.refreshPage();
  },

  refreshPage() {
    const app = getApp();
    const settings = app.refreshSettings();
    const theme = getVisualTheme(settings);
    this.setData({
      settings,
      theme,
      pageStyle: `background:${theme.boardTheme.pageBackground};color:${theme.boardTheme.text};`,
      heroStyle: `background:${theme.boardTheme.panelBackground};color:${theme.boardTheme.text};`,
      accentStyle: `color:${theme.boardTheme.accent};`,
      previewStyle: `background:${theme.boardTheme.boardBackground};`
    });
  },

  startGame(event) {
    const mode = event.currentTarget.dataset.mode;
    wx.navigateTo({
      url: `/pages/game/game?mode=${mode}`
    });
  },

  openSettings() {
    wx.navigateTo({
      url: '/pages/settings/settings'
    });
  }
});
