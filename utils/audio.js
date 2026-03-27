const { loadSettings } = require('./storage');

function trigger(eventKey) {
  const settings = loadSettings();
  if (!settings.audio.enabled) {
    return;
  }

  const src = settings.audio.events[eventKey];
  if (!src) {
    return;
  }

  const context = wx.createInnerAudioContext();
  context.src = src;
  context.volume = settings.audio.volume;
  context.obeyMuteSwitch = false;
  context.onEnded(() => context.destroy());
  context.onError(() => context.destroy());
  context.play();
}

module.exports = {
  trigger
};
