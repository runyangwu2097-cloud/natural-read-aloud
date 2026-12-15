import {
  DEFAULT_SETTINGS, IDLE, PREVIEW_LIMIT, parseVoice, previewFor, readFavorites, readSettings, voiceKey,
} from "./settings.js";
import { loadConnection } from "./connection.js";

const OFFSCREEN_URL = chrome.runtime.getURL("player.html");
let commandQueue = Promise.resolve();

function menuTitle(language) {
  if (language === "zh") return "自然朗读";
  if (language === "en") return "Natural Read Aloud";
  return chrome.i18n.getMessage("appName");
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.uiLanguage) {
    chrome.contextMenus.update("read", { title: menuTitle(changes.uiLanguage.newValue) });
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const { uiLanguage } = await chrome.storage.local.get("uiLanguage");
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: "read", title: menuTitle(uiLanguage), contexts: ["selection"] });
});

async function publish(state) {
  await chrome.storage.session.set({ playback: state });
  await chrome.action.setBadgeText({ text: { loading: "…", playing: "▶", paused: "Ⅱ", error: "!" }[state.phase] ?? "" });
  await chrome.action.setBadgeBackgroundColor({ color: state.phase === "error" ? "#a03332" : "#24534b" });
}

async function playerExists() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [OFFSCREEN_URL],
  });
  return contexts.length > 0;
}

async function playerCommand(command, payload = {}) {
  if (!await playerExists()) {
    if (command !== "play") {
      await publish(IDLE);
      return;
    }
    await chrome.offscreen.createDocument({
      url: "player.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "在后台播放语音服务器生成的音频。",
    });
  }
  await chrome.runtime.sendMessage({ target: "player", command, ...payload });
}

async function play(text, settings) {
  const selected = text?.trim();
  if (!selected) {
    throw new Error("请先选中网页文字，再点击朗读。");
  }
  const connection = await loadConnection();
  if (!connection) throw new Error("请在扩展面板中设置语音服务器。");
  await playerCommand("play", { text: selected, settings, connection });
}

function readPageSelection() {
  const active = document.activeElement;
  if ((active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) &&
      active.type !== "password" && active.selectionStart !== null &&
      active.selectionEnd > active.selectionStart) {
    return active.value.slice(active.selectionStart, active.selectionEnd);
  }
  return window.getSelection()?.toString() ?? "";
}

async function selectionIn(tabId) {
  if (!tabId) return "";
  try {
    const selections = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: readPageSelection,
    });
    return selections.find(({ result }) => result?.trim())?.result ?? "";
  } catch {
    throw new Error("此页面无法通过快捷键或面板读取。可在普通网页划词后右键朗读。");
  }
}

function enqueue(action) {
  commandQueue = commandQueue.then(action).catch(async error => {
    await publish({ phase: "error", message: error.message });
  });
  return commandQueue;
}

async function savedSettings() {
  return readSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
}

async function saveFavorite(value, favorite) {
  const voice = parseVoice(value);
  if (!voice || voice === "auto" || typeof favorite !== "boolean") return;
  const { favoriteVoices } = await chrome.storage.local.get("favoriteVoices");
  const favorites = readFavorites(favoriteVoices);
  if (favorite) favorites.set(voiceKey(voice), voice);
  else favorites.delete(voiceKey(voice));
  await chrome.storage.local.set({ favoriteVoices: [...favorites.values()] });
}

chrome.contextMenus.onClicked.addListener(info => {
  if (info.menuItemId === "read") {
    void enqueue(async () => play(info.selectionText, await savedSettings()));
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "stop-reading") {
    void enqueue(() => playerCommand("stop"));
  } else if (command === "read-selection") {
    void enqueue(async () => play(await selectionIn(tab?.id), await savedSettings()));
  }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message.target !== "background") return;
  if (message.command === "state" && sender.url === OFFSCREEN_URL) {
    void publish(message.state);
    return;
  }

  if (message.command === "close-player" && sender.url === OFFSCREEN_URL) {
    void enqueue(async () => {
      if (await playerExists() && await chrome.runtime.sendMessage({ target: "player", command: "is-idle" })) {
        await chrome.offscreen.closeDocument();
      }
    });
    return;
  }

  if (message.command === "favorite") {
    void enqueue(() => saveFavorite(message.voice, message.favorite)).then(() => respond({ ok: true }));
    return true;
  }
  if (message.command === "preview" || message.command === "read") {
    void enqueue(async () => {
      const settings = await savedSettings();
      if (message.command === "read") {
        await play(await selectionIn(message.tabId), settings);
        return;
      }
      const voice = message.voice === undefined ? settings.voice : parseVoice(message.voice);
      const text = message.text === undefined ? previewFor(voice ?? "auto") : message.text;
      if (!voice || typeof text !== "string" || !text.trim() || text.length > PREVIEW_LIMIT) {
        throw new Error(`请输入 1 到 ${PREVIEW_LIMIT} 字的试听文本。`);
      }
      await play(text, { ...settings, voice, speed: message.standard ? 1 : settings.speed });
    }).then(() => respond({ ok: true }));
    return true;
  }
  if (message.command === "toggle" || message.command === "stop") {
    void enqueue(() => playerCommand(message.command)).then(() => respond({ ok: true }));
    return true;
  }
});
