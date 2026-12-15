import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const english = process.argv.includes("--english");
const profile = await mkdtemp(join(tmpdir(), "natural-read-aloud-"));
const extension = resolve(process.env.TTS_EXTENSION_DIR || "extension");
const configuration = JSON.parse(await readFile(join(extension, "connection.json"), "utf8"));
const origin = process.env.TTS_EXPECTED_ORIGIN || configuration.server;
assert.equal(configuration.server, origin);
const fixtureUrl = "http://127.0.0.1:13791/";
let browser;
try {
  browser = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      "--enable-unsafe-extension-debugging",
    ],
  });
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent("serviceworker");
  await worker.evaluate(uiLanguage => chrome.storage.local.set({ uiLanguage }), english ? "en" : "zh");
  const id = new URL(worker.url()).hostname;
  const requestOrigins = new Set();
  await browser.route(fixtureUrl, route => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: '<!doctype html><meta charset="utf-8"><p id="sample">这段文字来自实际网页。听听句子之间的停顿。</p>',
  }));
  browser.on("request", request => {
    if (request.url().startsWith("http") && request.url() !== fixtureUrl) {
      requestOrigins.add(new URL(request.url()).origin);
    }
  });
  const popup = await browser.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.waitForFunction(name => document.title === name, english ? "Natural Read Aloud" : "自然朗读");
  const status = await popup.evaluate(async () => {
    const { server, token } = await fetch(chrome.runtime.getURL("connection.json")).then(r => r.json());
    const response = await fetch(server + "/v1/status", {
      headers: { Authorization: `Bearer ${token}` },
      credentials: "omit",
      redirect: "error",
    });
    return response.status;
  });
  assert.equal(status, 200);
  const phase = () => popup.locator("#status").getAttribute("data-phase");
  const waitForPhase = state => popup.waitForFunction(
    state => [state, "error"].includes(document.querySelector("#status").dataset.phase), state,
  );
  const shouldPlay = async () => {
    await waitForPhase("playing");
    assert.equal(await phase(), "playing", await popup.locator("#status").textContent());
  };

  await popup.locator("#preview").click();
  await shouldPlay();
  await popup.locator("#toggle").click();
  await waitForPhase("paused");
  assert.equal(await phase(), "paused");
  await popup.locator("#toggle").click();
  await shouldPlay();
  await popup.locator("#stop").click();
  await popup.waitForFunction(text => document.querySelector("#status").textContent === text,
    english ? "Stopped." : "已停止。");

  await popup.locator("#voice").click();
  await popup.locator("#voice-search").fill("af_maple");
  await popup.getByRole("button", { name: english ? "US English · Maple" : "美式英语 · Maple", exact: true }).click();
  await popup.locator("#preview").click();
  await shouldPlay();
  await popup.waitForFunction(text => document.querySelector("#status").textContent === text,
    english ? "Finished reading." : "朗读结束。");

  const fixture = await browser.newPage();
  await fixture.goto(fixtureUrl);
  await fixture.bringToFront();
  await fixture.locator("#sample").evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    window.getSelection().addRange(range);
  });
  const browserCdp = await browser.browser().newBrowserCDPSession();
  const { targetInfos } = await browserCdp.send("Target.getTargets", {
    filter: [{ type: "tab" }, { exclude: true }],
  });
  const target = targetInfos.find(tab => tab.url === fixtureUrl);
  assert(target, JSON.stringify(targetInfos));
  await browserCdp.send("Extensions.triggerAction", { id, targetId: target.targetId });
  const tabId = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.storage.local.set({ voice: "auto" });
    return tab.id;
  });
  await popup.evaluate(tabId => chrome.runtime.sendMessage({
    target: "background", command: "read", tabId,
  }), tabId);
  await shouldPlay();
  await popup.waitForFunction(text => document.querySelector("#status").textContent === text,
    english ? "Finished reading." : "朗读结束。");
  assert(requestOrigins.has(origin), JSON.stringify([...requestOrigins]));
  assert.deepEqual([...requestOrigins], [origin]);
  console.log("浏览器验证通过：中英文、真实网页划词、暂停、继续、停止及远程服务来源。");
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
