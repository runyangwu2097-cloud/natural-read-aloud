import {
  DEFAULT_SETTINGS, IDLE, PREVIEW_LIMIT, VOICES, parseVoice, previewFor, readFavorites,
  readSettings, voiceKey, voiceLabel, voiceLanguage,
} from "./settings.js";
import { authorizedRequest, loadConnection, validateConnection } from "./connection.js";
import { getCacheCapacity, MAX_CACHE_CAPACITY, setCacheCapacity } from "./audio-cache.js";

const voice = document.querySelector("#voice");
const favorite = document.querySelector("#favorite");
const voiceA = document.querySelector("#voice-a");
const voiceB = document.querySelector("#voice-b");
const sample = document.querySelector("#sample");
const blendWeight = document.querySelector("#blend-weight");
const blendRatio = document.querySelector("#blend-ratio");
const speed = document.querySelector("#speed");
const rate = document.querySelector("#rate");
const status = document.querySelector("#status");
const transport = document.querySelector("#transport");
const toggle = document.querySelector("#toggle");
const connectionPanel = document.querySelector("#connection");
const serverInput = document.querySelector("#server");
const tokenInput = document.querySelector("#token");
const cacheCapacity = document.querySelector("#cache-capacity");
const cacheSave = document.querySelector("#save-cache");
const cacheStatus = document.querySelector("#cache-status");
const presets = Object.keys(VOICES);
const speakers = presets.filter(voiceLanguage);
const settings = await chrome.storage.local.get({ ...DEFAULT_SETTINGS, favoriteVoices: [] });
let selectedVoice = readSettings(settings).voice;
let favorites = readFavorites(settings.favoriteVoices);

function show(state = IDLE) {
  status.textContent = state.message;
  status.dataset.phase = state.phase;
  transport.hidden = !["loading", "playing", "paused"].includes(state.phase);
  toggle.hidden = state.phase === "loading";
  toggle.textContent = state.phase === "paused" ? "继续" : "暂停";
}

function showRate() {
  rate.value = `${Number(speed.value).toFixed(2)}×`;
}

function showVoices() {
  voice.replaceChildren();
  if (favorites.size) {
    const group = document.createElement("optgroup");
    group.label = "已收藏";
    for (const [key, value] of favorites) group.append(new Option(voiceLabel(value), key));
    voice.append(group);
  }
  const key = voiceKey(selectedVoice);
  if (typeof selectedVoice === "object" && !favorites.has(key)) {
    voice.add(new Option(voiceLabel(selectedVoice), key));
  }
  for (const preset of presets) {
    if (!favorites.has(preset)) voice.add(new Option(VOICES[preset], preset));
  }
  voice.value = key;
  const saved = favorites.has(key);
  favorite.disabled = selectedVoice === "auto";
  favorite.textContent = saved ? "已收藏" : "收藏";
  favorite.setAttribute("aria-pressed", saved);
  favorite.title = saved ? "取消收藏" : "收藏当前音色";
}

function showRatio() {
  const weight = Number(blendWeight.value);
  blendRatio.value = `A ${weight}% / B ${100 - weight}%`;
  blendWeight.setAttribute("aria-valuetext", `A 占 ${weight}%，B 占 ${100 - weight}%`);
}

function showSecondVoice(previous) {
  const candidates = speakers.filter(preset => preset !== voiceA.value &&
    voiceLanguage(preset) === voiceLanguage(voiceA.value));
  voiceB.replaceChildren(...candidates.map(preset => new Option(VOICES[preset], preset)));
  voiceB.value = candidates.includes(previous) ? previous : candidates[0];
}

function showBlend(voice) {
  const { a, b, weight } = voice;
  if (!sample.value || sample.value === previewFor(voiceA.value)) sample.value = previewFor(a);
  voiceA.value = a;
  showSecondVoice(b);
  blendWeight.value = weight;
  showRatio();
}

function currentBlend() {
  return parseVoice({ a: voiceA.value, b: voiceB.value, weight: Number(blendWeight.value) });
}

async function saveSettings(values) {
  try {
    await chrome.storage.local.set(values);
  } catch {
    show({ phase: "error", message: "设置保存失败，请重新打开面板后重试。" });
  }
}

function setVoice(value) {
  selectedVoice = value;
  showVoices();
  void saveSettings({ voice: value });
}

async function send(command, extra = {}) {
  try {
    await chrome.runtime.sendMessage({ target: "background", command, ...extra });
  } catch {
    show({ phase: "error", message: "操作失败，请重新打开面板后重试。" });
  }
}

function showCacheStatus(message) {
  cacheStatus.textContent = message;
  cacheStatus.hidden = !message;
}

cacheCapacity.max = MAX_CACHE_CAPACITY;
void getCacheCapacity().then(capacity => {
  cacheCapacity.value = capacity;
  cacheCapacity.disabled = false;
  cacheSave.disabled = false;
}).catch(() => showCacheStatus("无法读取缓存设置。"));

cacheCapacity.addEventListener("input", () => showCacheStatus(""));
document.querySelector("#cache-settings").addEventListener("submit", async event => {
  event.preventDefault();
  cacheSave.disabled = true;
  try {
    const capacity = cacheCapacity.valueAsNumber;
    await setCacheCapacity(capacity);
    showCacheStatus(capacity ? "已保存。" : "已关闭并清空缓存。");
  } catch {
    showCacheStatus("缓存设置保存失败，请重试。");
  } finally {
    cacheSave.disabled = false;
  }
});

for (const preset of speakers) voiceA.add(new Option(VOICES[preset], preset));
sample.maxLength = PREVIEW_LIMIT;
showVoices();
showBlend(typeof selectedVoice === "object" ? selectedVoice : {
  a: selectedVoice === "auto" ? speakers[0] : selectedVoice, weight: 50,
});
speed.value = readSettings(settings).speed;
showRate();
show((await chrome.storage.session.get("playback")).playback);
let connection = await loadConnection();
if (connection) serverInput.value = connection.server;
else connectionPanel.open = true;

document.querySelector("#connect").addEventListener("click", async () => {
  try {
    const address = serverInput.value.trim();
    const sameServer = connection?.server === new URL(address).origin;
    const value = validateConnection({
      server: address,
      token: tokenInput.value.trim() || (sameServer ? connection.token : ""),
    });
    const origin = `https://${new URL(value.server).hostname}/*`;
    if (!await chrome.permissions.request({ origins: [origin] })) return;
    const response = await authorizedRequest(value, "/v1/status", { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error(`连接失败（HTTP ${response.status}）。`);
    await chrome.storage.local.set({ connection: value });
    connection = value;
    tokenInput.value = "";
    connectionPanel.open = false;
    show({ phase: "idle", message: "服务已连接，可以开始朗读。" });
  } catch (error) {
    show({ phase: "error", message: error.message });
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.playback) show(changes.playback.newValue);
  if (area === "local" && changes.favoriteVoices) {
    favorites = readFavorites(changes.favoriteVoices.newValue);
    showVoices();
  }
});
voice.addEventListener("change", () => {
  const value = favorites.get(voice.value) ?? parseVoice(voice.value);
  if (!value) return;
  if (typeof value === "object") showBlend(value);
  setVoice(value);
});
favorite.addEventListener("click", () => {
  void send("favorite", { voice: selectedVoice, favorite: !favorites.has(voiceKey(selectedVoice)) });
});
voiceA.addEventListener("change", () => {
  const previous = voiceB.value;
  if (!sample.value.trim() || sample.value === previewFor(previous)) sample.value = previewFor(voiceA.value);
  showSecondVoice(previous);
});
blendWeight.addEventListener("input", showRatio);
document.querySelector("#listen-a").addEventListener("click", () => {
  void send("preview", { voice: voiceA.value, text: sample.value });
});
document.querySelector("#listen-b").addEventListener("click", () => {
  void send("preview", { voice: voiceB.value, text: sample.value });
});
document.querySelector("#listen-blend").addEventListener("click", () => {
  void send("preview", { voice: currentBlend(), text: sample.value });
});
document.querySelector("#use-blend").addEventListener("click", () => setVoice(currentBlend()));
speed.addEventListener("input", showRate);
speed.addEventListener("change", () => {
  void saveSettings({ speed: Number(speed.value) });
});
document.querySelector("#read").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await send("read", { tabId: tab?.id });
});
document.querySelector("#preview").addEventListener("click", () => void send("preview"));
toggle.addEventListener("click", () => void send("toggle"));
document.querySelector("#stop").addEventListener("click", () => void send("stop"));
