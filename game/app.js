const { ADJACENCY, PLAYERS, POINTS } = require('../shared/constants');
const { DEFAULT_SETTINGS, loadSettings, saveSettings, updateSettings, getOrCreateUserId } = require('../utils/storage');
const { getThemeOptions, getVisualTheme } = require('../utils/themes');
const { AI_DIFFICULTIES, MatchController, MODE_LABELS } = require('./match-controller');
const ui = require('./ui');

const PIECE_ANIM_DURATION = 180;
const RIPPLE_DURATION = 300;

const PREVIEW_BOARD = [
  PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.WHITE,
  PLAYERS.NONE, PLAYERS.BLACK, PLAYERS.NONE,
  PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.NONE,
  PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.WHITE,
  PLAYERS.NONE, PLAYERS.BLACK, PLAYERS.NONE,
  PLAYERS.WHITE, PLAYERS.NONE, PLAYERS.BLACK,
  PLAYERS.NONE, PLAYERS.WHITE, PLAYERS.NONE,
  PLAYERS.BLACK, PLAYERS.NONE, PLAYERS.WHITE
];

const BOARD_THEME_LABELS = {
  classic: '榉木棋盘',
  jade: '玉石棋盘',
  ember: '熔岩棋盘'
};

const PIECE_PALETTE_LABELS = {
  obsidianIvory: '玄白',
  crimsonSky: '赤青',
  auroraGold: '鎏金'
};

const PIECE_STYLE_LABELS = {
  glossy: '高光',
  flat: '平面',
  ring: '描边'
};

class MiniGameApp {
  constructor() {
    this.systemInfo = wx.getSystemInfoSync();
    this.windowWidth = this.systemInfo.windowWidth;
    this.windowHeight = this.systemInfo.windowHeight;
    this.pixelRatio = this.systemInfo.pixelRatio || 1;
    this.safeArea = this.systemInfo.safeArea || {
      top: 0,
      bottom: this.windowHeight
    };
    this.safeTop = this.safeArea.top || this.systemInfo.statusBarHeight || 0;
    this.safeBottom = Math.max(0, this.windowHeight - (this.safeArea.bottom || this.windowHeight));
    this.padding = 16;

    this.canvas = createMainCanvas();
    this.ctx = this.canvas.getContext('2d');
    this.canvas.width = this.windowWidth * this.pixelRatio;
    this.canvas.height = this.windowHeight * this.pixelRatio;
    this.ctx.scale(this.pixelRatio, this.pixelRatio);

    this.settings = loadSettings();
    this.theme = getVisualTheme(this.settings);
    this.themeOptions = getThemeOptions();
    this.userId = getOrCreateUserId();
    this.networkClient = null;
    this.scene = 'home';
    this.interactions = [];
    this.pressedButtons = new Set();
    this.touchPoint = null;
    this.pieceAnimation = null;
    this.ripples = [];

    this.match = new MatchController({
      getSettings: () => this.settings,
      getUserId: () => this.userId,
      getNetworkClient: () => this.networkClient,
      setNetworkClient: (client) => {
        this.networkClient = client;
      },
      showToast: (message) => this.showToast(message)
    });
    this.match.onChange = () => {
      this.theme = getVisualTheme(this.settings);
    };
    this.match.onPiecePlaced = (index) => {
      this.triggerPieceAnimation(index);
    };
    this.match.onGameReset = () => {
      this.winAnimStart = null;
    };

    this.handleTouchStart = this.handleTouchStart.bind(this);
    this.handleTouchEnd = this.handleTouchEnd.bind(this);
    this.tick = this.tick.bind(this);
    wx.onTouchStart(this.handleTouchStart);
    wx.onTouchEnd(this.handleTouchEnd);
    if (typeof wx.setPreferredFramesPerSecond === 'function') {
      wx.setPreferredFramesPerSecond(60);
    }
    this.raf = getFrameScheduler(this.canvas);
    this.raf(this.tick);
  }

  handleTouchStart(event) {
    const touch = event.changedTouches && event.changedTouches[0]
      ? event.changedTouches[0]
      : event.touches && event.touches[0];
    if (!touch) {
      return;
    }
    const point = {
      x: typeof touch.clientX === 'number' ? touch.clientX : touch.x,
      y: typeof touch.clientY === 'number' ? touch.clientY : touch.y
    };
    this.touchPoint = point;

    for (let i = this.interactions.length - 1; i >= 0; i -= 1) {
      const target = this.interactions[i];
      const hit = target.type === 'circle'
        ? ui.hitCircle(point, target)
        : ui.hitRect(point, target);
      if (hit && target.type === 'rect') {
        this.pressedButtons.add(target);
        break;
      }
    }
  }

  tick() {
    this.updateRipples();
    this.render();
    this.raf(this.tick);
  }

  showToast(message) {
    wx.showToast({
      title: String(message || ''),
      icon: 'none',
      duration: 1800
    });
  }

  refreshSettings() {
    this.settings = loadSettings();
    this.theme = getVisualTheme(this.settings);
    this.match.refreshTheme();
  }

  applySettingsPatch(patch) {
    this.settings = updateSettings(patch);
    this.theme = getVisualTheme(this.settings);
    this.match.refreshTheme();
  }

  saveSettingsSnapshot(snapshot) {
    this.settings = saveSettings(snapshot);
    this.theme = getVisualTheme(this.settings);
    this.match.refreshTheme();
  }

  handleTouchEnd(event) {
    const touch = event.changedTouches && event.changedTouches[0]
      ? event.changedTouches[0]
      : event.touches && event.touches[0];
    if (!touch) {
      return;
    }
    const point = {
      x: typeof touch.clientX === 'number' ? touch.clientX : touch.x,
      y: typeof touch.clientY === 'number' ? touch.clientY : touch.y
    };

    for (let i = this.interactions.length - 1; i >= 0; i -= 1) {
      const target = this.interactions[i];
      const hit = target.type === 'circle'
        ? ui.hitCircle(point, target)
        : ui.hitRect(point, target);
      if (hit) {
        if (target.type === 'rect' && this.pressedButtons.has(target)) {
          this.addRipple(point);
        }
        target.onTap();
        break;
      }
    }
    this.pressedButtons.clear();
    this.touchPoint = null;
  }

  addRipple(point) {
    this.ripples.push({
      x: point.x,
      y: point.y,
      startTime: Date.now(),
      radius: 0
    });
  }

  updateRipples() {
    const now = Date.now();
    this.ripples = this.ripples.filter((r) => {
      const elapsed = now - r.startTime;
      r.radius = elapsed / RIPPLE_DURATION * 60;
      return elapsed < RIPPLE_DURATION;
    });
  }

  drawRipples() {
    this.ripples.forEach((r) => {
      const elapsed = Date.now() - r.startTime;
      const progress = Math.min(elapsed / RIPPLE_DURATION, 1);
      const alpha = 1 - progress;
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      this.ctx.strokeStyle = `rgba(139, 90, 43, ${alpha * 0.4})`;
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
      this.ctx.restore();
    });
  }

  isButtonPressed(rect) {
    for (const btn of this.pressedButtons) {
      if (btn.x === rect.x && btn.y === rect.y &&
          btn.width === rect.width && btn.height === rect.height) {
        return true;
      }
    }
    return false;
  }

  registerRect(rect, onTap) {
    this.interactions.push({
      type: 'rect',
      rect,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      onTap
    });
  }

  drawAndRegisterButton(rect, options, onTap) {
    const isPressed = this.isButtonPressed(rect);
    ui.drawButton(this.ctx, rect, Object.assign({}, options, { pressed: isPressed }));
    this.registerRect(rect, onTap);
  }

  registerCircle(circle, onTap) {
    this.interactions.push({
      type: 'circle',
      x: circle.x,
      y: circle.y,
      radius: circle.radius,
      onTap
    });
  }

  async promptText(options) {
    const config = options || {};
    return new Promise((resolve) => {
      wx.showModal({
        title: config.title || '请输入',
        editable: true,
        placeholderText: config.placeholder || '',
        content: config.defaultValue || '',
        success: (res) => {
          if (!res.confirm) {
            resolve(null);
            return;
          }
          if (typeof res.content === 'string') {
            resolve(res.content);
            return;
          }
          resolve(null);
        },
        fail: () => resolve(null)
      });
    });
  }

  pickOption(title, items) {
    return new Promise((resolve) => {
      wx.showActionSheet({
        alertText: title,
        itemList: items.map((item) => item.label),
        success: (res) => resolve(items[res.tapIndex] || null),
        fail: () => resolve(null)
      });
    });
  }

  confirm(title, content) {
    return new Promise((resolve) => {
      wx.showModal({
        title,
        content,
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false)
      });
    });
  }

  getThemeName() {
    return BOARD_THEME_LABELS[this.settings.visual.boardTheme] || this.settings.visual.boardTheme;
  }

  getPaletteName() {
    return PIECE_PALETTE_LABELS[this.settings.visual.piecePalette] || this.settings.visual.piecePalette;
  }

  getPieceStyleName() {
    return PIECE_STYLE_LABELS[this.settings.visual.pieceStyle] || this.settings.visual.pieceStyle;
  }

  getAiDifficultyName() {
    const profile = AI_DIFFICULTIES[this.settings.gameplay.aiDifficulty] || AI_DIFFICULTIES.medium;
    return profile.label;
  }

  openHome() {
    if (this.scene === 'game') {
      this.match.leaveScene();
    }
    this.scene = 'home';
    this.refreshSettings();
  }

  openSettings() {
    this.scene = 'settings';
    this.refreshSettings();
  }

  async startMode(mode) {
    if (mode === 'ai') {
      const selected = await this.pickAiDifficulty('选择人机难度');
      if (!selected) {
        return;
      }
      this.applySettingsPatch({
        gameplay: {
          aiDifficulty: selected.key
        }
      });
    }
    this.match.start(mode);
    this.scene = 'game';
  }

  async pickAiDifficulty(title) {
    return this.pickOption(title, Object.keys(AI_DIFFICULTIES).map((key) => ({
      key,
      label: AI_DIFFICULTIES[key].label
    })));
  }

  async changeAiDifficulty() {
    const selected = await this.pickAiDifficulty('切换 AI 难度');
    if (!selected) {
      return;
    }
    this.applySettingsPatch({
      gameplay: {
        aiDifficulty: selected.key
      }
    });
  }

  async editNickname() {
    const value = await this.promptText({
      title: '昵称',
      placeholder: '最多 12 个字符',
      defaultValue: this.settings.profile.nick
    });
    if (value == null) {
      return;
    }
    this.applySettingsPatch({
      profile: {
        nick: value || DEFAULT_SETTINGS.profile.nick
      }
    });
  }

  async editSocketUrl() {
    const value = await this.promptText({
      title: '联机地址',
      placeholder: 'ws://127.0.0.1:3100',
      defaultValue: this.settings.network.socketUrl
    });
    if (value == null) {
      return;
    }
    this.applySettingsPatch({
      network: {
        socketUrl: value || DEFAULT_SETTINGS.network.socketUrl
      }
    });
  }

  async chooseBoardTheme() {
    const selected = await this.pickOption('棋盘主题', this.themeOptions.boardThemes.map((item) => ({
      key: item.key,
      label: BOARD_THEME_LABELS[item.key] || item.key
    })));
    if (!selected) {
      return;
    }
    this.applySettingsPatch({
      visual: {
        boardTheme: selected.key
      }
    });
  }

  async choosePalette() {
    const selected = await this.pickOption('棋子配色', this.themeOptions.piecePalettes.map((item) => ({
      key: item.key,
      label: PIECE_PALETTE_LABELS[item.key] || item.key
    })));
    if (!selected) {
      return;
    }
    this.applySettingsPatch({
      visual: {
        piecePalette: selected.key
      }
    });
  }

  async choosePieceStyle() {
    const selected = await this.pickOption('棋子样式', this.themeOptions.pieceStyles.map((item) => ({
      key: item.key,
      label: PIECE_STYLE_LABELS[item.key] || item.key
    })));
    if (!selected) {
      return;
    }
    this.applySettingsPatch({
      visual: {
        pieceStyle: selected.key
      }
    });
  }

  toggleAudio() {
    this.applySettingsPatch({
      audio: {
        enabled: !this.settings.audio.enabled
      }
    });
  }

  stepVolume(delta) {
    const next = Math.max(0, Math.min(1, this.settings.audio.volume + delta));
    this.applySettingsPatch({
      audio: {
        volume: next
      }
    });
  }

  async resetDefaults() {
    const confirmed = await this.confirm('恢复默认', '确定恢复默认设置吗？');
    if (!confirmed) {
      return;
    }
    this.saveSettingsSnapshot(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
    this.showToast('已恢复默认');
  }

  async promptJoinRoom() {
    const value = await this.promptText({
      title: '房间号',
      placeholder: '输入 4 位房间号',
      defaultValue: this.match.getViewModel().joinCode || ''
    });
    if (value == null) {
      return;
    }
    this.match.joinRoom(String(value || '').slice(0, 4));
  }

  render() {
    this.interactions = [];
    this.ctx.clearRect(0, 0, this.windowWidth, this.windowHeight);
    this.drawBackground();
    this.drawRipples();

    if (this.scene === 'settings') {
      this.renderSettings();
      return;
    }
    if (this.scene === 'game') {
      this.renderGame();
      return;
    }
    this.renderHome();
  }

  drawWinOverlay(winner) {
    const view = this.match.getViewModel();
    const now = Date.now();
    if (!this.winAnimStart) {
      this.winAnimStart = now;
    }
    const elapsed = now - this.winAnimStart;
    const progress = Math.min(elapsed / 600, 1);
    const easeProgress = ui.easeOutQuad(progress);

    const overlayAlpha = easeProgress * 0.6;
    this.ctx.save();
    this.ctx.fillStyle = `rgba(0, 0, 0, ${overlayAlpha})`;
    this.ctx.fillRect(0, 0, this.windowWidth, this.windowHeight);

    const centerY = this.windowHeight * 0.4;
    const scale = 0.5 + easeProgress * 0.5;
    const text = view.state.winner ? `${view.state.winner === PLAYERS.BLACK ? '黑方' : '白方'}获胜` : '平局';

    this.ctx.translate(this.windowWidth / 2, centerY);
    this.ctx.scale(scale, scale);

    this.ctx.font = 'bold 48px "PingFang SC", "Microsoft YaHei", sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = view.state.winner === PLAYERS.BLACK ? '#1f242b' : '#efe7da';
    this.ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    this.ctx.shadowBlur = 20;
    this.ctx.fillText(text, 0, 0);

    this.ctx.restore();

    const buttonY = centerY + 80;
    const buttonWidth = 200;
    const buttonHeight = 50;
    const buttonX = (this.windowWidth - buttonWidth) / 2;

    const buttonAlpha = Math.max(0, (progress - 0.3) / 0.7);
    if (buttonAlpha > 0) {
      this.ctx.save();
      this.ctx.globalAlpha = buttonAlpha;
      const buttonRect = { x: buttonX, y: buttonY, width: buttonWidth, height: buttonHeight };
      this.drawAndRegisterButton(buttonRect, {
        label: '再来一局',
        variant: 'primary',
        fontSize: 16
      }, () => {
        this.winAnimStart = null;
        this.match.resetGame();
      });
      this.ctx.restore();
    }
  }

  drawBackground() {
    const fill = ui.createBackgroundFill(this.ctx, {
      x: 0,
      y: 0,
      width: this.windowWidth,
      height: this.windowHeight
    }, this.theme.boardTheme.pageBackground, ['#f7f0e4', '#ead7b4']);
    this.ctx.save();
    this.ctx.fillStyle = fill;
    this.ctx.fillRect(0, 0, this.windowWidth, this.windowHeight);
    const glowA = this.ctx.createRadialGradient(
      this.windowWidth * 0.14,
      this.windowHeight * 0.18,
      0,
      this.windowWidth * 0.14,
      this.windowHeight * 0.18,
      this.windowWidth * 0.42
    );
    glowA.addColorStop(0, 'rgba(255,255,255,0.30)');
    glowA.addColorStop(1, 'rgba(255,255,255,0)');
    this.ctx.fillStyle = glowA;
    this.ctx.fillRect(0, 0, this.windowWidth, this.windowHeight);

    const glowB = this.ctx.createRadialGradient(
      this.windowWidth * 0.84,
      this.windowHeight * 0.78,
      0,
      this.windowWidth * 0.84,
      this.windowHeight * 0.78,
      this.windowWidth * 0.36
    );
    glowB.addColorStop(0, 'rgba(195, 135, 68, 0.18)');
    glowB.addColorStop(1, 'rgba(195, 135, 68, 0)');
    this.ctx.fillStyle = glowB;
    this.ctx.fillRect(0, 0, this.windowWidth, this.windowHeight);
    this.ctx.restore();
  }

  drawTopBar(title, onBack) {
    const rect = {
      x: this.padding,
      y: this.safeTop + 12,
      width: this.windowWidth - this.padding * 2,
      height: 52
    };
    ui.drawPanel(this.ctx, rect, {
      fillStyle: 'rgba(255, 251, 245, 0.82)',
      radius: 24,
      shadow: false,
      strokeStyle: 'rgba(130, 93, 57, 0.08)'
    });
    ui.drawText(this.ctx, title, rect.x + rect.width / 2, rect.y + rect.height / 2, {
      fontSize: 23,
      fontWeight: '700',
      fillStyle: this.theme.boardTheme.text,
      textAlign: 'center',
      textBaseline: 'middle'
    });
    const backRect = { x: rect.x + 10, y: rect.y + 9, width: 72, height: 34 };
    this.drawAndRegisterButton(backRect, {
      label: '返回',
      variant: 'ghost',
      fontSize: 14,
      shadow: false
    }, onBack);
    return rect;
  }

  renderHome() {
    const x = this.padding;
    const width = this.windowWidth - this.padding * 2;
    let y = this.safeTop + 16;

    const heroRect = { x, y, width, height: 214 };
    ui.drawPanel(this.ctx, heroRect, {
      fillStyle: 'rgba(255, 250, 243, 0.82)',
      radius: 30,
      strokeStyle: 'rgba(133, 95, 45, 0.10)'
    });
    ui.drawPill(this.ctx, { x: x + 18, y: y + 18, width: 110, height: 28 }, {
      label: '微信小游戏版',
      fillStyle: 'rgba(255,255,255,0.44)',
      textColor: this.theme.boardTheme.accent
    });
    ui.drawText(this.ctx, '经典九子棋', x + 18, y + 56, {
      fontSize: 34,
      fontWeight: '800',
      fillStyle: this.theme.boardTheme.text
    });
    ui.drawParagraph(this.ctx, '复刻九子棋的慢节奏博弈感，保留联机和 AI，同时换成更贴合小游戏的棋盘界面。', {
      x: x + 18,
      y: y + 102,
      width: width - 170,
      height: 68
    }, {
      fontSize: 15,
      fillStyle: '#6a5340'
    });
    this.drawBoard({
      x: x + width - 136,
      y: y + 38,
      width: 108,
      height: 108
    }, {
      board: PREVIEW_BOARD,
      selectedIdx: 17,
      hints: [1, 9, 17],
      theme: this.theme,
      interactive: false,
      compact: true
    });
    ui.drawText(this.ctx, `棋盘 ${this.getThemeName()} · AI ${this.getAiDifficultyName()}`, x + 18, y + 182, {
      fontSize: 13,
      fillStyle: '#7b624e'
    });

    y += heroRect.height + 18;
    const modeRect = { x, y, width, height: 208 };
    ui.drawPanel(this.ctx, modeRect, {
      fillStyle: 'rgba(255, 250, 243, 0.80)',
      radius: 30
    });
    ui.drawText(this.ctx, '开始对局', x + 18, y + 18, {
      fontSize: 22,
      fontWeight: '700',
      fillStyle: this.theme.boardTheme.text
    });
    ui.drawText(this.ctx, '本地双人适合面对面，人机对战支持高中低难度。', x + 18, y + 46, {
      fontSize: 14,
      fillStyle: '#6b5542'
    });
    const buttonWidth = width - 36;
    [
      { label: MODE_LABELS.local, variant: 'primary', mode: 'local' },
      { label: `${MODE_LABELS.ai} · ${this.getAiDifficultyName()}`, variant: 'secondary', mode: 'ai' },
      { label: MODE_LABELS.online, variant: 'ghost', mode: 'online' }
    ].forEach((item, index) => {
      const rect = {
        x: x + 18,
        y: y + 76 + index * 42,
        width: buttonWidth,
        height: 34
      };
      this.drawAndRegisterButton(rect, {
        label: item.label,
        variant: item.variant,
        fontSize: 14
      }, () => this.startMode(item.mode));
    });

    y += modeRect.height + 18;
    const settingsRect = { x, y, width, height: 152 };
    ui.drawPanel(this.ctx, settingsRect, {
      fillStyle: 'rgba(255, 250, 243, 0.80)',
      radius: 30
    });
    ui.drawText(this.ctx, '当前配置', x + 18, y + 18, {
      fontSize: 22,
      fontWeight: '700',
      fillStyle: this.theme.boardTheme.text
    });
    ui.drawText(this.ctx, `昵称：${this.settings.profile.nick}`, x + 18, y + 56, {
      fontSize: 15,
      fillStyle: '#6c5641'
    });
    ui.drawText(this.ctx, `棋子：${this.getPaletteName()} / ${this.getPieceStyleName()}`, x + 18, y + 80, {
      fontSize: 14,
      fillStyle: '#6c5641'
    });
    ui.drawText(this.ctx, `音效：${this.settings.audio.enabled ? '已开启' : '已关闭'} · 音量 ${Math.round(this.settings.audio.volume * 100)}%`, x + 18, y + 102, {
      fontSize: 14,
      fillStyle: '#6c5641'
    });
    const openRect = { x: x + 18, y: y + 112, width: width - 36, height: 28 };
    this.drawAndRegisterButton(openRect, {
      label: '打开设置',
      variant: 'ghost',
      fontSize: 14,
      shadow: false
    }, () => this.openSettings());
  }

  renderSettings() {
    const topRect = this.drawTopBar('设置', () => {
      this.scene = 'home';
      this.refreshSettings();
    });
    const x = this.padding;
    const width = this.windowWidth - this.padding * 2;
    let y = topRect.y + topRect.height + 14;

    const panelRect = { x, y, width, height: 444 };
    ui.drawPanel(this.ctx, panelRect, {
      fillStyle: 'rgba(255, 250, 243, 0.82)',
      radius: 30
    });

    const rows = [
      { label: '昵称', value: this.settings.profile.nick, onTap: () => this.editNickname() },
      { label: '联机地址', value: this.settings.network.socketUrl, onTap: () => this.editSocketUrl() },
      { label: '棋盘主题', value: this.getThemeName(), onTap: () => this.chooseBoardTheme() },
      { label: '棋子配色', value: this.getPaletteName(), onTap: () => this.choosePalette() },
      { label: '棋子样式', value: this.getPieceStyleName(), onTap: () => this.choosePieceStyle() },
      { label: 'AI 难度', value: this.getAiDifficultyName(), onTap: () => this.changeAiDifficulty() },
      { label: '音效开关', value: this.settings.audio.enabled ? '已开启' : '已关闭', onTap: () => this.toggleAudio() }
    ];

    rows.forEach((row, index) => {
      const rect = {
        x: x + 16,
        y: y + 16 + index * 54,
        width: width - 32,
        height: 44
      };
      this.drawSettingRow(rect, row.label, row.value);
      this.registerRect(rect, row.onTap);
    });

    const volumeRect = {
      x: x + 16,
      y: y + 16 + rows.length * 54,
      width: width - 32,
      height: 54
    };
    this.drawSettingRow(volumeRect, '音量', `${Math.round(this.settings.audio.volume * 100)}%`);
    const minusRect = { x: volumeRect.x + volumeRect.width - 110, y: volumeRect.y + 11, width: 46, height: 30 };
    const plusRect = { x: volumeRect.x + volumeRect.width - 56, y: volumeRect.y + 11, width: 46, height: 30 };
    this.drawAndRegisterButton(minusRect, {
      label: '-',
      variant: 'ghost',
      fontSize: 18,
      shadow: false
    }, () => this.stepVolume(-0.05));
    this.drawAndRegisterButton(plusRect, {
      label: '+',
      variant: 'secondary',
      fontSize: 18,
      shadow: false
    }, () => this.stepVolume(0.05));

    y += panelRect.height + 18;
    const resetRect = { x, y, width, height: 42 };
    this.drawAndRegisterButton(resetRect, {
      label: '恢复默认设置',
      variant: 'danger',
      fontSize: 15
    }, () => this.resetDefaults());
  }

  drawSettingRow(rect, label, value) {
    ui.fillRoundRect(this.ctx, rect, 'rgba(255,255,255,0.58)', 20);
    ui.drawText(this.ctx, label, rect.x + 14, rect.y + 12, {
      fontSize: 15,
      fontWeight: '700',
      fillStyle: this.theme.boardTheme.text
    });
    ui.drawText(this.ctx, ui.fitText(this.ctx, value, rect.width - 122, {
      fontSize: 14,
      fillStyle: '#6c5641'
    }), rect.x + rect.width - 16, rect.y + 13, {
      fontSize: 14,
      fillStyle: '#6c5641',
      textAlign: 'right'
    });
  }

  renderGame() {
    const view = this.match.getViewModel();
    const topRect = this.drawTopBar(view.modeLabel, () => this.openHome());
    const x = this.padding;
    const width = this.windowWidth - this.padding * 2;
    let y = topRect.y + topRect.height + 16;

    if (view.mode !== 'online') {
      const resetRect = { x: topRect.x + topRect.width - 82, y: topRect.y + 9, width: 72, height: 34 };
      this.drawAndRegisterButton(resetRect, {
        label: '重开',
        variant: 'secondary',
        fontSize: 14,
        shadow: false
      }, () => this.match.resetGame());
    }

    const statusRect = { x, y, width, height: view.mode === 'ai' ? 130 : 116 };
    ui.drawPanel(this.ctx, statusRect, {
      fillStyle: 'rgba(255, 250, 243, 0.84)',
      radius: 30
    });
    ui.drawPill(this.ctx, { x: x + 18, y: y + 16, width: 96, height: 26 }, {
      label: view.phaseText,
      fillStyle: 'rgba(255,255,255,0.42)',
      textColor: this.theme.boardTheme.accent
    });
    if (view.mode === 'ai') {
      const difficultyRect = { x: x + width - 118, y: y + 16, width: 100, height: 28 };
      this.drawAndRegisterButton(difficultyRect, {
        label: view.aiDifficultyLabel,
        variant: 'ghost',
        fontSize: 13,
        shadow: false
      }, () => this.changeAiDifficulty());
    }
    ui.drawText(this.ctx, view.statusText, x + 18, y + 50, {
      fontSize: 24,
      fontWeight: '800',
      fillStyle: this.theme.boardTheme.text
    });
    ui.drawParagraph(this.ctx, view.busyText || view.hintText, {
      x: x + 18,
      y: y + 80,
      width: width - 36,
      height: 40
    }, {
      fontSize: 15,
      fillStyle: '#6b5542',
      maxLines: 2
    });

    y += statusRect.height + 16;
    if (view.mode === 'online') {
      const roomRect = { x, y, width, height: 122 };
      ui.drawPanel(this.ctx, roomRect, {
        fillStyle: 'rgba(255, 250, 243, 0.84)',
        radius: 30
      });
      ui.drawText(this.ctx, '联机房间', x + 18, y + 16, {
        fontSize: 20,
        fontWeight: '700',
        fillStyle: this.theme.boardTheme.text
      });
      ui.drawText(this.ctx, `状态：${view.roomStatus}`, x + 18, y + 46, {
        fontSize: 14,
        fillStyle: '#6c5641'
      });
      ui.drawText(this.ctx, `房间：${view.roomCode || '未加入'} · 执子：${view.onlineSeat === 1 ? '黑方' : (view.onlineSeat === 2 ? '白方' : '未分配')}`, x + 18, y + 68, {
        fontSize: 14,
        fillStyle: '#6c5641'
      });
      ui.drawText(this.ctx, `黑方 ${view.blackPlayerName} / 白方 ${view.whitePlayerName}`, x + 18, y + 90, {
        fontSize: 13,
        fillStyle: '#6c5641'
      });

      const createRect = { x: x + width - 188, y: y + 16, width: 84, height: 30 };
      const joinRect = { x: x + width - 96, y: y + 16, width: 78, height: 30 };
      this.drawAndRegisterButton(createRect, {
        label: '创建',
        variant: 'secondary',
        fontSize: 13,
        shadow: false
      }, () => this.match.createRoom());
      this.drawAndRegisterButton(joinRect, {
        label: '加入',
        variant: 'ghost',
        fontSize: 13,
        shadow: false
      }, () => this.promptJoinRoom());

      if (view.roomCode) {
        const leaveRect = { x: x + width - 96, y: y + 56, width: 78, height: 30 };
        this.drawAndRegisterButton(leaveRect, {
          label: '离开',
          variant: 'danger',
          fontSize: 13,
          shadow: false
        }, () => this.match.leaveRoom());
      }
      y += roomRect.height + 16;
    }

    const reservedBottom = 138 + this.safeBottom;
    const boardSize = Math.max(240, Math.min(width - 20, this.windowHeight - y - reservedBottom));
    const panelRect = {
      x,
      y,
      width,
      height: boardSize + 34
    };
    ui.drawPanel(this.ctx, panelRect, {
      fillStyle: 'rgba(255, 250, 243, 0.86)',
      radius: 32
    });
    this.drawBoard({
      x: x + (width - boardSize) / 2,
      y: y + 17,
      width: boardSize,
      height: boardSize
    }, {
      board: view.state.board,
      selectedIdx: view.selectedIdx,
      hints: view.hints,
      theme: view.theme,
      interactive: view.canTapBoard,
      onSlotTap: (index) => this.match.handleBoardSlot(index)
    });

    y += panelRect.height + 16;
    const infoRect = {
      x,
      y,
      width,
      height: Math.max(124, this.windowHeight - y - this.safeBottom - 16)
    };
    ui.drawPanel(this.ctx, infoRect, {
      fillStyle: 'rgba(255, 250, 243, 0.84)',
      radius: 30
    });
    this.drawPlayerSummary({
      x: x + 18,
      y: y + 18,
      width: width - 36
    }, view);
    ui.drawText(this.ctx, `禁落点：${view.blockedCount}`, x + 18, y + 92, {
      fontSize: 14,
      fillStyle: '#6b5542'
    });
    ui.drawText(this.ctx, '走棋阶段仅允许沿相邻线段移动一步。', x + 18, y + 116, {
      fontSize: 14,
      fillStyle: '#6b5542'
    });

    if (view.state.winner || (view.state.phase === 'moving' && view.state.onBoard[1] <= 2)) {
      this.drawWinOverlay(view.state.winner);
    }
  }

  drawPlayerSummary(rect, view) {
    const half = (rect.width - 12) / 2;
    const leftRect = { x: rect.x, y: rect.y, width: half, height: 56 };
    const rightRect = { x: rect.x + half + 12, y: rect.y, width: half, height: 56 };
    ui.fillRoundRect(this.ctx, leftRect, 'rgba(255,255,255,0.62)', 24);
    ui.fillRoundRect(this.ctx, rightRect, 'rgba(255,255,255,0.62)', 24);
    ui.drawText(this.ctx, `黑方 · ${view.mode === 'online' ? view.blackPlayerName : '玩家一'}`, leftRect.x + 12, leftRect.y + 10, {
      fontSize: 14,
      fontWeight: '700',
      fillStyle: this.theme.boardTheme.text
    });
    ui.drawText(this.ctx, view.blackStatsText, leftRect.x + 12, leftRect.y + 32, {
      fontSize: 13,
      fillStyle: '#6b5542'
    });
    ui.drawText(this.ctx, `白方 · ${view.mode === 'online' ? view.whitePlayerName : (view.mode === 'ai' ? 'AI' : '玩家二')}`, rightRect.x + 12, rightRect.y + 10, {
      fontSize: 14,
      fontWeight: '700',
      fillStyle: this.theme.boardTheme.text
    });
    ui.drawText(this.ctx, view.whiteStatsText, rightRect.x + 12, rightRect.y + 32, {
      fontSize: 13,
      fillStyle: '#6b5542'
    });
  }

  drawBoard(rect, options) {
    const config = options || {};
    const theme = config.theme || this.theme;
    const board = config.board || [];
    const hints = config.hints || [];
    const hintMap = {};
    hints.forEach((index) => {
      hintMap[index] = true;
    });

    const panelRadius = config.compact ? 24 : 28;
    const fill = ui.createBackgroundFill(this.ctx, rect, theme.boardTheme.boardBackground, ['#e7c48e', '#c78c4c']);
    ui.fillRoundRect(this.ctx, rect, fill, panelRadius);
    ui.strokeRoundRect(this.ctx, rect, 'rgba(255,255,255,0.28)', 1.5, panelRadius);
    ui.strokeRoundRect(this.ctx, {
      x: rect.x + 10,
      y: rect.y + 10,
      width: rect.width - 20,
      height: rect.height - 20
    }, 'rgba(91, 54, 23, 0.12)', 1, Math.max(10, panelRadius - 8));

    const boardArea = {
      x: rect.x + rect.width * 0.1,
      y: rect.y + rect.height * 0.1,
      width: rect.width * 0.8,
      height: rect.height * 0.8
    };
    const nodes = buildNodeMap(boardArea);
    const drawn = {};
    const lineWidth = Math.max(3, rect.width * (config.compact ? 0.008 : 0.009));
    const radius = rect.width * (config.compact ? 0.028 : 0.034);

    this.ctx.save();
    this.ctx.strokeStyle = theme.boardTheme.boardLine;
    this.ctx.lineWidth = lineWidth;
    this.ctx.lineCap = 'round';
    ADJACENCY_KEYS.forEach((from) => {
      ADJACENCY[from].forEach((to) => {
        const key = from < to ? `${from}-${to}` : `${to}-${from}`;
        if (drawn[key]) {
          return;
        }
        drawn[key] = true;
        this.ctx.beginPath();
        this.ctx.moveTo(nodes[from].x, nodes[from].y);
        this.ctx.lineTo(nodes[to].x, nodes[to].y);
        this.ctx.stroke();
      });
    });
    this.ctx.restore();

    this.updatePieceAnimation();

    POINTS.forEach((point) => {
      const slot = nodes[point.index];
      const piece = board[point.index];

      if (hintMap[point.index]) {
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(slot.x, slot.y, radius * 1.9, 0, Math.PI * 2);
        this.ctx.fillStyle = theme.boardTheme.hint;
        this.ctx.fill();
        this.ctx.restore();
      }

      if (point.index === config.selectedIdx) {
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(slot.x, slot.y, radius * 2.15, 0, Math.PI * 2);
        this.ctx.fillStyle = theme.boardTheme.selection;
        this.ctx.fill();
        this.ctx.restore();
      }

      if (piece === PLAYERS.BLACK || piece === PLAYERS.WHITE) {
        let pieceScale = 1;
        if (this.pieceAnimation && this.pieceAnimation.index === point.index) {
          pieceScale = this.pieceAnimation.scale;
        }
        this.drawPiece(slot.x, slot.y, radius * 1.45 * pieceScale, piece, theme);
      } else if (piece === PLAYERS.BLOCKED) {
        this.drawBlockedMark(slot.x, slot.y, radius * 1.15, theme);
      } else {
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(slot.x, slot.y, radius * 0.62, 0, Math.PI * 2);
        this.ctx.fillStyle = theme.boardTheme.node;
        this.ctx.fill();
        this.ctx.restore();
      }

      if (config.interactive && typeof config.onSlotTap === 'function') {
        this.registerCircle({
          x: slot.x,
          y: slot.y,
          radius: radius * 1.9
        }, () => config.onSlotTap(point.index));
      }
    });
  }

  updatePieceAnimation() {
    if (!this.pieceAnimation) {
      return;
    }
    const elapsed = Date.now() - this.pieceAnimation.startTime;
    const progress = Math.min(elapsed / PIECE_ANIM_DURATION, 1);
    this.pieceAnimation.scale = ui.easeOutQuad(progress) * 0.3 + 0.7;
    if (progress >= 1) {
      this.pieceAnimation = null;
    }
  }

  triggerPieceAnimation(index) {
    this.pieceAnimation = {
      index,
      startTime: Date.now(),
      scale: 0.7
    };
  }

  drawBlockedMark(x, y, radius, theme) {
    this.ctx.save();
    this.ctx.strokeStyle = theme.boardTheme.blocked;
    this.ctx.lineWidth = Math.max(2, radius * 0.34);
    this.ctx.lineCap = 'round';
    this.ctx.beginPath();
    this.ctx.moveTo(x - radius, y - radius);
    this.ctx.lineTo(x + radius, y + radius);
    this.ctx.moveTo(x + radius, y - radius);
    this.ctx.lineTo(x - radius, y + radius);
    this.ctx.stroke();
    this.ctx.restore();
  }

  drawPiece(x, y, radius, piece, theme) {
    const palette = theme.piecePalette;
    const style = theme.pieceStyle;
    const isBlack = piece === PLAYERS.BLACK;
    const baseColor = isBlack ? palette.blackMain : palette.whiteMain;
    const highlight = isBlack ? palette.blackHighlight : palette.whiteHighlight;
    const edge = isBlack ? palette.blackEdge : palette.whiteEdge;
    const borderWidth = Math.max(1.5, parseRpx(style.borderWidth, this.windowWidth));

    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    const gradient = this.ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
    gradient.addColorStop(0, highlight);
    gradient.addColorStop(0.72, style.ringOnly ? highlight : baseColor);
    gradient.addColorStop(1, baseColor);
    this.ctx.fillStyle = gradient;
    this.ctx.shadowColor = 'rgba(0,0,0,0.16)';
    this.ctx.shadowBlur = 8;
    this.ctx.shadowOffsetY = 4;
    this.ctx.fill();
    this.ctx.lineWidth = borderWidth;
    this.ctx.strokeStyle = edge;
    this.ctx.stroke();
    this.ctx.restore();

    if (style.innerScale > 0) {
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(x, y, radius * style.innerScale, 0, Math.PI * 2);
      this.ctx.fillStyle = `rgba(255,255,255,${style.ringOnly ? 0.22 : 0.42})`;
      this.ctx.fill();
      this.ctx.restore();
    }
  }
}

function parseRpx(value, screenWidth) {
  if (typeof value !== 'string') {
    return Number(value) || 0;
  }
  if (value.indexOf('rpx') !== -1) {
    return Number(value.replace('rpx', '')) * screenWidth / 750;
  }
  return Number(value) || 0;
}

function buildNodeMap(rect) {
  return POINTS.reduce((map, point) => {
    map[point.index] = {
      x: rect.x + rect.width * (point.x / 100),
      y: rect.y + rect.height * (point.y / 100)
    };
    return map;
  }, {});
}

function createMainCanvas() {
  if (typeof GameGlobal !== 'undefined' && GameGlobal.canvas) {
    return GameGlobal.canvas;
  }
  if (typeof wx.createCanvas === 'function') {
    return wx.createCanvas();
  }
  throw new Error('Canvas API unavailable in current runtime.');
}

function getFrameScheduler(canvas) {
  if (canvas && typeof canvas.requestAnimationFrame === 'function') {
    return canvas.requestAnimationFrame.bind(canvas);
  }
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame;
  }
  return function fallback(callback) {
    return setTimeout(() => callback(Date.now()), 16);
  };
}

const ADJACENCY_KEYS = Object.keys(ADJACENCY).map(Number);

module.exports = new MiniGameApp();
