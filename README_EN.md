# Natural Read Aloud

[简体中文](README.md) | **English**

Select text on a web page and choose **自然朗读** (Natural Read Aloud) from the context menu. The Chrome extension sends the selected text over HTTPS to your own Kokoro server and plays the audio it returns. Scripts and agents can also call the speech API directly.

If you already have a server URL and token, skip to the [Chrome extension](#chrome-extension).

## Repository layout

- `src/` contains the Chrome extension source.
- `server/` implements the Kokoro speech API.
- `deployment/` contains the systemd user service and HTTPS setup script.
- `scripts/` contains tools for downloading models, building the extension and testing it in a browser.

## Server setup

Place the repository in `~/natural-read-aloud` on a Linux server. From that directory, use Node.js 22 to install dependencies and download the model.

```sh
ONNXRUNTIME_NODE_INSTALL=skip npm ci --omit=dev
bash scripts/fetch-model.sh
```

The base model includes 100 Mandarin, two American English and one British English voice. To update an existing installation, update the code, rerun `bash scripts/fetch-model.sh` and restart the service. The script reuses existing model and voice files.

### Enable all 157 voices

The original 103 voices use the Chinese-enhanced model. To add 54 voices, install Kokoro v1.0 under the same model root. You need Python 3.11, venv, pip, curl and shasum.

```sh
bash scripts/setup-multilingual.sh
```

The server starts a Python inference process on the first request for an additional voice and shuts it down after five idle minutes. INT8 is the default. For FP32, set `TTS_MULTILINGUAL_PRECISION=fp32` during installation and in the service environment. Restart the service after updating.

The additional voices cover American English (20), British English (8), Mandarin (8), Japanese (5), Spanish (3), French (1), Hindi (4), Italian (2) and Brazilian Portuguese (3). Automatic voice selection covers Chinese and English. For other languages, choose a voice manually.

### Start the service

On first use, generate a token and start the server. If you already have a token file, run only the last line.

```sh
umask 077
mkdir -p "$HOME/.config/natural-read-aloud"
(set -C; openssl rand -hex 24 > "$HOME/.config/natural-read-aloud/token")
TTS_API_TOKEN_FILE="$HOME/.config/natural-read-aloud/token" npm start
```

The server listens on `127.0.0.1:18733`. Configure a reverse proxy to forward HTTPS requests to this address using a certificate Chrome trusts. The supplied [systemd user service](deployment/natural-read-aloud.service) expects Node at `~/natural-read-aloud/runtime/node/bin/node`.

On Ubuntu, the following script configures Nginx, an IP address certificate and automatic renewal. First start the user service and open TCP ports 80 and 443. Replace the example IP address and username with your own.

```sh
sudo bash deployment/install-https.sh 203.0.113.10 ubuntu
```

## Speech API

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Check service availability |
| `GET /v1/status` | Verify your token |
| `GET /v1/voices` | List installed voices and their profiles |
| `POST /v1/audio/speech` | Generate WAV audio |

Send `Authorization: Bearer <token>` with every request under `/v1/`. Set `TTS_BASE_URL` to your server origin and `TTS_API_TOKEN` to your token in the caller's environment. These commands list voices and save a recording to `speech.wav`.

```sh
curl --fail --silent --show-error \
  -H "Authorization: Bearer ${TTS_API_TOKEN}" \
  "${TTS_BASE_URL%/}/v1/voices"

curl --fail --silent --show-error \
  -H "Authorization: Bearer ${TTS_API_TOKEN}" \
  -H "Content-Type: application/json" \
  --data-binary '{"input":"Hello, welcome to Natural Read Aloud.","voice":"auto","speed":1}' \
  "${TTS_BASE_URL%/}/v1/audio/speech" -o speech.wav
```

Each entry in the `voices` array includes `id`, `name`, `language`, `gender`, `model` and `profile`. Combine filters with a request such as `GET /v1/voices?language=en-us&gender=male&model=kokoro-v1.0`.

- Set `voice` to a voice ID or use the default `auto` for Chinese and English.
- Send up to 600 characters per request. The allowed speed range is 0.75–1.35, with a default of 1.
- HTTP 401 indicates an invalid token. HTTP 422 indicates that the selected voice is unavailable. For HTTP 429, wait as directed by the `Retry-After` header before retrying.
- The server omits input text and access tokens from its logs.

To blend voices, use `{"a":"zf_001","b":"zm_010","weight":70}` as the value of `voice`. This gives voice A a 70% share and B a 30% share. Choose two distinct voices from the same model and language. English blends follow A's pronunciation rules. Update both the extension and server to use blending.

## Chrome extension

### Install

1. Download the asset ending in `-chrome.zip` from the [latest GitHub release](https://github.com/runyangwu2097-cloud/natural-read-aloud/releases/latest) and extract it.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder that directly contains `manifest.json`.

### Interface language

The popup follows Chrome by default. It uses Simplified Chinese for Chinese browser locales and English otherwise. At the bottom of the popup, use **Interface language** (界面语言) to choose **Match Chrome**, **English** or **简体中文**. Switching reloads the popup and updates the context menu. Your saved voice, favorites, speed and server settings stay the same. Chrome controls the language of the extension listing and keyboard shortcut descriptions.

### Connect to your server

1. Open **Natural Read Aloud** (自然朗读) from the Chrome toolbar and expand **语音服务器** (Speech server).
2. Enter a trusted HTTPS origin such as `https://tts.example.com`. Include only the scheme, host and optional port. The extension adds the API path.
3. Paste the contents of your server token file into **访问令牌** (Access token). Click **连接** (Connect) and grant Chrome permission to access that server.
4. When you see **Connected. Ready to read.** (服务已连接，可以开始朗读。), click **试听** (Preview). You can also select text on a web page, right-click and choose **Natural Read Aloud** (自然朗读).

The extension checks your token with `GET /v1/status`. If you see HTTP 401, compare the token with the file on your server. The extension saves connection settings in your Chrome profile. The public ZIP contains no preset server or token.

Use the toolbar panel to preview voices, change speed, pause or stop playback. On macOS, press ⌥⇧R to read and ⌥⇧S to stop.

- **音色** (Voice) opens the voice picker. Search by name or ID and filter by language, English accent or gender.
- **试听对比与融合** (Compare and blend) lets you preview voices A and B at the same speed with the same text. You can edit the sample.
- Adjust **融合比例** (Blend ratio), click **试听融合** (Preview blend), then **使用融合音色** (Use blend) to read web pages with the result.
- **我的收藏** (Favorites) lets you preview, select and remove saved presets and blends. Save presets from the list or save the current voice from the panel.
- **音频缓存** (Audio cache) stores five clips by default. Choose a limit from 0 to 50. When text, voice, speed and server connection match, Chrome replays the local clip. A full cache evicts the least recently played clip first. Set the limit to 0 to clear and disable caching.

### Build from source

Run `npm ci` and `npm run build`, then load `extension/` in Chrome.

For a personal build, point `TTS_CONNECTION_FILE` to a JSON file readable only by your account with `server` and `token` fields. Keep the generated `extension/connection.json` private and out of version control. Leave the variable unset for public builds.

Run `node scripts/smoke.mjs` with a personal build connected to a reachable HTTPS server to test the browser workflow.

See the [Kokoro 1.1 Chinese ONNX model](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX) and [third-party notices](THIRD_PARTY.md).

## Voice profiles and similar voices

Expand **声音特点** (Voice traits) in the picker to combine filters for pitch, intonation, speaking rate, pauses and brightness. You can also search by tag. Open **详情** (Details) to view measurements and preview dialogue, news, fiction, technical prose or a long sentence at 1× speed. Similar voices use the same passage for comparison. Automatic selection and custom blends have no preset profiles.

Each preset returned by `GET /v1/voices` includes `profile.metrics`, `profile.tags`, `profile.similar` and five passages in `profile.samples`. To reproduce a preview, send a passage as `input` with the voice ID and `speed` set to 1.

A voice must match every filter. Use the Chinese tag values exactly as shown. This example finds lower-pitched Mandarin voices with a slower pace.

```sh
curl -fsSG -H "Authorization: Bearer ${TTS_API_TOKEN}" \
  --data-urlencode 'language=zh' --data-urlencode 'pitchHz=低沉' \
  --data-urlencode 'charactersPerMinute=舒缓' "${TTS_BASE_URL%/}/v1/voices"
```

| Filter | Measurement | Accepted tags |
| --- | --- | --- |
| `pitchHz` | Median fundamental frequency in Hz | 低沉 (low), 中音 (mid), 高音 (high) |
| `spanSemitones` | Pitch span between the 10th and 90th percentiles in semitones | 平稳 (steady), 适中 (moderate), 起伏明显 (expressive) |
| `charactersPerMinute` | Letters and digits per minute, including time spent pausing | 舒缓 (slow), 中速 (medium), 偏快 (fast) |
| `pausePercent` | Percentage of time in internal pauses of at least 150 ms | 较少 (low), 适量 (moderate), 较多 (high) |
| `centroidHz` | Spectral centroid of voiced segments in Hz | 柔暗 (dark), 均衡 (balanced), 明亮 (bright) |

Tags compare fixed recordings within each language. French and Italian have fewer than three voices each, so their profiles show measurements only. Up to three similar voices appear depending on language, installed voices and blending restrictions. Model precision can affect results. See the [analysis and reproduction guide in Chinese](scripts/study/README.md).
