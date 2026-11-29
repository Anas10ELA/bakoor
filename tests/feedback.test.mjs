import test from "node:test";
import assert from "node:assert/strict";
import { PATTERNS, completionMoment, feedback, readFeedbackSettings, writeFeedbackSettings } from "../src/lib/feedback.js";

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) };
}

test("a prayer, the fifth prayer, and anything else", () => {
  const prayers = ["prayer-Fajr", "prayer-Dhuhr"];
  assert.equal(completionMoment("task-1", new Set(["task-1"]), prayers), "success");
  assert.equal(completionMoment("prayer-Fajr", new Set(["prayer-Fajr"]), prayers), "prayerDone");
  assert.equal(completionMoment("prayer-Dhuhr", new Set(prayers), prayers), "allPrayers");
});

test("vibrates the named pattern and chimes only for prayers", () => {
  const calls = [];
  const nav = { vibrate: (pattern) => { calls.push(pattern); return true; } };
  const sounds = [];
  const result = feedback("prayerDone", { nav, settings: { haptics: true, sound: true }, playSound: (tone) => sounds.push(tone) });
  assert.deepEqual(calls, [PATTERNS.prayerDone]);
  assert.equal(result.vibrated, true);
  assert.equal(sounds.length, 1);
  feedback("success", { nav, settings: { haptics: true, sound: true }, playSound: (tone) => sounds.push(tone) });
  assert.equal(sounds.length, 1);
});

test("respects the settings and a browser without vibration (iPhone)", () => {
  const calls = [];
  const nav = { vibrate: (pattern) => calls.push(pattern) };
  feedback("success", { nav, settings: { haptics: false, sound: false }, playSound: () => {} });
  assert.equal(calls.length, 0);
  const result = feedback("success", { nav: {}, settings: { haptics: true, sound: false }, playSound: () => {} });
  assert.equal(result.vibrated, false);
});

test("settings default to on and survive a round trip", () => {
  const storage = memoryStorage();
  assert.deepEqual(readFeedbackSettings(storage), { haptics: true, sound: true });
  writeFeedbackSettings({ haptics: false, sound: true }, storage);
  assert.deepEqual(readFeedbackSettings(storage), { haptics: false, sound: true });
  assert.deepEqual(readFeedbackSettings({ getItem: () => "{broken" }), { haptics: true, sound: true });
});
