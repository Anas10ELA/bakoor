import test from "node:test";
import assert from "node:assert/strict";
import { AVATARS, avatarFor, cleanName, greetingKey, markSeen, profileInitial, profileName, readSeen } from "../src/lib/profile.js";

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) };
}

test("the shown name never is an e-mail address", () => {
  assert.equal(profileName({ preference: { display_name: "أنس" } }), "أنس");
  assert.equal(profileName({ preference: { display_name: "anas.mohsen@example.com" } }), "anas mohsen");
  assert.equal(profileName({ user: { email: "sara_ali@example.com" } }), "sara ali");
  assert.equal(profileName({ user: { full_name: "Sara Ali", email: "x@example.com" } }), "Sara Ali");
  assert.equal(profileName({ isDemo: true, preference: { display_name: "مستخدم بكور" }, guest: "ضيف بكور" }), "ضيف بكور");
  assert.equal(profileName({ isDemo: true, preference: { display_name: "سارة" }, guest: "ضيف بكور" }), "سارة");
  assert.equal(profileName({ guest: "ضيف" }), "ضيف");
});

test("initials and names are tidy", () => {
  assert.equal(profileInitial("أنس"), "أ");
  assert.equal(profileInitial("sara"), "S");
  assert.equal(profileInitial(""), "ب");
  assert.equal(cleanName("  أنس   محسن  "), "أنس محسن");
  assert.equal(cleanName("x".repeat(60)).length, 40);
});

test("avatars: Bakoor's own set, unknown keys fall back to the initial", () => {
  assert.equal(AVATARS[0].key, "initial");
  assert.equal(new Set(AVATARS.map((a) => a.key)).size, AVATARS.length);
  assert.equal(avatarFor("crescent").icon, "Moon");
  assert.equal(avatarFor("nope").key, "initial");
  assert.equal(AVATARS.some((a) => /violet|purple|#8b5cf6|#7c3aed/i.test(`${a.background}${a.color}`)), false);
});

test("«أهلاً بك» on the first day, «مرحباً بعودتك» after", () => {
  const now = Date.parse("2026-11-26T12:00:00Z");
  assert.equal(greetingKey({ createdDate: "2026-11-26T08:00:00Z", now }), "welcomeFirst");
  assert.equal(greetingKey({ createdDate: "2026-11-20T08:00:00Z", now }), "welcomeBack");
  const storage = memoryStorage();
  assert.equal(greetingKey({ seenBefore: readSeen(storage, "demo") }), "welcomeFirst");
  markSeen(storage, "demo");
  assert.equal(greetingKey({ seenBefore: readSeen(storage, "demo") }), "welcomeBack");
  assert.equal(readSeen(storage, "other"), false);
});
