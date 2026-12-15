import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";

import { env } from "@huggingface/transformers";
import { KokoroTTS } from "@uzen/kokoro-js";
import { chooseVoice, parseVoice } from "../src/settings.js";
import { multilingualEngine } from "./multilingual.js";
import { getVoice, MULTILINGUAL_MODEL, VOICE_CATALOG, VOICE_PACK_BYTES } from "../src/voices.js";
import { dimensions, matchesProfile, profileFor } from "../src/voice-profile.js";
import { speechSegments } from "../src/text.js";
import { createVoiceBlender } from "./voice-blend.js";
import { wav } from "./wav.js";

const modelId = "onnx-community/Kokoro-82M-v1.1-zh-ONNX";
const modelPath = resolve(process.env.TTS_MODELS_DIR || "models");
const voicePath = resolve(modelPath, modelId, "voices");
const multilingual = multilingualEngine(modelPath);
const voices = VOICE_CATALOG.filter(({ id, model }) => {
  if (model === MULTILINGUAL_MODEL) return multilingual.installed;
  const pack = statSync(resolve(voicePath, `${id}.bin`), { throwIfNoEntry: false });
  return pack?.isFile() && pack.size === VOICE_PACK_BYTES;
});
const availableVoices = new Set(voices.map(({ id }) => id));
const tokenFile = process.env.TTS_API_TOKEN_FILE;
const token = tokenFile ? readFileSync(tokenFile, "utf8").trim() : "";
if (!/^[A-Za-z0-9_-]{32,}$/.test(token)) throw new Error("Set TTS_API_TOKEN_FILE to a strong token.");

function digest(value) {
  return createHash("sha256").update(value).digest();
}

const authorization = digest(`Bearer ${token}`);
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = `${modelPath}/`;
env.useFSCache = false;
const tts = await KokoroTTS.from_pretrained(modelId, {
  dtype: "fp32",
  device: "cpu",
  voicePath,
});
const blendVoice = createVoiceBlender(tts, voicePath);
let busy = false;

function json(response, status, data, headers = {}) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(data));
}

async function readInput(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 8_192) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

const server = createServer({
  requestTimeout: 8_000,
  headersTimeout: 5_000,
  keepAliveTimeout: 5_000,
}, async (request, response) => {
  const { method, url, headers } = request;
  if (method === "GET" && url === "/health") {
    json(response, 200, { ok: true });
    return;
  }
  if (!timingSafeEqual(authorization, digest(headers.authorization ?? ""))) {
    request.resume();
    json(response, 401, { error: "unauthorized" }, { "WWW-Authenticate": "Bearer" });
    return;
  }
  if (method === "GET" && url === "/v1/status") {
    json(response, 200, { ok: true });
    return;
  }
  const [path, query] = url.split("?");
  if (method === "GET" && path === "/v1/voices") {
    const filters = new URLSearchParams(query);
    const traits = Object.fromEntries([...filters].filter(([key]) => Object.hasOwn(dimensions, key)));
    const selected = voices
      .filter(voice => ["language", "gender", "model"].every(key =>
        !filters.has(key) || voice[key] === filters.get(key)))
      .map(voice => {
        const profile = profileFor(voice.id);
        profile.similar = profile.similar.filter(id => availableVoices.has(id));
        return { ...voice, profile };
      })
      .filter(voice => matchesProfile(voice.profile, traits));
    json(response, 200, { voices: selected });
    return;
  }
  if (method !== "POST" || url !== "/v1/audio/speech") {
    request.resume();
    json(response, 404, { error: "not_found" });
    return;
  }
  if (busy) {
    request.resume();
    json(response, 429, { error: "busy" }, { "Retry-After": "1" });
    return;
  }
  busy = true;
  try {
    const payload = await readInput(request);
    const input = typeof payload?.input === "string" ? payload.input.trim() : "";
    const voice = parseVoice(payload?.voice ?? "auto");
    const speed = payload?.speed ?? 1;
    if (!input || input.length > 600 || !voice ||
        !Number.isFinite(speed) || speed < 0.75 || speed > 1.35) {
      request.resume();
      json(response, 400, { error: "invalid_input" });
      return;
    }
    const speaker = chooseVoice(input, voice);
    const presets = typeof speaker === "string" ? [speaker] : [speaker.a, speaker.b];
    if (!presets.every(id => availableVoices.has(id))) {
      json(response, 422, { error: "voice_unavailable" });
      return;
    }
    const preset = getVoice(presets[0]);
    const useMultilingual = preset.model === MULTILINGUAL_MODEL;
    const engine = !useMultilingual && typeof speaker === "object" ? blendVoice(speaker) : tts;
    const options = { voice: speaker.a ?? speaker, speed };
    const audio = [];
    let sampleRate;
    for (const segment of speechSegments(input)) {
      if (response.destroyed) return;
      const result = useMultilingual
        ? await multilingual.generate(segment, speaker, speed, preset.language)
        : await engine.generate(segment, options);
      audio.push(result.audio);
      sampleRate = result.sampling_rate;
    }
    if (response.destroyed) return;
    const body = wav(audio, sampleRate);
    response.writeHead(200, {
      "Content-Type": "audio/wav",
      "Content-Length": body.length,
      "Cache-Control": "no-store",
    });
    response.end(body);
  } catch {
    console.error("Speech synthesis failed.");
    if (!response.destroyed) json(response, 500, { error: "synthesis_failed" });
  } finally {
    busy = false;
  }
});

const port = Number(process.env.TTS_PORT || 18733);
server.listen(port, "127.0.0.1", () => console.log(`Kokoro is ready on 127.0.0.1:${port}.`));
