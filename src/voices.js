export const VOICE_PACK_BYTES = 522_240;
export const LEGACY_VOICE_IDS = ["zf_001", "zm_010", "af_maple", "af_sol", "bf_vale"];

export const LANGUAGE_LABELS = {
  ja: "日语", es: "西班牙语", fr: "法语", hi: "印地语", it: "意大利语", "pt-br": "巴西葡萄牙语",
  zh: "普通话", "en-us": "美式英语", "en-gb": "英式英语",
};
export const GENDER_LABELS = { female: "女声", male: "男声" };

// The pinned Kokoro v1.1 Chinese voice set has one pack for each number from 001 to 100.
const femaleNumbers = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 17, 18, 19, 21, 22, 23, 24, 26, 27, 28, 32, 36, 38, 39,
  40, 42, 43, 44, 46, 47, 48, 49, 51, 59, 60, 67, 70, 71, 72, 73, 74, 75, 76, 77, 78,
  79, 83, 84, 85, 86, 87, 88, 90, 92, 93, 94, 99,
]);

export const MULTILINGUAL_MODEL = "kokoro-v1.0";
const languages = {
  a: "en-us", b: "en-gb", e: "es", f: "fr", h: "hi", i: "it", j: "ja", p: "pt-br", z: "zh",
};
const names = {
  af: "alloy aoede bella heart jessica kore nicole nova river sarah sky",
  am: "adam echo eric fenrir liam michael onyx puck santa",
  bf: "alice emma isabella lily",
  bm: "daniel fable george lewis",
  ef: "dora",
  em: "alex santa",
  ff: "siwis",
  hf: "alpha beta",
  hm: "omega psi",
  if: "sara",
  im: "nicola",
  jf: "alpha gongitsune nezumi tebukuro",
  jm: "kumo",
  pf: "dora",
  pm: "alex santa",
  zf: "xiaobei xiaoni xiaoxiao xiaoyi",
  zm: "yunjian yunxi yunxia yunyang",
};

const multilingual = Object.entries(names).flatMap(([prefix, list]) =>
  list.split(" ").map(name => ({
    id: prefix + "_" + name,
    name: name[0].toUpperCase() + name.slice(1),
    language: languages[prefix[0]],
    gender: prefix[1] === "f" ? "female" : "male",
    model: MULTILINGUAL_MODEL,
  })),
);

const original = [
  ...Array.from({ length: 100 }, (_, index) => {
    const number = index + 1;
    const code = String(number).padStart(3, "0");
    const female = femaleNumbers.has(number);
    const gender = female ? "female" : "male";
    return { id: `z${female ? "f" : "m"}_${code}`, name: `${GENDER_LABELS[gender]} ${code}`, language: "zh", gender };
  }),
  { id: "af_maple", name: "Maple", language: "en-us", gender: "female" },
  { id: "af_sol", name: "Sol", language: "en-us", gender: "female" },
  { id: "bf_vale", name: "Vale", language: "en-gb", gender: "female" },
];

export const VOICE_CATALOG = [
  ...original.map(voice => ({ ...voice, model: "kokoro-v1.1-zh" })),
  ...multilingual,
];

const voiceById = new Map(VOICE_CATALOG.map(voice => [voice.id, voice]));

export function getVoice(id) {
  return voiceById.get(id);
}
