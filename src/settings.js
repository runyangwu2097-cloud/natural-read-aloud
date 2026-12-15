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

export function readSettings(values) {
  return {
    voice: Object.hasOwn(VOICES, values.voice) ? values.voice : DEFAULT_SETTINGS.voice,
    speed: Number.isFinite(values.speed) && values.speed >= 0.75 && values.speed <= 1.35
      ? values.speed
      : DEFAULT_SETTINGS.speed,
  };
}

export function chooseVoice(text, voice) {
  return voice === "auto" ? (/\p{Script=Han}/u.test(text) ? "zf_001" : "af_maple") : voice;
}

export function previewFor(voice) {
  if (voice.startsWith("z") || voice === "auto") {
    return "读到一段有意思的文字时，可以停下来听一听。句子里的停顿，有时比文字本身更有意思。";
  }
  return "Some stories are worth slowing down for. Take a moment, and listen to the way the words come together.";
}
