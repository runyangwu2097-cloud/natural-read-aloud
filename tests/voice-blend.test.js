import assert from "node:assert/strict";
import { test } from "node:test";
import { KokoroTTS } from "@uzen/kokoro-js";

import { blendStyle } from "../server/voice-blend.js";
import { chooseVoice, parseVoice, readFavorites, readSettings, voiceKey, voiceLabel } from "../src/settings.js";
import { VOICE_CATALOG } from "../src/voices.js";

test("the built-in catalog has every voice supported by the pinned Kokoro runtime", () => {
  const original = VOICE_CATALOG.filter(v => v.model === "kokoro-v1.1-zh");
  assert.equal(new Set(VOICE_CATALOG.map(v => v.id)).size, 157);
  assert.equal(parseVoice({ a: "af_maple", b: "af_heart", weight: 50 }), null);
  assert.equal(parseVoice("jf_alpha"), "jf_alpha");
  const { voices } = new KokoroTTS(null, null);
  assert.deepEqual(original.map(({ id }) => id).sort(), Object.keys(voices).sort());
  for (const voice of original) {
    assert.equal(voice.language, voices[voice.id].language);
    assert.equal(voice.gender, voices[voice.id].gender.toLowerCase());
    assert.equal(parseVoice(voice.id), voice.id);
  }
  assert.equal(voiceLabel("zf_099"), "普通话 · 女声 099");
  assert.equal(parseVoice("zf_100"), null);
});

test("saved presets and same-language blends round-trip", () => {
  const mix = { a: "zf_001", b: "zm_010", weight: 70 };
  assert.deepEqual(readSettings({ voice: "af_maple", speed: 1.15 }), { voice: "af_maple", speed: 1.15 });
  assert.equal(chooseVoice("你好", "auto"), "zf_001");
  assert.deepEqual(readSettings({ voice: mix }).voice, mix);
  assert.equal(chooseVoice("English", "auto"), "af_maple");
  assert.deepEqual(parseVoice({ a: "bf_vale", b: "af_maple", weight: 30 }),
    { a: "bf_vale", b: "af_maple", weight: 30 });
  assert.equal(parseVoice({ ...mix, weight: 0 }), mix.b);
  assert.equal(parseVoice({ ...mix, weight: 100 }), mix.a);
  assert.equal(parseVoice({ ...mix, b: "af_maple" }), null);
  assert.equal(parseVoice({ ...mix, b: mix.a }), null);
  assert.equal(parseVoice({ ...mix, a: "auto" }), null);
  assert.equal(parseVoice({ ...mix, weight: "70" }), null);
  assert.equal(parseVoice({ ...mix, weight: 101 }), null);
  assert.deepEqual([...readFavorites(["auto", "bf_vale", mix, mix, null])],
    [["bf_vale", "bf_vale"], [voiceKey(mix), mix]]);
});

test("mixing selects the Kokoro style row and weights each component", () => {
  const left = Buffer.alloc(510 * 256 * 4);
  const right = Buffer.alloc(left.length);
  left.writeFloatLE(8, (3 * 256 + 255) * 4);
  right.writeFloatLE(4, (3 * 256 + 255) * 4);
  right.writeFloatLE(12, 509 * 256 * 4);
  left.writeFloatLE(8, 0);
  const style = blendStyle(left, right, 0.75, 5);
  assert.equal(style.length, 256);
  assert.equal(style[255], 7);
  assert.equal(style[0], 0);
  assert.equal(blendStyle(left, right, 0.75, 600)[0], 3);
  assert.equal(blendStyle(left, right, 0.75, 1)[0], 6);
});
