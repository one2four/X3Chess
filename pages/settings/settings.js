const { DEFAULT_SETTINGS, loadSettings, saveSettings, updateSettings } = require('../../utils/storage');
const { getThemeOptions, getVisualTheme } = require('../../utils/themes');
const initialSettings = loadSettings();
const initialTheme = getVisualTheme(initialSettings);

Page({
  data: {
    settings: initialSettings,
    theme: initialTheme,
    pageStyle: `background:${initialTheme.boardTheme.pageBackground};color:${initialTheme.boardTheme.text};`,
    cardStyle: `background:${initialTheme.boardTheme.panelBackground};color:${initialTheme.boardTheme.text};`,
    audioVolumePercent: Math.round(initialSettings.audio.volume * 100),
    options: getThemeOptions(),
    audioEventList: [
      { key: 'place', label: '落子音效' },
      { key: 'mill', label: '成三音效' },
      { key: 'capture', label: '揪子音效' },
      { key: 'battleStart', label: '开局音效' },
      { key: 'win', label: '胜利音效' }
    ]
  },

  onShow() {
    this.refreshSettingsView();
  },

  refreshSettingsView() {
    const app = getApp();
    const settings = app.refreshSettings();
    const theme = getVisualTheme(settings);
    this.setData({
      settings,
      theme,
      audioVolumePercent: Math.round(settings.audio.volume * 100),
      pageStyle: `background:${theme.boardTheme.pageBackground};color:${theme.boardTheme.text};`,
      cardStyle: `background:${theme.boardTheme.panelBackground};color:${theme.boardTheme.text};`
    });
  },

  selectBoardTheme(event) {
    const boardTheme = event.currentTarget.dataset.key;
    this.persist({
      visual: {
        boardTheme
      }
    });
  },

  selectPiecePalette(event) {
    const piecePalette = event.currentTarget.dataset.key;
    this.persist({
      visual: {
        piecePalette
      }
    });
  },

  selectPieceStyle(event) {
    const pieceStyle = event.currentTarget.dataset.key;
    this.persist({
      visual: {
        pieceStyle
      }
    });
  },

  onNickBlur(event) {
    this.persist({
      profile: {
        nick: event.detail.value || DEFAULT_SETTINGS.profile.nick
      }
    });
  },

  onSocketBlur(event) {
    this.persist({
      network: {
        socketUrl: event.detail.value || DEFAULT_SETTINGS.network.socketUrl
      }
    });
  },

  onAudioToggle(event) {
    this.persist({
      audio: {
        enabled: Boolean(event.detail.value)
      }
    });
  },

  onVolumeChange(event) {
    this.persist({
      audio: {
        volume: Number(event.detail.value) / 100
      }
    });
  },

  onAudioUrlBlur(event) {
    const key = event.currentTarget.dataset.key;
    const value = event.detail.value || '';
    const next = loadSettings();
    next.audio.events[key] = value;
    const saved = saveSettings(next);
    getApp().globalData.settings = saved;
    this.refreshSettingsView();
  },

  resetDefault() {
    const saved = saveSettings(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
    getApp().globalData.settings = saved;
    this.refreshSettingsView();
    wx.showToast({
      title: '已恢复默认',
      icon: 'success'
    });
  },

  persist(patch) {
    const saved = updateSettings(patch);
    getApp().globalData.settings = saved;
    this.refreshSettingsView();
  }
});
