import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve(process.env.TTS_EXTENSION_DIR || "extension");
const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  viewport: { width: 380, height: 520 },
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
try {
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent("serviceworker");
  const popup = await browser.newPage();
  popup.setDefaultTimeout(6000);
  const errors = [];
  popup.on("pageerror", error => errors.push(error.message));
  await popup.goto(new URL("popup.html", worker.url()).href);
  const language = popup.locator("#ui-language");
  const automatic = await worker.evaluate(() => chrome.i18n.getUILanguage().startsWith("zh") ? "zh-CN" : "en");
  const ready = lang => popup.waitForFunction(value =>
    document.documentElement.lang === value && !!document.querySelector("#voice-name").textContent, lang);
  await ready(automatic);
  async function switchTo(value, lang) {
    await Promise.all([popup.waitForEvent("load"), language.selectOption(value)]);
    await ready(lang);
    assert.equal(await language.inputValue(), value);
  }
  await switchTo("en", "en");
  assert.equal(await popup.title(), "Natural Read Aloud");
  assert.doesNotMatch(await popup.innerText("main").then(text => text.replace("简体中文", "")), /[一-龥]/);
  await popup.click("#voice");
  await popup.fill("#voice-search", "maple");
  await popup.click('[data-action="favorite"]');
  await popup.waitForSelector('[data-action="favorite"][aria-pressed=true]');
  await popup.click('[data-action="details"]');
  const details = await popup.innerText("#profile");
  assert.match(details, /Intonation/);
  assert.doesNotMatch(details, /[一-龥]/);
  await popup.click("#profile .primary");
  await popup.waitForFunction(() => document.querySelector("#voice-name").textContent.includes("Maple"));
  await popup.click("#voice");
  await popup.click("#traits summary");
  const low = popup.getByRole("button", { name: "Low", exact: true });
  await low.click();
  assert.equal(await low.getAttribute("aria-pressed"), "true");
  await popup.click("#clear-traits");
  await popup.click("#close-catalog");
  await switchTo("zh", "zh-CN");
  assert.equal(await popup.innerText("#voice-name"), "美式英语 · Maple");
  assert.equal(await popup.innerText("#favorite"), "已收藏");
  await switchTo("auto", automatic);
  assert.deepEqual(errors, []);
  console.log("Language switching, traits, profile, voice and favorites passed.");
} finally {
  await browser.close();
}
