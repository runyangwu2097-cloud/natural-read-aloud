import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { RawAudio, Tensor } from "@huggingface/transformers";
import { KokoroTTS } from "@uzen/kokoro-js";

const STYLE_WIDTH = 256;
const LAST_STYLE_ROW = 509;
const VOICE_BYTES = (LAST_STYLE_ROW + 1) * STYLE_WIDTH * Float32Array.BYTES_PER_ELEMENT;

export function blendStyle(left, right, weight, tokenCount) {
  // Kokoro selects a row by phoneme length, excluding the two sentinel tokens.
  const row = Math.min(Math.max(tokenCount - 2, 0), LAST_STYLE_ROW);
  const start = row * STYLE_WIDTH * Float32Array.BYTES_PER_ELEMENT;
  const style = new Float32Array(STYLE_WIDTH);
  for (let index = 0; index < STYLE_WIDTH; index++) {
    const offset = start + index * Float32Array.BYTES_PER_ELEMENT;
    style[index] = left.readFloatLE(offset) * weight + right.readFloatLE(offset) * (1 - weight);
  }
  return style;
}

class BlendedKokoro extends KokoroTTS {
  constructor(tts, left, right, weight) {
    super(tts.model, tts.tokenizer);
    this.left = left;
    this.right = right;
    this.weight = weight;
  }

  async generate_from_ids(input_ids, { speed }) {
    const style = blendStyle(this.left, this.right, this.weight, input_ids.dims.at(-1));
    const { waveform } = await this.model({
      input_ids,
      style: new Tensor("float32", style, [1, STYLE_WIDTH]),
      speed: new Tensor("float32", [speed], [1]),
    });
    return new RawAudio(waveform.data, 24000);
  }
}

export function createVoiceBlender(tts, voicePath) {
  const packs = new Map();
  function loadPack(voice) {
    if (!packs.has(voice)) {
      const pack = readFileSync(resolve(voicePath, `${voice}.bin`));
      if (pack.length !== VOICE_BYTES) throw new Error("Unexpected Kokoro voice pack size.");
      packs.set(voice, pack);
    }
    return packs.get(voice);
  }
  return ({ a, b, weight }) => new BlendedKokoro(tts, loadPack(a), loadPack(b), weight / 100);
}
