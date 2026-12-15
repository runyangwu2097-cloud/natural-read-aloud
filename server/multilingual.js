import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export function multilingualEngine(root) {
  const directory = resolve(root, "kokoro-v1.0");
  const filename = process.env.TTS_MULTILINGUAL_PRECISION === "fp32"
    ? "kokoro-v1.0.onnx" : "kokoro-v1.0.int8.onnx";
  const model = resolve(directory, filename);
  const python = resolve(directory, "env/bin/python");
  const script = fileURLToPath(new URL("./multilingual.py", import.meta.url));
  const installed = [model, python, resolve(directory, "voices-v1.0.bin")].every(existsSync);
  let worker;
  let idleTimer;

  function close() {
    worker?.child.kill();
    worker = undefined;
  }

  function start() {
    const child = spawn(python, [script, model], { stdio: ["pipe", "pipe", "ignore"] });
    const lines = createInterface({ input: child.stdout });
    const failed = () => {
      if (worker?.child === child) close();
      lines.close();
    };
    child.on("error", failed);
    child.stdin.on("error", failed);
    child.on("exit", failed);
    return { child, lines };
  }

  // The HTTP server admits a single synthesis request at a time.
  async function generate(input, voice, speed, language) {
    clearTimeout(idleTimer);
    worker ??= start();
    const { child, lines } = worker;
    const timer = setTimeout(close, 25_000);
    try {
      const encoded = await new Promise((accept, reject) => {
        const stopped = () => reject(new Error("Speech worker stopped"));
        lines.once("close", stopped);
        lines.once("line", line => {
          lines.off("close", stopped);
          accept(line);
        });
        child.stdin.write(JSON.stringify({ input, voice, speed, language }) + "\n");
      });
      if (!encoded) throw new Error("No speech generated");
      const bytes = Buffer.from(encoded, "base64");
      return {
        audio: new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4),
        sampling_rate: 24000,
      };
    } finally {
      clearTimeout(timer);
      idleTimer = setTimeout(close, 300_000).unref();
    }
  }

  return { installed, generate };
}
