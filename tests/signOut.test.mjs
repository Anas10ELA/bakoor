import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clearAccountDevice, pendingChangeKeys, signOutKeys } from "../src/lib/signOut.js";
import { memoryScope } from "../src/lib/planOutbox.js";

function webStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    keys: () => [...map.keys()].sort(),
  };
}
const scope = (id) => encodeURIComponent(memoryScope(false, id));

test("sign-out removes this account's unsent changes, focus session and city — nothing else", () => {
  const mine = scope("u1");
  const other = scope("u2");
  const storage = webStorage({
    [`bakoor-plan-outbox-v1:${mine}:op-1`]: "{}",
    [`bakoor-plan-outbox-v1:${mine}:op-2`]: "{}",
    [`bakoor-plan-outbox-v1:${other}:op-9`]: "{}",
    [`bakoor-focus-v1:${mine}`]: "{}",
    [`bakoor-focus-v1:${other}`]: "{}",
    "bakoor-prayer-cache-v1": "[]",
    "bakoor-city-zone-v1": "{}",
    "bakoor-language": "ar",
    "bakoor-theme": "day",
    "bakoor-calendar-v1": "hijri",
  });
  const session = webStorage({ "bakoor-zaid-chat-v1": "{}", "bakoor-blueprint-pending-v1": "{}" });
  assert.equal(pendingChangeKeys(storage, "u1").length, 2);
  assert.equal(signOutKeys(storage, "u1").length, 5);
  assert.equal(clearAccountDevice(storage, "u1", session), 5);
  assert.deepEqual(storage.keys(), [`bakoor-focus-v1:${other}`, `bakoor-plan-outbox-v1:${other}:op-9`, "bakoor-calendar-v1", "bakoor-language", "bakoor-theme"].sort(), "another account's entries and display choices stay");
  assert.deepEqual(session.keys(), ["bakoor-blueprint-pending-v1"]);
});

test("no account, no storage: nothing breaks and nothing is removed", () => {
  const storage = webStorage({ "bakoor-language": "ar" });
  assert.deepEqual(pendingChangeKeys(storage, undefined), []);
  assert.equal(clearAccountDevice(storage, undefined), 0);
  assert.equal(clearAccountDevice(null, "u1"), 0);
  assert.deepEqual(storage.keys(), ["bakoor-language"]);
});

test("sign-out asks before deleting unsent changes, and the privacy page says what is removed", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /pendingChangeKeys\(store, user\?\.id\)\.length/);
  assert.match(app, /window\.confirm\(t\(language, "signOutPendingConfirm"\)\)/);
  assert.match(app, /clearAccountDevice\(store, user\?\.id/);
  // A snapshot save still waiting when sign-out starts must not write it back.
  assert.match(app, /if \(!signingOut\.current\) saveOfflineSnapshot/);
  assert.ok(app.indexOf("signingOut.current = true") < app.indexOf("clearOfflineSnapshot(store)"), "the guard is set before clearing");
  const page = readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8");
  assert.match(page, /ومدينتك وجلسة التركيز/);
  assert.match(page, /يسألك قبل حذفها/);
});
