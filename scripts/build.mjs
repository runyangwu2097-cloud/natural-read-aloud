import { chmod, copyFile, cp, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";
import { validateConnection } from "../src/connection.js";

const output = resolve(process.env.TTS_EXTENSION_DIR || "extension");
const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));
const connectionPath = process.env.TTS_CONNECTION_FILE;
await mkdir(output, { recursive: true });
if (connectionPath) {
  const connection = validateConnection(JSON.parse(await readFile(connectionPath, "utf8")));
  manifest.host_permissions = [`https://${new URL(connection.server).hostname}/*`];
  const connectionOutput = `${output}/connection.json`;
  await writeFile(connectionOutput, JSON.stringify(connection), { mode: 0o600 });
  await chmod(connectionOutput, 0o600);
} else {
  await unlink(`${output}/connection.json`).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
}
await writeFile(`${output}/manifest.json`, JSON.stringify(manifest, null, 2));
await cp("src/_locales", `${output}/_locales`, { recursive: true });
await copyFile("LICENSE", `${output}/LICENSE`);
await Promise.all(
  ["player.html", "popup.html", "popup.css", "icon-16.png", "icon-32.png", "icon-48.png", "icon-128.png"]
    .map(file => copyFile(`src/${file}`, `${output}/${file}`)),
);

await build({
  entryPoints: ["background", "popup", "player"].map(name => `src/${name}.js`),
  outdir: output,
  bundle: true,
  format: "esm",
  target: "chrome116",
  platform: "browser",
  minify: true,
});
