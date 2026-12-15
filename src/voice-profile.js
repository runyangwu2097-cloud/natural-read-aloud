import profiles from "./profiles.json" with { type: "json" };
import samples from "./samples.json" with { type: "json" };
import { voiceLanguage } from "./settings.js";

export const dimensions = {
  pitchHz: ["音高", "Hz", ["低沉", "中音", "高音"]],
  spanSemitones: ["语调", "半音", ["平稳", "适中", "起伏明显"]],
  charactersPerMinute: ["语速", "字/分", ["舒缓", "中速", "偏快"]],
  pausePercent: ["停顿", "%", ["较少", "适量", "较多"]],
  centroidHz: ["亮度", "Hz", ["柔暗", "均衡", "明亮"]],
};

export function profileFor(id) {
  if (typeof id !== "string" || !Object.hasOwn(profiles, id)) return null;
  const { metrics, levels, similar } = profiles[id];
  const tags = {};
  for (const [field, level] of Object.entries(levels)) {
    tags[field] = dimensions[field][2][level + 1];
  }
  return { metrics, tags, similar, samples: samples[voiceLanguage(id)] };
}

export function matchesProfile(profile, filters) {
  return Object.entries(filters).every(([field, tag]) => profile?.tags[field] === tag);
}
