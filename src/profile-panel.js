import { t } from "./i18n.js";
import { dimensions, profileFor } from "./voice-profile.js";
import { voiceLabel } from "./settings.js";

const scenes = ["对话", "新闻", "小说", "技术", "长句"];

function element(tag, text, className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

export function setupTraits(change) {
  const panel = document.querySelector("#traits");
  const options = document.querySelector("#trait-options");
  const filters = {};
  function update() {
    for (const button of options.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", filters[button.dataset.field] === button.dataset.tag);
    }
    const selected = Object.values(filters);
    panel.querySelector("summary").textContent = selected.length ? selected.map(t).join(" · ") : t("声音特点");
    change(filters);
  }
  for (const [field, [name, , labels]] of Object.entries(dimensions)) {
    const group = element("div", "", "catalog-filters");
    group.append(element("span", t(name)));
    for (const label of labels) {
      const button = element("button", t(label));
      button.dataset.tag = label;
      button.type = "button";
      button.dataset.field = field;
      button.setAttribute("aria-pressed", "false");
      button.onclick = () => {
        if (filters[field] === label) delete filters[field];
        else filters[field] = label;
        update();
      };
      group.append(button);
    }
    options.append(group);
  }
  function reset() {
    for (const field of Object.keys(filters)) delete filters[field];
    update();
  }
  panel.querySelector("#clear-traits").onclick = reset;
  return () => {
    panel.open = false;
    reset();
  };
}

export function showProfile({ voice, choices, action, preview, choose, back }) {
  const panel = document.querySelector("#profile");
  const { metrics, tags, samples, similar } = profileFor(voice);
  const label = voiceLabel(voice);
  const close = action(t("返回列表"), t("返回音色列表"), back);
  close.className = "quiet";
  const apply = action(t("选用"), t("选用") + " " + label, () => choose(voice));
  apply.className = "primary";
  const bar = element("div", "", "actions");
  bar.append(close, apply);
  const list = element("dl", "");
  for (const [key, [name, unit]] of Object.entries(dimensions)) {
    list.append(element("dt", t(name)), element("dd", t(tags[key]) ?? "—"), element("dd", metrics[key] + " " + t(unit)));
  }
  const note = Object.keys(tags).length
    ? t("五段样音的中位数，标签按同语言比较。")
    : t("同语言样本较少，仅展示实测值。");
  const controls = element("div", "", "catalog-filters");
  const text = element("p", samples[0], "catalog-note");
  samples.forEach((sample, index) => {
    const button = action(t(scenes[index]), t("试听") + (document.documentElement.lang === "en" ? " " : "") + t(scenes[index]), () => {
      text.textContent = sample;
      for (const item of controls.children) item.setAttribute("aria-pressed", item === button);
      preview(voice, sample);
    });
    button.setAttribute("aria-pressed", index === 0);
    controls.append(button);
  });
  panel.replaceChildren(bar, element("h3", label), element("small", voice), list,
    element("p", note, "catalog-note"), element("h4", t("标准试听 · 1.0×")), controls, text);
  const peers = similar.filter(id => choices.has(id));
  panel.append(element("h4", t("同语言相似音色")));
  if (!peers.length) panel.append(element("p", "暂无可选的相似音色。", "catalog-note"));
  for (const id of peers) {
    const row = element("div", "", "actions");
    const select = action(voiceLabel(id), t("选用") + " " + voiceLabel(id), () => choose(id));
    const listen = action(t("试听"), t("试听") + " " + voiceLabel(id), () => preview(id, text.textContent));
    row.append(select, listen);
    panel.append(row);
  }
  panel.hidden = false;
  panel.scrollTop = 0;
  close.focus();
}
