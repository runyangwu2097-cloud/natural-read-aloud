export const VOICES = {
  auto: "自动选择",
  zf_001: "普通话 · 女声",
  zm_010: "普通话 · 男声",
  af_maple: "美式英语 · Maple",
  af_sol: "美式英语 · Sol",
  bf_vale: "英式英语 · Vale",
};

export const DEFAULT_SETTINGS = { voice: "auto", speed: 1 };
export const IDLE = { phase: "idle", message: "选中文字后，右键选择「自然朗读」。" };
export const PREVIEW_LIMIT = 120;

export function voiceLanguage(voice) {
  if (typeof voice !== "string" || voice === "auto" || !Object.hasOwn(VOICES, voice)) return null;
  return voice.startsWith("z") ? "zh" : "en";
}

export function parseVoice(value) {
  if (value === "auto" || voiceLanguage(value)) return value;
  if (!value || typeof value !== "object") return null;
  const { a, b, weight } = value;
  const language = voiceLanguage(a);
  if (!language || voiceLanguage(b) !== language || a === b ||
      !Number.isInteger(weight) || weight < 0 || weight > 100) return null;
  if (weight === 0) return b;
  if (weight === 100) return a;
  return { a, b, weight };
}

export function voiceKey(voice) {
  return typeof voice === "string" ? voice : `${voice.a}|${voice.b}|${voice.weight}`;
}

function shortVoiceLabel(voice) {
  return VOICES[voice].split(" · ").at(-1);
}

export function voiceLabel(voice) {
  if (typeof voice === "string") return VOICES[voice];
  const { a, b, weight } = voice;
  return `融合 · ${shortVoiceLabel(a)} ${weight}% / ${shortVoiceLabel(b)} ${100 - weight}%`;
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
  return "Some stories are worth slowing down for. Take a moment, and listen to the way the words come together.";
}
