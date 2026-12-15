import { t, resultCount } from "./i18n.js";
import { setupTraits, showProfile } from "./profile-panel.js";
import { matchesProfile, profileFor } from "./voice-profile.js";
import { voiceKey, voiceLabel, voiceName } from "./settings.js";
import { GENDER_LABELS, getVoice, LANGUAGE_LABELS } from "./voices.js";

function describe(voice) {
  if (voice === "auto") return { name: voiceLabel(voice), search: voiceLabel(voice).toLowerCase() + " auto", languages: [], genders: [] };
  const parts = typeof voice === "string" ? [getVoice(voice)] : [getVoice(voice.a), getVoice(voice.b)];
  const languages = [...new Set(parts.map(part => part.language))];
  const genders = [...new Set(parts.map(part => part.gender))];
  const accents = languages.map(item => t(LANGUAGE_LABELS[item]));
  const genderNames = genders.map(item => t(GENDER_LABELS[item]));
  const info = [...accents, ...genderNames];
  const name = typeof voice === "string" ? voiceName(voice) : voiceLabel(voice).replace(t("融合") + " · ", "");
  const ids = parts.map(part => part.id);
  const details = typeof voice === "string" && parts[0].language === "zh" ? accents : info;
  return {
    name,
    languages,
    genders,
    details: [...details, typeof voice === "string" ? voice : t("融合音色")].join(" · "),
    search: [name, ...Object.values(profileFor(voice)?.tags ?? {}).map(t), ...info, ...ids, ...languages, ...genders, typeof voice === "string" ? "" : t("融合音色")]
      .join(" ").toLowerCase(),
  };
}

export function createVoicePicker({ select, preview, favorite, stop }) {
  const dialog = document.querySelector("#voice-catalog");
  const search = document.querySelector("#voice-search");
  const results = document.querySelector("#catalog-results");
  const previewBar = document.querySelector("#catalog-transport");
  const stopButton = document.querySelector("#catalog-stop");
  const playback = document.querySelector("#catalog-playback");
  const notice = document.querySelector("#catalog-notice");
  const count = document.querySelector("#catalog-count");
  const title = document.querySelector("#catalog-title");
  let data;
  let opener;
  let view;
  let language;
  let gender;
  let filters = {};
  const panel = document.querySelector("#profile");
  const resetTraits = setupTraits(values => {
    filters = values;
    if (dialog.open) render({ resetScroll: true });
  });

  function chooseVoice(voice) {
    select(voice);
    dialog.close();
  }

  function detailsFor(voice) {
    const choices = new Set(data.voices.filter(entry => entry.available).map(entry => entry.voice));
    showProfile({
      voice, choices, action, preview, choose: chooseVoice,
      back() {
        panel.hidden = true;
        results.querySelector(`[data-voice="${voice}"] [data-action="details"]`)?.focus();
      },
    });
  }

  function action(text, label, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", handler);
    return button;
  }

  function row({ voice, available, metadata }) {
    const key = voiceKey(voice);
    const item = document.createElement("li");
    item.className = "catalog-row";
    item.dataset.voice = key;
    const label = voiceLabel(voice);
    const choose = action("", label, () => chooseVoice(voice));
    choose.className = "catalog-select";
    choose.dataset.action = "select";
    choose.disabled = !available;
    if (data.selected && key === voiceKey(data.selected)) choose.setAttribute("aria-current", "true");
    const name = document.createElement("span");
    name.textContent = metadata.name;
    choose.append(name);
    if (metadata.details || !available) {
      const details = document.createElement("small");
      details.textContent = available ? metadata.details : t("当前服务器未安装");
      choose.append(details);
    }
    const listen = action(t("试听"), t("试听") + " " + label, () => preview(voice));
    listen.className = "quiet";
    listen.dataset.action = "preview";
    listen.disabled = !available;
    item.append(choose, listen);
    const profile = profileFor(voice);
    if (profile && available) {
      const info = action(t("详情"), t("查看详情") + " " + label, () => detailsFor(voice));
      info.className = "quiet";
      info.dataset.action = "details";
      item.append(info);
      const tags = Object.values(profile.tags);
      if (tags.length) {
        const summary = document.createElement("small");
        summary.textContent = tags.map(t).join(" · ");
        summary.className = "voice-tags";
        item.append(summary);
      }
    }
    if (voice !== "auto") {
      const saved = data.favoriteKeys.has(key);
      const caption = saved ? (view === "favorites" ? t("移除") : t("已收藏")) : t("收藏");
      const save = action(caption, `${saved ? t("移除收藏") : t("收藏")} ${label}`, () => favorite(voice, !saved));
      save.className = "quiet";
      save.dataset.action = "favorite";
      save.setAttribute("aria-pressed", saved);
      item.append(save);
    }
    return item;
  }

  function render({ resetScroll = false } = {}) {
    const focused = document.activeElement;
    const focusedKey = focused.closest(".catalog-row")?.dataset.voice;
    const buttonType = focused.dataset.action;
    const offset = results.scrollTop;
    const keywords = search.value.trim().toLowerCase().split(/\s+/);
    const items = view === "favorites" ? data.favorites : data.voices;
    const filtered = items.map(item => ({ ...item, metadata: describe(item.voice) }))
      .filter(({ voice }) => matchesProfile(profileFor(voice), filters))
      .filter(({ metadata }) => (!language || metadata.languages.includes(language)) &&
        (!gender || metadata.genders.includes(gender)) &&
        keywords.every(word => metadata.search.includes(word)));
    const empty = document.createElement("li");
    empty.className = "catalog-empty";
    empty.textContent = view === "favorites" && !items.length
      ? t("还没有可选的收藏。可在「全部音色」里收藏喜欢的音色。")
      : t("没有匹配的音色，试试更换关键词或筛选条件。");
    results.replaceChildren(...(filtered.length ? filtered.map(row) : [empty]));
    count.textContent = resultCount(filtered.length, view === "favorites");
    notice.textContent = data.notice;
    notice.hidden = !data.notice;
    results.scrollTop = resetScroll ? 0 : offset;
    if (focusedKey) {
      const previous = [...results.children].find(item => item.dataset.voice === focusedKey);
      (previous?.querySelector(`[data-action="${buttonType}"]`) ??
        results.querySelector(".catalog-select:not(:disabled)") ?? search).focus({ preventScroll: true });
    }
  }

  function updateButtons() {
    for (const [key, active] of Object.entries({ view, language, gender })) {
      for (const button of dialog.querySelectorAll(`[data-${key}]`)) {
        button.setAttribute("aria-pressed", button.dataset[key] === active);
      }
    }
  }

  dialog.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-view")) view = button.dataset.view;
    else if (button.hasAttribute("data-language")) language = language === button.dataset.language ? "" : button.dataset.language;
    else if (button.hasAttribute("data-gender")) gender = gender === button.dataset.gender ? "" : button.dataset.gender;
    else return;
    updateButtons();
    render({ resetScroll: true });
  });
  search.addEventListener("input", () => render({ resetScroll: true }));
  search.addEventListener("keydown", event => {
    if (event.isComposing || !["ArrowDown", "Enter"].includes(event.key)) return;
    const first = results.querySelector(".catalog-select:not(:disabled)");
    if (!first) return;
    event.preventDefault();
    if (event.key === "ArrowDown") first.focus();
    else first.click();
  });
  results.addEventListener("keydown", event => {
    if (!event.target.matches(".catalog-select") || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    const choices = [...results.querySelectorAll(".catalog-select:not(:disabled)")];
    const adjacent = choices[choices.indexOf(event.target) + (event.key === "ArrowDown" ? 1 : -1)];
    event.preventDefault();
    (adjacent ?? (event.key === "ArrowUp" ? search : event.target)).focus();
  });
  document.querySelector("#close-catalog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => opener?.focus());
  stopButton.addEventListener("click", stop);

  return {
    open(button, heading, startView, options) {
      opener = button;
      title.textContent = heading;
      view = startView;
      language = "";
      gender = "";
      data = options;
      search.value = "";
      panel.hidden = true;
      resetTraits();
      updateButtons();
      dialog.showModal();
      render({ resetScroll: true });
    },
    update(options) {
      if (dialog.open) {
        data = options;
        render();
      }
    },
    playback(state) {
      const active = ["loading", "playing", "paused"].includes(state.phase);
      previewBar.hidden = !active && state.phase !== "error";
      previewBar.dataset.phase = state.phase;
      playback.textContent = state.message;
      stopButton.hidden = !active;
    },
  };
}
