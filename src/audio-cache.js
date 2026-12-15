import { voiceKey } from "./settings.js";

export const DEFAULT_CACHE_CAPACITY = 5;
export const MAX_CACHE_CAPACITY = 50;

const MAX_CLIP_BYTES = 2 * 1024 * 1024;
const DEFAULT_CONFIG = { key: "config", capacity: DEFAULT_CACHE_CAPACITY, clock: 0 };
let database;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openCache() {
  if (!database) {
    const request = indexedDB.open("natural-read-aloud-audio", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("clips", { keyPath: "key" });
      store.createIndex("used", "used");
    };
    database = requestResult(request).catch(error => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

async function withClips(mode, action) {
  const db = await openCache();
  const transaction = db.transaction("clips", mode);
  const committed = new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
  const store = transaction.objectStore("clips");
  const result = action(store);
  const [value] = await Promise.all([result, committed]);
  return value;
}

async function getConfig(store) {
  return await requestResult(store.get(DEFAULT_CONFIG.key)) ?? { ...DEFAULT_CONFIG };
}

async function trim(store, capacity) {
  const keys = await requestResult(store.index("used").getAllKeys());
  for (const key of keys.slice(0, Math.max(0, keys.length - capacity))) store.delete(key);
}

export function getCacheCapacity() {
  return withClips("readonly", async store => (await getConfig(store)).capacity);
}

export function setCacheCapacity(capacity) {
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > MAX_CACHE_CAPACITY) {
    throw new RangeError("Invalid audio cache capacity");
  }
  return withClips("readwrite", async store => {
    const config = await getConfig(store);
    store.put({ ...config, capacity });
    await trim(store, capacity);
  });
}

export async function audioCacheKey(connection, segment, voice, speed) {
  const input = JSON.stringify([connection.server, connection.token, segment, voiceKey(voice), speed]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function cachedAudio(key, bytes) {
  if (bytes?.byteLength > MAX_CLIP_BYTES) return Promise.resolve(null);
  return withClips("readwrite", async store => {
    const config = await getConfig(store);
    if (!config.capacity) return null;
    const clip = bytes ? { key, bytes } : await requestResult(store.get(key));
    if (!clip) return null;
    config.clock += 1;
    store.put(config);
    store.put({ ...clip, used: config.clock });
    if (bytes) await trim(store, config.capacity);
    return clip.bytes;
  });
}
