class OnlineClient {
  constructor() {
    this.socketTask = null;
    this.connected = false;
    this.connecting = false;
    this.connectPromise = null;
    this.url = '';
    this.listeners = {
      status: [],
      roomUpdate: [],
      error: [],
      joined: []
    };
  }

  on(eventName, handler) {
    if (!this.listeners[eventName]) {
      this.listeners[eventName] = [];
    }
    this.listeners[eventName].push(handler);
  }

  off(eventName, handler) {
    const list = this.listeners[eventName] || [];
    this.listeners[eventName] = list.filter((item) => item !== handler);
  }

  emit(eventName, payload) {
    (this.listeners[eventName] || []).forEach((handler) => {
      handler(payload);
    });
  }

  connect(url) {
    if (this.connected && this.url === url) {
      return Promise.resolve();
    }

    if (this.connecting && this.url === url && this.connectPromise) {
      return this.connectPromise;
    }

    if (this.socketTask) {
      this.close();
    }

    this.url = url;
    this.connecting = true;

    this.connectPromise = new Promise((resolve, reject) => {
      let settled = false;
      const task = wx.connectSocket({
        url
      });

      this.socketTask = task;

      const resolveOnce = () => {
        if (settled) {
          return;
        }
        settled = true;
        this.connectPromise = null;
        resolve();
      };

      const rejectOnce = (error) => {
        if (settled) {
          return;
        }
        settled = true;
        this.connectPromise = null;
        reject(error);
      };

      task.onOpen(() => {
        this.connected = true;
        this.connecting = false;
        this.emit('status', {
          connected: true,
          text: '已连接联机服务'
        });
        resolveOnce();
      });

      task.onClose(() => {
        const closedBeforeOpen = this.connecting && !this.connected;
        this.connected = false;
        this.connecting = false;
        this.emit('status', {
          connected: false,
          text: '联机连接已断开'
        });
        if (closedBeforeOpen) {
          rejectOnce(new Error('socket closed before open'));
        }
      });

      task.onError((error) => {
        this.connected = false;
        this.connecting = false;
        this.emit('error', {
          message: '连接联机服务失败',
          detail: error
        });
        rejectOnce(error);
      });

      task.onMessage((message) => {
        this.handleMessage(message.data);
      });
    });

    return this.connectPromise;
  }

  handleMessage(raw) {
    try {
      const payload = JSON.parse(raw);
      if (payload.type === 'roomUpdate') {
        this.emit('roomUpdate', payload.payload);
        return;
      }
      if (payload.type === 'joined') {
        this.emit('joined', payload.payload);
        return;
      }
      if (payload.type === 'error') {
        this.emit('error', payload.payload);
      }
    } catch (error) {
      this.emit('error', {
        message: '收到无法解析的联机消息',
        detail: error
      });
    }
  }

  send(type, payload) {
    if (!this.socketTask || !this.connected) {
      this.emit('error', {
        message: '当前未连接联机服务'
      });
      return;
    }
    this.socketTask.send({
      data: JSON.stringify({
        type,
        payload
      })
    });
  }

  createRoom(payload) {
    this.send('createRoom', payload);
  }

  joinRoom(payload) {
    this.send('joinRoom', payload);
  }

  leaveRoom(payload) {
    this.send('leaveRoom', payload);
  }

  sendAction(payload) {
    this.send('playerAction', payload);
  }

  close() {
    if (this.socketTask) {
      this.socketTask.close({});
    }
    this.socketTask = null;
    this.connected = false;
    this.connecting = false;
    this.connectPromise = null;
  }
}

module.exports = {
  OnlineClient
};
