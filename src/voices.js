export const VOICE_PACK_BYTES = 522_240;
export const LEGACY_VOICE_IDS = ["zf_001", "zm_010", "af_maple", "af_sol", "bf_vale"];

export const LANGUAGE_LABELS = { zh: "普通话", "en-us": "美式英语", "en-gb": "英式英语" };
export const GENDER_LABELS = { female: "女声", male: "男声" };

// The pinned Kokoro v1.1 Chinese voice set has one pack for each number from 001 to 100.
const femaleNumbers = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 17, 18, 19, 21, 22, 23, 24, 26, 27, 28, 32, 36, 38, 39,
  40, 42, 43, 44, 46, 47, 48, 49, 51, 59, 60, 67, 70, 71, 72, 73, 74, 75, 76, 77, 78,
  79, 83, 84, 85, 86, 87, 88, 90, 92, 93, 94, 99,
]);

export const VOICE_CATALOG = [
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

const voiceById = new Map(VOICE_CATALOG.map(voice => [voice.id, voice]));

export function getVoice(id) {
  return voiceById.get(id);
}
