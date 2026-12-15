import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolveLocale } from "../src/i18n.js";

test("explicit popup language overrides the browser without changing voice language", () => {
  for (const locale of ["zh", "zh-CN", "zh-TW", "zh-HK"]) {
    assert.equal(resolveLocale("auto", locale), "zh");
    assert.equal(resolveLocale("en", locale), "en");
  }
  for (const locale of ["en-US", "en-GB", "fr", "ja"]) {
    assert.equal(resolveLocale("auto", locale), "en");
    assert.equal(resolveLocale("zh", locale), "zh");
  }
});

test("every manifest message is available in each packaged locale", () => {
  const manifest = readFileSync(new URL("../src/manifest.json", import.meta.url), "utf8");
  for (const locale of ["en", "zh_CN", "zh_TW"]) {
    const path = new URL(`../src/_locales/${locale}/messages.json`, import.meta.url);
    const messages = JSON.parse(readFileSync(path, "utf8"));
    for (const [, key] of manifest.matchAll(/__MSG_(\w+)__/g)) {
      assert.ok(messages[key]?.message, `${locale} missing ${key}`);
    }
  }
});
