import { t, initLanguage, playbackMessage } from "./i18n.js";
import {
  DEFAULT_SETTINGS, IDLE, PREVIEW_LIMIT, parseVoice, previewFor, readFavorites,
  readSettings, voiceKey, voiceLabel, voiceLanguage,
} from "./settings.js";
import { authorizedRequest, loadConnection, validateConnection } from "./connection.js";
import { getCacheCapacity, MAX_CACHE_CAPACITY, setCacheCapacity } from "./audio-cache.js";
import { createVoicePicker } from "./voice-picker.js";
import { getVoice, LEGACY_VOICE_IDS } from "./voices.js";

const voice = document.querySelector("#voice");
const favorite = document.querySelector("#favorite");
const voiceA = document.querySelector("#voice-a");
const voiceB = document.querySelector("#voice-b");
const listenA = document.querySelector("#listen-a");
const listenB = document.querySelector("#listen-b");
const listenBlend = document.querySelector("#listen-blend");
const useBlend = document.querySelector("#use-blend");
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
const settings = await chrome.storage.local.get({ ...DEFAULT_SETTINGS, favoriteVoices: [], uiLanguage: "auto" });
initLanguage(settings.uiLanguage);
let selectedVoice = readSettings(settings).voice;
let favorites = readFavorites(settings.favoriteVoices);
let voiceIds = new Set(LEGACY_VOICE_IDS);
let comparisonA = "zf_001";
let comparisonB = "zm_010";
let pickerTarget = "main";
let catalogNotice = t("连接语音服务器后可查看完整音色目录。");

const picker = createVoicePicker({
  select: selectFromPicker,
  preview: (voice, text) => void send("preview", { voice, text, standard: Boolean(text) }),
  favorite: (value, saved) => void send("favorite", { voice: value, favorite: saved }),
  stop: () => void send("stop"),
});

function show(state = IDLE) {
  state = { ...state, message: playbackMessage(state.message) };
  status.textContent = state.message;
  status.dataset.phase = state.phase;
  transport.hidden = !["loading", "playing", "paused"].includes(state.phase);
  toggle.hidden = state.phase === "loading";
  toggle.textContent = state.phase === "paused" ? t("继续") : t("暂停");
  picker.playback(state);
}

function showRate() {
  rate.value = `${Number(speed.value).toFixed(2)}×`;
}

function showVoices() {
  document.querySelector("#voice-name").textContent = voiceLabel(selectedVoice);
  voice.title = voiceLabel(selectedVoice);
  const saved = favorites.has(voiceKey(selectedVoice));
  favorite.disabled = selectedVoice === "auto";
  favorite.textContent = saved ? t("已收藏") : t("收藏");
  favorite.setAttribute("aria-pressed", saved);
  favorite.title = saved ? t("取消收藏") : t("收藏当前音色");
  favorite.setAttribute("aria-label", favorite.title);
}

function canUseVoice(value) {
  if (!value) return false;
  if (typeof value === "string") return value === "auto" || voiceIds.has(value);
  return voiceIds.has(value.a) && voiceIds.has(value.b);
}

function validSecondVoice(value) {
  return value !== comparisonA &&
    getVoice(value)?.model === getVoice(comparisonA).model &&
    voiceLanguage(value) === voiceLanguage(comparisonA);
}

function showComparison() {
  const labelA = voiceLabel(comparisonA);
  const labelB = comparisonB ? voiceLabel(comparisonB) : t("选择音色 B");
  document.querySelector("#voice-a-name").textContent = labelA;
  document.querySelector("#voice-b-name").textContent = labelB;
  voiceA.title = labelA;
  voiceB.title = labelB;
  listenA.disabled = !canUseVoice(comparisonA);
  voiceB.disabled = ![...voiceIds].some(validSecondVoice);
  voiceB.title = voiceB.disabled ? t("当前模型和语言只有一种音色") : labelB;
  listenB.disabled = !canUseVoice(comparisonB);
  const canBlend = !listenA.disabled && !listenB.disabled;
  listenBlend.disabled = !canBlend;
  useBlend.disabled = !canBlend;
  blendWeight.disabled = !canBlend;
  showRatio();
}

function pickerOptions() {
  const presetAllowed = value => pickerTarget !== "b" || validSecondVoice(value);
  const saved = [...favorites.values()].filter(value => pickerTarget === "main" ||
    (typeof value === "string" && presetAllowed(value)));
  const presets = [...voiceIds].filter(presetAllowed);
  if (pickerTarget === "main") presets.unshift("auto");
  const entry = value => ({ voice: value, available: canUseVoice(value) });
  return {
    voices: presets.map(entry), favorites: saved.map(entry), favoriteKeys: favorites,
    selected: { main: selectedVoice, a: comparisonA, b: comparisonB }[pickerTarget],
    notice: catalogNotice,
  };
}

function openPicker(target, opener, view = "all") {
  pickerTarget = target;
  const title = { main: t("选择音色"), a: t("选择音色 A"), b: t("选择音色 B") }[target];
  picker.open(opener, title, view, pickerOptions());
}

function selectFromPicker(value) {
  if (pickerTarget === "main") {
    if (typeof value === "object") showBlend(value);
    setVoice(value);
  } else if (pickerTarget === "a") {
    const b = canUseVoice(comparisonB) ? comparisonB : undefined;
    showBlend({ a: value, b, weight: blendWeight.value });
  } else {
    comparisonB = value;
    showComparison();
  }
}

function showRatio() {
  const weight = Number(blendWeight.value);
  blendRatio.value = `A ${weight}% / B ${100 - weight}%`;
  blendWeight.setAttribute("aria-valuetext", blendRatio.value);
}

function showBlend(voice) {
  const { a, b, weight } = voice;
  if (!sample.value.trim() || sample.value === previewFor(comparisonA)) sample.value = previewFor(a);
  comparisonA = a;
  comparisonB = validSecondVoice(b) ? b : [...voiceIds].find(validSecondVoice);
  blendWeight.value = weight;
  showComparison();
}

function currentBlend() {
  return parseVoice({ a: comparisonA, b: comparisonB, weight: Number(blendWeight.value) });
}

async function saveSettings(values) {
  try {
    await chrome.storage.local.set(values);
  } catch {
    show({ phase: "error", message: t("设置保存失败，请重新打开面板后重试。") });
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
    show({ phase: "error", message: t("操作失败，请重新打开面板后重试。") });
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
}).catch(() => showCacheStatus(t("无法读取缓存设置。")));

cacheCapacity.addEventListener("input", () => showCacheStatus(""));
document.querySelector("#cache-settings").addEventListener("submit", async event => {
  event.preventDefault();
  cacheSave.disabled = true;
  try {
    const capacity = cacheCapacity.valueAsNumber;
    await setCacheCapacity(capacity);
    showCacheStatus(capacity ? t("已保存。") : t("已关闭并清空缓存。"));
  } catch {
    showCacheStatus(t("缓存设置保存失败，请重试。"));
  } finally {
    cacheSave.disabled = false;
  }
});

sample.maxLength = PREVIEW_LIMIT;
showVoices();
showBlend(typeof selectedVoice === "object" ? selectedVoice : {
  a: selectedVoice === "auto" ? comparisonA : selectedVoice, weight: 50,
});
speed.value = readSettings(settings).speed;
showRate();
show((await chrome.storage.session.get("playback")).playback);
let connection = await loadConnection();
if (connection) {
  serverInput.value = connection.server;
  void refreshCatalog(connection);
} else connectionPanel.open = true;

async function refreshCatalog(currentConnection) {
  voiceIds = new Set(LEGACY_VOICE_IDS);
  catalogNotice = t("正在读取服务器音色目录…");
  picker.update(pickerOptions());
  try {
    const response = await authorizedRequest(currentConnection, "/v1/voices", { signal: AbortSignal.timeout(5_000) });
    if (connection !== currentConnection) return;
    if (response.status === 404) {
      catalogNotice = t("语音服务器支持基础音色。更新服务后可查看完整目录。");
    } else {
      if (!response.ok) throw new Error("Voice catalog unavailable");
      const { voices } = await response.json();
      if (connection !== currentConnection) return;
      voiceIds = new Set(voices.map(({ id }) => id).filter(id => getVoice(id)));
      catalogNotice = "";
    }
  } catch {
    if (connection !== currentConnection) return;
    catalogNotice = t("暂时无法读取音色目录。可在「语音服务器」中重新连接。");
  }
  if (!comparisonB) comparisonB = [...voiceIds].find(validSecondVoice);
  showComparison();
  picker.update(pickerOptions());
}

document.querySelector("#connect").addEventListener("click", async () => {
  try {
    const address = serverInput.value.trim();
    let originURL;
    try {
      originURL = new URL(address);
    } catch {
      throw new Error(t("请输入 HTTPS 服务地址和有效的访问令牌。"));
    }
    const sameServer = connection?.server === originURL.origin;
    const value = validateConnection({
      server: address,
      token: tokenInput.value.trim() || (sameServer ? connection.token : ""),
    });
    const origin = `https://${new URL(value.server).hostname}/*`;
    if (!await chrome.permissions.request({ origins: [origin] })) return;
    const response = await authorizedRequest(value, "/v1/status", { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error(`${t("连接失败")} (HTTP ${response.status})`);
    await chrome.storage.local.set({ connection: value });
    connection = value;
    void refreshCatalog(value);
    tokenInput.value = "";
    connectionPanel.open = false;
    show({ phase: "idle", message: t("服务已连接，可以开始朗读。") });
  } catch (error) {
    show({ phase: "error", message: error.message });
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.playback) show(changes.playback.newValue);
  if (area === "local" && changes.favoriteVoices) {
    favorites = readFavorites(changes.favoriteVoices.newValue);
    showVoices();
    picker.update(pickerOptions());
  }
});
voice.addEventListener("click", () => openPicker("main", voice));
const myFavorites = document.querySelector("#my-favorites");
myFavorites.addEventListener("click", () => openPicker("main", myFavorites, "favorites"));
voiceA.addEventListener("click", () => openPicker("a", voiceA));
voiceB.addEventListener("click", () => openPicker("b", voiceB));
favorite.addEventListener("click", () => {
  void send("favorite", { voice: selectedVoice, favorite: !favorites.has(voiceKey(selectedVoice)) });
});
blendWeight.addEventListener("input", showRatio);
listenA.addEventListener("click", () => {
  void send("preview", { voice: comparisonA, text: sample.value });
});
listenB.addEventListener("click", () => {
  void send("preview", { voice: comparisonB, text: sample.value });
});
listenBlend.addEventListener("click", () => {
  void send("preview", { voice: currentBlend(), text: sample.value });
});
useBlend.addEventListener("click", () => setVoice(currentBlend()));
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
