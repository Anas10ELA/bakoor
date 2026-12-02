import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INSTALL_KEY, installOffer, iosSafari, isStandalone, recordVisit, restInstall } from "../src/lib/install.js";
import { KEYBOARD_GAP, isTypingField, keyboardOpen } from "../src/lib/keyboard.js";

// Launch L3 (2026-12-02): «أضف بكور إلى شاشتك الرئيسية», the keyboard, Google Play preparation.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const memory = (seed = {}) => { const data = new Map(Object.entries(seed)); return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }; };
const UA = {
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1",
  linkedin: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30 Safari/604.1",
};

test("idea 8: offered from the second day, as the browser's dialog or Safari's two steps", () => {
  const store = memory();
  recordVisit(store, "2026-12-01");
  recordVisit(store, "2026-12-01");
  assert.equal(installOffer({ storage: store, today: "2026-12-01", userAgent: UA.android, promptReady: true }), null, "not on the first day");
  recordVisit(store, "2026-12-02");
  assert.deepEqual(JSON.parse(store.data.get(INSTALL_KEY)).days, ["2026-12-01", "2026-12-02"], "one entry per day");
  assert.equal(installOffer({ storage: store, today: "2026-12-02", userAgent: UA.android, promptReady: true }), "prompt");
  assert.equal(installOffer({ storage: store, today: "2026-12-02", userAgent: UA.android, promptReady: false }), null, "no dialog yet on Android: nothing to offer");
  assert.equal(installOffer({ storage: store, today: "2026-12-02", userAgent: UA.iphone }), "ios");
  assert.equal(installOffer({ storage: store, today: "2026-12-02", userAgent: UA.iphoneChrome }), null, "Chrome on iPhone cannot follow Safari's steps");
  assert.equal(installOffer({ storage: store, today: "2026-12-02", userAgent: UA.linkedin, promptReady: true }), null, "not inside another app");
  assert.equal(installOffer({ storage: store, today: "2026-12-02", userAgent: UA.android, promptReady: true, standalone: true }), null, "already installed");
  restInstall(store, "2026-12-02");
  assert.equal(installOffer({ storage: store, today: "2026-12-20", userAgent: UA.android, promptReady: true }), null, "«ليس الآن» rests it");
  assert.equal(installOffer({ storage: store, today: "2027-01-02", userAgent: UA.android, promptReady: true }), "prompt", "after 30 days");
  assert.equal(installOffer({ storage: memory({ [INSTALL_KEY]: "{broken" }), today: "2026-12-02", userAgent: UA.android, promptReady: true }), null);
  assert.equal(iosSafari(UA.iphone), true);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: true }), navigator: {} }), true);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true);
  assert.equal(isStandalone(null), false);
});

test("the keyboard: open while a typing field is in use and the visible height dropped by more than 150", () => {
  assert.equal(KEYBOARD_GAP, 150);
  assert.equal(keyboardOpen({ baseline: 844, height: 500, editing: true }), true);
  assert.equal(keyboardOpen({ baseline: 844, height: 760, editing: true }), false, "an address bar, not a keyboard");
  assert.equal(keyboardOpen({ baseline: 844, height: 500, editing: false }), false);
  assert.equal(isTypingField({ tagName: "TEXTAREA" }), true);
  assert.equal(isTypingField({ tagName: "INPUT", getAttribute: () => "email" }), true);
  assert.equal(isTypingField({ tagName: "INPUT", getAttribute: () => null }), true);
  assert.equal(isTypingField({ tagName: "INPUT", getAttribute: () => "checkbox" }), false);
  assert.equal(isTypingField({ tagName: "BUTTON" }), false);
  assert.equal(isTypingField(null), false);
});

test("wired at start-up; the page shrinks with the keyboard; the bar and the add button step aside", () => {
  const main = read("src/main.jsx");
  assert.match(main, /captureInstallPrompt\(\);\r?\nwatchKeyboard\(\);/);
  assert.match(read("index.html"), /<meta name="viewport" content="[^"]*interactive-widget=resizes-content/);
  const css = read("src/spacing.css");
  assert.match(css, /html\[data-keyboard="open"\] \.planner-app \.workspace-nav,\s*html\[data-keyboard="open"\] \.planner-app \.live-add-fab \{ visibility: hidden; pointer-events: none; \}/);
  assert.match(read("src/components/Dashboard.jsx"), /installCard=\{isShowcase \? null : <InstallCard language=\{language\} today=\{todayDate\} \/>\}/);
});

test("Google Play and the acceptance list are written down, without secrets", () => {
  const play = read("docs/google-play-twa.md");
  for (const words of ["bubblewrap init --manifest https://bakoor-42e34f57.base44.app/manifest.webmanifest", "assetlinks.json", "Play App Signing", "200 application/json", "`[]`", "لا تضعه في git"]) assert.ok(play.includes(words), words);
  const list = read("docs/launch-acceptance.md");
  assert.equal((list.match(/^\| \d+ \|/gm) || []).length, 20);
  assert.match(list, /لوحة المفاتيح لا تغطي الحقل/);
  const i18n = read("src/lib/i18n.js");
  for (const key of ["installTitle", "installBody", "installAdd", "installLater", "installIosSteps"]) assert.equal((i18n.match(new RegExp(`\\b${key}:`, "g")) || []).length, 2, key);
});
