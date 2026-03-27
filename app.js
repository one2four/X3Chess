const { getOrCreateUserId, loadSettings } = require('./utils/storage');

App({
  globalData: {
    settings: null,
    userId: '',
    networkClient: null
  },

  onLaunch() {
    this.globalData.settings = loadSettings();
    this.globalData.userId = getOrCreateUserId();
  },

  refreshSettings() {
    const settings = loadSettings();
    this.globalData.settings = settings;
    return settings;
  },

  setNetworkClient(client) {
    this.globalData.networkClient = client;
  }
});
