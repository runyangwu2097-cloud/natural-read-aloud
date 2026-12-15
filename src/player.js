import { chooseVoice, IDLE } from "./settings.js";
import { audioCacheKey, cachedAudio } from "./audio-cache.js";
import { authorizedRequest } from "./connection.js";
import { speechSegments } from "./text.js";

const audio = new AudioContext();
const sources = new Set();
let current = null;
let idleTimer;
let nextStart = 0;

function publish(phase, message) {
  chrome.runtime.sendMessage({
    target: "background",
    command: "state",
    state: { phase, message },
  }).catch(() => {});
}

function closeWhenIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!current) {
      chrome.runtime.sendMessage({ target: "background", command: "close-player" }).catch(() => {});
    }
  }, 60_000);
}

function stopPlayback() {
  current?.controller.abort();
  current = null;
  nextStart = 0;
  for (const source of sources) source.stop();
  sources.clear();
  closeWhenIdle();
}

async function generate(segment, session, connection) {
  const request = () => authorizedRequest(connection, "/v1/audio/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: segment, voice: session.voice, speed: session.speed }),
    signal: AbortSignal.any([session.controller.signal, AbortSignal.timeout(20_000)]),
  });
  let response = await request();
  for (let attempt = 0; response.status === 429 && attempt < 3; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 1_000));
    response = await request();
  }
  if (response.status === 401) throw new Error("访问令牌无效，请检查连接设置。");
  if (response.status === 422) throw new Error("语音服务器尚未安装所选音色。");
  if (response.status === 400 && typeof session.voice === "object") {
    throw new Error("语音服务器无法合成融合音色，请检查服务版本。");
  }
  if (!response.ok) throw new Error(`语音服务返回 HTTP ${response.status}，请重试。`);
  return response.arrayBuffer();
}

async function audioFor(segment, session, connection) {
  const key = await audioCacheKey(connection, segment, session.voice, session.speed).catch(() => null);
  if (key) {
    const cached = await cachedAudio(key)
      .then(bytes => bytes ? audio.decodeAudioData(bytes) : null)
      .catch(() => null);
    if (cached) return cached;
  }
  session.controller.signal.throwIfAborted();
  const bytes = await generate(segment, session, connection);
  const decoded = await audio.decodeAudioData(key ? bytes.slice(0) : bytes);
  if (key && !session.controller.signal.aborted) await cachedAudio(key, bytes).catch(() => {});
  return decoded;
}

function schedule(buffer) {
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  const ended = new Promise(resolve => {
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      resolve();
    };
  });
  const startsAt = Math.max(nextStart, audio.currentTime + 0.025);
  source.start(startsAt);
  sources.add(source);
  nextStart = startsAt + buffer.duration + 0.10;
  return ended;
}

async function read(text, settings, connection) {
  stopPlayback();
  clearTimeout(idleTimer);
  const session = {
    voice: chooseVoice(text, settings.voice), speed: settings.speed,
    paused: false, controller: new AbortController(),
  };
  current = session;
  publish("loading", "正在生成语音…");
  try {
    await audio.resume();
    let lastPlayback;
    for (const segment of speechSegments(text)) {
      const result = await audioFor(segment, session, connection);
      if (current !== session) return;
      while (current === session && (session.paused || nextStart - audio.currentTime > 9)) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (current !== session) return;
      lastPlayback = schedule(result);
      publish("playing", "正在朗读");
    }
    await lastPlayback;
    if (current === session) {
      stopPlayback();
      publish("idle", "朗读结束。");
    }
  } catch (error) {
    if (current === session) {
      stopPlayback();
      const message = error.name === "TimeoutError" || error instanceof TypeError
        ? "无法连接语音服务器，请检查网络和服务地址。"
        : error.message;
      publish("error", message);
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message.target !== "player") return;
  if (message.command === "is-idle") {
    respond(!current);
    return;
  }
  if (message.command === "play") {
    void read(message.text, message.settings, message.connection);
  } else if (message.command === "stop") {
    stopPlayback();
    publish(IDLE.phase, "已停止。");
  } else if (message.command === "toggle" && current) {
    current.paused = !current.paused;
    if (current.paused) {
      void audio.suspend();
      publish("paused", "已暂停");
    } else {
      void audio.resume();
      publish("playing", "正在朗读");
    }
  }
  respond(true);
});
