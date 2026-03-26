# X3chess

经典九子棋的小程序版工程，包含：

- 微信小程序前端：`app.*`、`pages/`、`components/`
- 共享规则引擎：`shared/`
- WebSocket 联机服务：`server/`
- 规则单测：`tests/`

## 已实现

- 本地双人对战
- 人机对战
- 房间号联机对战基础流程
- 棋盘主题、棋子配色、棋子样式切换
- 音效事件配置预留
- 共享规则引擎与基础测试

## 运行前端

1. 用微信开发者工具打开项目根目录 `d:\06-code\X3chess`
2. 使用测试号或游客模式打开
3. 进入首页后选择模式

## 运行联机服务

```powershell
cd d:\06-code\X3chess\server
npm install
npm start
```

默认监听：

```text
ws://127.0.0.1:3100
```

真机调试或局域网测试时，把设置页中的联机地址改成可访问的 `ws://IP:3100` 或正式 `wss://` 地址。

## 目录说明

- `shared/game-engine.js`：核心规则、状态机、合法操作校验
- `utils/ai.js`：浅层搜索 AI
- `utils/network.js`：小程序联机客户端
- `server/index.js`：房间管理与服务端规则校验

## 后续扩展

- 抖音小程序适配可以直接复用 `shared/` 和大部分业务逻辑，重点替换页面层 API 和音频/Socket 适配。
- 如需排行榜、匹配大厅、战绩存档，可以在现有服务端协议上继续扩展。
