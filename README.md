# 自然朗读

**简体中文** | [English](README_EN.md)

选中网页文字后用「自然朗读」播报多语言文本。Chrome 扩展通过 HTTPS 把选中的文字发送到自有服务器，再播放返回的音频。语音 API 也可由脚本或 agent 直接调用。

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

模型包含 100 个普通话音色、2 个美式英语音色和 1 个英式英语音色。已有部署更新代码后，重新运行 `bash scripts/fetch-model.sh` 并重启服务即可补齐音色。下载脚本会复用已有模型和音色文件。

### 启用多语言模型

原有 103 个音色继续使用中文增强版。需要完整的 157 个音色时，在同一模型根目录追加安装 Kokoro v1.0。安装需要 Python 3.11、venv、pip、curl 和 shasum，首次使用新增音色时启动 Python 推理进程，空闲五分钟后释放。

```sh
bash scripts/setup-multilingual.sh
```

默认使用 INT8。若需 FP32，请在安装及服务运行环境中都设置 `TTS_MULTILINGUAL_PRECISION=fp32`。更新后重启服务。启用后新增美式英语 20 个、英式英语 8 个、普通话 8 个、日语 5 个、西班牙语 3 个、法语 1 个、印地语 4 个、意大利语 2 个及巴西葡萄牙语 3 个音色。自动选择沿用中英文规则，其他语言请手动选择对应音色。

### 启动服务

首次启动时生成令牌并启动服务。已有令牌时，直接使用现有文件执行最后一行。

```sh
umask 077
mkdir -p "$HOME/.config/natural-read-aloud"
(set -C; openssl rand -hex 24 > "$HOME/.config/natural-read-aloud/token")
TTS_API_TOKEN_FILE="$HOME/.config/natural-read-aloud/token" npm start
```

模型服务监听 `127.0.0.1:18733`。通过反向代理提供浏览器信任的 HTTPS 地址，并转发到这个端口。使用 `deployment/natural-read-aloud.service` 时，Node 可执行文件在 `~/natural-read-aloud/runtime/node/bin/node`。

为公网测试配置 80 和 443 后，可以用 `deployment/install-https.sh` 在 Ubuntu 上设置 Nginx、IP 证书和自动续期。运行前确认用户服务已运行，并把示例 IP 和用户名换成实际值。

```sh
sudo bash deployment/install-https.sh 203.0.113.10 ubuntu
```

## 语音 API

| 方法和路径 | 用途 |
| --- | --- |
| `GET /health` | 检查模型服务可用性 |
| `GET /v1/status` | 验证令牌 |
| `GET /v1/voices` | 查询服务器已安装的音色及语言、性别 |
| `POST /v1/audio/speech` | 返回 WAV 音频 |

`/v1/` 请求携带 `Authorization: Bearer <令牌>`。在调用方的运行环境中设置 `TTS_BASE_URL` 和 `TTS_API_TOKEN`，然后查询音色或把合成结果保存为 WAV。

```sh
curl --fail --silent --show-error \
  -H "Authorization: Bearer ${TTS_API_TOKEN}" \
  "${TTS_BASE_URL%/}/v1/voices"

curl --fail --silent --show-error \
  -H "Authorization: Bearer ${TTS_API_TOKEN}" \
  -H "Content-Type: application/json" \
  --data-binary '{"input":"你好，欢迎使用自然朗读。","voice":"auto","speed":1}' \
  "${TTS_BASE_URL%/}/v1/audio/speech" -o speech.wav
```

音色目录的 `voices` 数组包含 `id`、`name`、`language` 、`gender` 和 `model`。可组合筛选，例如 `GET /v1/voices?language=en-us&gender=male&model=kokoro-v1.0`。合成时把 `voice` 设为目录中的 `id`，或使用默认值 `auto` 自动选择中英文音色。输入最多 600 个字符，语速接受 `0.75` 到 `1.35`，默认 `1`。HTTP 401 表示令牌无效，422 表示所选音色尚未安装，429 时按响应头 `Retry-After` 重试。服务器日志不记录朗读原文或访问令牌。

融合时把 `voice` 改为 `{"a":"zf_001","b":"zm_010","weight":70}`，表示音色 A 占 70%，B 占 30%。两种音色须不同，且属于同一模型和语言。英语音色会沿用 A 的读音规则。使用融合需要同步更新扩展和服务器代码。

## Chrome 扩展

### 安装

1. 在 [GitHub Releases](https://github.com/runyangwu2097-cloud/natural-read-aloud/releases/latest) 的 Assets 中下载以 `-chrome.zip` 结尾的安装包并解压。
2. 在 Chrome 地址栏打开 `chrome://extensions`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择解压后直接包含 `manifest.json` 的 `natural-read-aloud` 文件夹。

### 界面语言

扩展面板默认跟随 Chrome 的界面语言，中文浏览器显示简体中文，其他语言显示英文。在面板底部的「界面语言」中可选「跟随 Chrome」、English 或简体中文。切换后面板会重新加载，右键菜单也会更新。已保存的音色、收藏、语速和连接设置保持不变。扩展管理页的名称和快捷键说明由 Chrome 的语言决定。

### 连接自己的语音服务器

1. 点击 Chrome 工具栏里的「自然朗读」，展开「语音服务器」。
2. 输入浏览器可信的 HTTPS 服务地址，例如 `https://tts.example.com`。填写协议、主机和可选端口即可，接口路径由扩展补齐。
3. 将服务器令牌文件中的值填入「访问令牌」，点击「连接」，在 Chrome 的权限提示中允许访问该服务器。
4. 看到「服务已连接，可以开始朗读。」后，点击「试听」，或在网页上选中文字并右键选择「自然朗读」。

连接时扩展会请求 `GET /v1/status` 验证令牌。若看到 HTTP 401，核对填入的令牌与服务器上的文件是否一致。服务器地址和令牌保存在当前 Chrome 配置中，公开安装包提供空白配置。

工具栏面板支持试听、换音色、调语速、暂停和停止。macOS 可用 `⌥⇧R` 朗读、`⌥⇧S` 停止。

- 点击「音色」打开自定义选择器，可按名称或 ID 搜索，也可按语言、英语口音和女声、男声筛选。
- 展开「试听对比与融合」，选择 A、B 音色，用同一段文字和语速分别试听。可以替换示例文字。
- 拖动「融合比例」，点「试听融合」确认效果，再点「使用融合音色」用于网页朗读。
- 「我的收藏」集中展示收藏的预设和融合音色，可以试听、选用和移除。也可以在音色列表收藏任一预设，或在面板上收藏当前音色。
- 展开「音频缓存」可以调整保留段数，默认 5 段，可设为 0 到 50。重复播放同一段文字且音色、语速和服务器连接一致时，直接播放当前浏览器保存的音频。缓存满时先移除最久未播放的一段，设为 0 会关闭和清空缓存。

### 从源码构建

运行 `npm ci` 和 `npm run build`，在 Chrome 中加载 `extension/`。

个人构建可以用 `TTS_CONNECTION_FILE` 传入一个仅当前用户可读、含 `server` 和 `token` 字段的 JSON 文件。生成的 `extension/connection.json` 随个人扩展配置，不应分发或提交。通用构建请省略该变量。

用可访问远程 HTTPS 服务的个人扩展构建运行 `node scripts/smoke.mjs` 验证浏览器流程。

模型来自 [Kokoro 1.1 中文 ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX)，第三方组件见 [THIRD_PARTY.md](THIRD_PARTY.md)。

## 声音特点与相似音色

在音色选择器展开「声音特点」，可叠加音高、语调、语速、停顿和亮度筛选，也能直接搜索标签。点「详情」查看实测值，选择对话、新闻、小说、技术或长句，以 1.0 倍速试听。相似音色使用当前场景的同一段话。自动选择和自定义融合音色没有预设画像。

`GET /v1/voices` 的每个预设包含 `profile.metrics`、`profile.tags`、`profile.similar` 和五段 `profile.samples` 文本。调用者可将文本作为 `input`，配合音色 ID 和 `speed: 1` 调用合成接口。多个查询条件取交集，例如用以下命令查询声音偏低、语速舒缓的普通话音色。

```sh
curl -fsSG -H "Authorization: Bearer ${TTS_API_TOKEN}" \
  --data-urlencode 'language=zh' --data-urlencode 'pitchHz=低沉' \
  --data-urlencode 'charactersPerMinute=舒缓' "${TTS_BASE_URL%/}/v1/voices"
```

| 参数和指标 | 单位 | 可选标签 |
| --- | --- | --- |
| pitchHz | 基频中位数 Hz | 低沉、中音、高音 |
| spanSemitones | 基频第 10 至 90 百分位的半音跨度 | 平稳、适中、起伏明显 |
| charactersPerMinute | 每分钟字母或数字字符数，含句中停顿 | 舒缓、中速、偏快 |
| pausePercent | 句中至少 150 毫秒的静音占比 % | 较少、适量、较多 |
| centroidHz | 有声区间频谱质心 Hz | 柔暗、均衡、明亮 |

画像基于固定样音，体现同语言内的相对差异。法语和意大利语样本不足三个，仅提供数值。相似列表最多三个，实际可选数量取决于语言、已安装音色及融合限制。自定义部署的模型精度可能影响结果。[分析和复现方法](scripts/study/README.md)
