# 自然朗读

选中网页文字后用「自然朗读」播报中文或英文。Chrome 扩展通过 HTTPS 把选中的文字发送到自有服务器，再播放返回的音频。

## 目录

- `src/` 是 Chrome 扩展源码。
- `server/` 是 Kokoro 语音合成接口。
- `deployment/` 包含 systemd 用户服务和公网 HTTPS 配置。
- `scripts/` 包含模型下载、扩展打包和浏览器验证。

## 服务器

在 Linux 服务器的 `~/natural-read-aloud` 放置代码，用 Node.js 22 安装依赖并下载模型。

```sh
ONNXRUNTIME_NODE_INSTALL=skip npm ci --omit=dev
bash scripts/fetch-model.sh
```

生成至少 32 字符的随机令牌并存到 `~/.config/natural-read-aloud/token`，将文件权限设为 `0600`。设置 `TTS_API_TOKEN_FILE` 后用 `npm start` 运行。模型服务监听 `127.0.0.1:18733`。使用 `deployment/natural-read-aloud.service` 时，Node 可执行文件在 `~/natural-read-aloud/runtime/node/bin/node`。

为公网测试配置 80 和 443 后，可以用 `deployment/install-https.sh` 在 Ubuntu 上设置 Nginx、IP 证书和自动续期。运行前确认用户服务已运行，并把示例 IP 和用户名换成实际值。

```sh
sudo bash deployment/install-https.sh 203.0.113.10 ubuntu
```

| 方法和路径 | 用途 |
| --- | --- |
| `GET /health` | 检查模型服务可用性 |
| `GET /v1/status` | 验证令牌 |
| `POST /v1/audio/speech` | 返回 WAV 音频 |

`/v1/` 请求携带 `Authorization: Bearer <令牌>`。合成请求体为 JSON，例如 `{"input":"你好，欢迎使用自然朗读。","voice":"auto","speed":1}`。单请求支持最多 600 个字符，服务正忙时返回 HTTP 429。服务器日志不记录朗读原文或访问令牌。

## Chrome 扩展

运行 `npm ci` 和 `npm run build`，在 Chrome 的 `chrome://extensions` 加载 `extension/`，然后在面板输入服务器地址和令牌。选中文字后，右键点「自然朗读」。工具栏面板支持试听、换音色、调语速、暂停和停止。macOS 可用 `⌥⇧R` 朗读、`⌥⇧S` 停止。

个人构建可以用 `TTS_CONNECTION_FILE` 传入一个仅当前用户可读、含 `server` 和 `token` 字段的 JSON 文件。生成的 `extension/connection.json` 随个人扩展配置，不应分发或提交。通用构建请省略该变量。

用可访问远程 HTTPS 服务的个人扩展构建运行 `node scripts/smoke.mjs` 验证浏览器流程。

模型来自 [Kokoro 1.1 中文 ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX)，第三方组件见 [THIRD_PARTY.md](THIRD_PARTY.md)。
