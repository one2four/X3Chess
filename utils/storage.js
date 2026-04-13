const { BOARD_THEMES, PIECE_PALETTES, PIECE_STYLES } = require('./themes');

const SETTINGS_KEY = 'x3chess_settings_v1';
const USER_ID_KEY = 'x3chess_user_id_v1';

const DEFAULT_SETTINGS = {
  profile: {
    nick: '棋手'
  },
  visual: {
    boardTheme: 'classic',
    piecePalette: 'obsidianIvory',
    pieceStyle: 'glossy'
  },
  audio: {
    enabled: true,
    volume: 0.75,
    events: {
      place: '',
      mill: '',
      capture: '',
      battleStart: '',
      win: ''
    }
  },
  gameplay: {
    aiDifficulty: 'medium'
  },
  network: {
    socketUrl: 'ws://127.0.0.1:3100'
  }
};

function deepMerge(base, extra) {
  const output = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  Object.keys(extra || {}).forEach((key) => {
    const value = extra[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      output[key] = deepMerge(output[key] || {}, value);
    } else if (value !== undefined) {
      output[key] = value;
    }
  });
  return output;
}

function normalizeSettings(raw) {
  const merged = deepMerge(DEFAULT_SETTINGS, raw || {});

  if (!BOARD_THEMES[merged.visual.boardTheme]) {
    merged.visual.boardTheme = DEFAULT_SETTINGS.visual.boardTheme;
  }
  if (!PIECE_PALETTES[merged.visual.piecePalette]) {
    merged.visual.piecePalette = DEFAULT_SETTINGS.visual.piecePalette;
  }
  if (!PIECE_STYLES[merged.visual.pieceStyle]) {
    merged.visual.pieceStyle = DEFAULT_SETTINGS.visual.pieceStyle;
  }
  if (!merged.gameplay || !['low', 'medium', 'high'].includes(merged.gameplay.aiDifficulty)) {
    merged.gameplay = Object.assign({}, DEFAULT_SETTINGS.gameplay, merged.gameplay || {});
    merged.gameplay.aiDifficulty = DEFAULT_SETTINGS.gameplay.aiDifficulty;
  }

  const volume = Number(merged.audio.volume);
  merged.audio.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : DEFAULT_SETTINGS.audio.volume;
  merged.audio.enabled = Boolean(merged.audio.enabled);
  merged.profile.nick = (merged.profile.nick || DEFAULT_SETTINGS.profile.nick).slice(0, 12);
  merged.network.socketUrl = merged.network.socketUrl || DEFAULT_SETTINGS.network.socketUrl;
  return merged;
}

function loadSettings() {
  try {
    const stored = wx.getStorageSync(SETTINGS_KEY);
    return normalizeSettings(stored);
  } catch (error) {
    return normalizeSettings();
  }
}

function saveSettings(nextSettings) {
  const normalized = normalizeSettings(nextSettings);
  wx.setStorageSync(SETTINGS_KEY, normalized);
  return normalized;
}

function updateSettings(patch) {
  const merged = deepMerge(loadSettings(), patch || {});
  return saveSettings(merged);
}

function getOrCreateUserId() {
  try {
    let userId = wx.getStorageSync(USER_ID_KEY);
    if (!userId) {
      userId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      wx.setStorageSync(USER_ID_KEY, userId);
    }
    return userId;
  } catch (error) {
    return `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

module.exports = {
  DEFAULT_SETTINGS,
  getOrCreateUserId,
  loadSettings,
  normalizeSettings,
  saveSettings,
  updateSettings
};
