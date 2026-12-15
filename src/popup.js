import { DEFAULT_SETTINGS, IDLE, VOICES, readSettings } from "./settings.js";
import { authorizedRequest, loadConnection, validateConnection } from "./connection.js";

const voice = document.querySelector("#voice");
const speed = document.querySelector("#speed");
const rate = document.querySelector("#rate");
const status = document.querySelector("#status");
const transport = document.querySelector("#transport");
const toggle = document.querySelector("#toggle");
const connectionPanel = document.querySelector("#connection");
const serverInput = document.querySelector("#server");
const tokenInput = document.querySelector("#token");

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

async function saveSettings() {
  await chrome.storage.local.set(readSettings({ voice: voice.value, speed: Number(speed.value) }));
}

async function send(command, extra = {}) {
  try {
    await saveSettings();
    await chrome.runtime.sendMessage({ target: "background", command, ...extra });
  } catch {
    show({ phase: "error", message: "操作失败，请重新打开面板后重试。" });
  }
}

for (const [value, label] of Object.entries(VOICES)) {
  voice.add(new Option(label, value));
}
const settings = readSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
voice.value = settings.voice;
speed.value = settings.speed;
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
});
voice.addEventListener("change", () => void saveSettings());
speed.addEventListener("input", showRate);
speed.addEventListener("change", () => void saveSettings());
document.querySelector("#read").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await send("read", { tabId: tab?.id });
});
document.querySelector("#preview").addEventListener("click", () => void send("preview"));
toggle.addEventListener("click", () => void send("toggle"));
document.querySelector("#stop").addEventListener("click", () => void send("stop"));
