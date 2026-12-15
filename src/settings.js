import { t } from "./i18n.js";
import { getVoice, LANGUAGE_LABELS } from "./voices.js";

export const DEFAULT_SETTINGS = { voice: "auto", speed: 1 };
export const IDLE = { phase: "idle", message: "选中文字后，右键选择「自然朗读」。" };
export const PREVIEW_LIMIT = 120;

export function voiceLanguage(voice) {
  const language = getVoice(voice)?.language;
  return language ? language.split("-")[0] : null;
}

export function parseVoice(value) {
  if (value === "auto" || voiceLanguage(value)) return value;
  if (!value || typeof value !== "object") return null;
  const { a, b, weight } = value;
  const language = voiceLanguage(a);
  if (!language || getVoice(a).model !== getVoice(b)?.model || voiceLanguage(b) !== language || a === b ||
      !Number.isInteger(weight) || weight < 0 || weight > 100) return null;
  if (weight === 0) return b;
  if (weight === 100) return a;
  return { a, b, weight };
}

export function voiceKey(voice) {
  return typeof voice === "string" ? voice : `${voice.a}|${voice.b}|${voice.weight}`;
}

export function voiceName(id) {
  const { name } = getVoice(id);
  return name.replace(/^(女声|男声) /, (_, gender) => t(gender) + " ");
}

export function voiceLabel(voice) {
  if (voice === "auto") return t("自动选择");
  if (typeof voice === "string") {
    const { language } = getVoice(voice);
    return `${t(LANGUAGE_LABELS[language])} · ${voiceName(voice)}`;
  }
  const { a, b, weight } = voice;
  return `${t("融合")} · ${voiceName(a)} ${weight}% / ${voiceName(b)} ${100 - weight}%`;
}

export function readFavorites(values) {
  const favorites = new Map();
  if (Array.isArray(values)) {
    for (const value of values) {
      const voice = parseVoice(value);
      if (voice && voice !== "auto") favorites.set(voiceKey(voice), voice);
    }
  }
  return favorites;
}

export function readSettings(values) {
  return {
    voice: parseVoice(values.voice) ?? DEFAULT_SETTINGS.voice,
    speed: Number.isFinite(values.speed) && values.speed >= 0.75 && values.speed <= 1.35
      ? values.speed
      : DEFAULT_SETTINGS.speed,
  };
}

export function chooseVoice(text, voice) {
  return voice === "auto" ? (/\p{Script=Han}/u.test(text) ? "zf_001" : "af_maple") : voice;
}

export function previewFor(voice) {
  const preset = typeof voice === "string" ? voice : voice.a;
  if (preset === "auto" || voiceLanguage(preset) === "zh") {
    return "读到一段有意思的文字时，可以停下来听一听。句子里的停顿，有时比文字本身更有意思。";
  }
  const samples = {
    ja: "今日はいい天気ですね。散歩に行きましょう。",
    es: "Hoy hace buen tiempo. Vamos a dar un paseo.",
    fr: "Il fait beau aujourd’hui. Allons nous promener.",
    hi: "आज मौसम बहुत अच्छा है। चलिए घूमने चलते हैं।",
    it: "Oggi è una bella giornata. Facciamo una passeggiata.",
    pt: "Hoje o dia está lindo. Vamos passear.",
  };
  return samples[voiceLanguage(preset)] ?? "Some stories are worth slowing down for. Take a moment, and listen to the way the words come together.";
}
