import { test } from "node:test";
import assert from "node:assert/strict";
import { dimensions, matchesProfile, profileFor } from "../src/voice-profile.js";
import { PREVIEW_LIMIT, voiceLanguage } from "../src/settings.js";
import { VOICE_CATALOG } from "../src/voices.js";

test("every preset has measurable traits, usable samples and distinct same-language neighbors", () => {
  for (const { id } of VOICE_CATALOG) {
    const { metrics, tags, samples, similar } = profileFor(id);
    assert.deepEqual(Object.keys(metrics), Object.keys(dimensions));
    assert(Object.values(metrics).every(Number.isFinite));
    if (metrics.pausePercent === 0 && tags.pausePercent) assert.equal(tags.pausePercent, "较少");
    assert(metrics.pitchHz >= 70 && metrics.pitchHz <= 450);
    assert(metrics.pausePercent >= 0 && metrics.pausePercent < 100);
    assert.equal(samples.length, 5);
    assert(samples.every(text => text.length > 0 && text.length <= PREVIEW_LIMIT));
    const language = voiceLanguage(id);
    const peers = VOICE_CATALOG.filter(voice => voiceLanguage(voice.id) === language && voice.id !== id);
    assert.equal(similar.length, Math.min(3, peers.length));
    assert.equal(new Set(similar).size, similar.length);
    assert(similar.every(other => other !== id && voiceLanguage(other) === language));
    if (peers.length < 2) assert.deepEqual(tags, {});
  }
});

test("multi-trait filtering excludes auto, unmeasured blends and mismatched traits", () => {
  const filters = { pitchHz: "低沉", charactersPerMinute: "舒缓" };
  assert(!matchesProfile(profileFor("auto"), filters));
  assert(!matchesProfile(profileFor({ a: "zf_001", b: "zm_010", weight: 70 }), filters));
  assert(!matchesProfile(profileFor("ff_siwis"), filters));
  assert(!matchesProfile({ tags: { ...filters, pitchHz: "高音" } }, filters));
  assert(matchesProfile({ tags: filters }, filters));
});
