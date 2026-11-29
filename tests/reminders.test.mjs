// Phase 3 (2026-11-18): adhan reminders and the offline shell.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fixtureTimings } from "./prayerFixture.mjs";
import { dateAtMinute, markSent, nextUnsent, readPrayerRemindersSetting, readSent, upcomingReminders, writePrayerRemindersSetting } from "../src/lib/reminders.js";

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)) };
};

test("only reminders still ahead are scheduled, soonest first", () => {
  const tomorrow = { ...fixtureTimings, Fajr: "05:01" };
  const events = upcomingReminders({ planDate: "2026-11-18", timings: fixtureTimings, nextTimings: tomorrow, now: new Date(2026, 10, 18, 13, 0) });
  assert.deepEqual(events.map((event) => event.prayer), ["Asr", "Maghrib", "Isha", "Fajr"]);
  assert.equal(events[0].at.getHours(), 15);
  assert.equal(events.at(-1).id, "2026-11-18:Fajr-next");
  assert.equal(events.at(-1).at.getDate(), 19, "after Isha comes tomorrow's Fajr");
  assert.equal(events.at(-1).at.getMinutes(), 1, "from tomorrow's own times");
  // Without tomorrow's times, today's Fajr is not reused for tomorrow (2026-11-18).
  const alone = upcomingReminders({ planDate: "2026-11-18", timings: fixtureTimings, now: new Date(2026, 10, 18, 13, 0) });
  assert.deepEqual(alone.map((event) => event.prayer), ["Asr", "Maghrib", "Isha"]);
});

test("an Isha after midnight is reminded on the next morning", () => {
  const north = { Fajr: "02:10", Sunrise: "03:40", Dhuhr: "13:20", Asr: "17:40", Maghrib: "22:55", Isha: "00:40" };
  const events = upcomingReminders({ planDate: "2026-06-20", timings: north, now: new Date(2026, 5, 20, 23, 0) });
  const isha = events.find((event) => event.prayer === "Isha");
  assert.equal(isha.at.getDate(), 21);
  assert.equal(isha.at.getHours(), 0);
  assert.equal(isha.at.getMinutes(), 40);
  assert.equal(dateAtMinute("2026-06-20", 1480).getTime(), new Date(2026, 5, 21, 0, 40).getTime());
});

test("a reminder already shown is not shown again", () => {
  const storage = memoryStorage();
  const events = upcomingReminders({ planDate: "2026-11-18", timings: fixtureTimings, now: new Date(2026, 10, 18, 13, 0) });
  assert.equal(nextUnsent(events, readSent(storage)).prayer, "Asr");
  markSent(storage, events[0].id);
  assert.equal(nextUnsent(events, readSent(storage)).prayer, "Maghrib");
  for (let index = 0; index < 60; index++) markSent(storage, `x${index}`);
  assert.ok(readSent(storage).length <= 41, "the list stays small");
});

test("the adhan reminder setting is off until turned on", () => {
  const storage = memoryStorage();
  assert.equal(readPrayerRemindersSetting(storage), false);
  writePrayerRemindersSetting(storage, true);
  assert.equal(readPrayerRemindersSetting(storage), true);
  assert.equal(readPrayerRemindersSetting({ getItem: () => { throw new Error("blocked"); } }), false);
});

test("the offline shell caches only this site's own files", async () => {
  const worker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(worker, /url\.origin !== self\.location\.origin\) return/);
  assert.match(worker, /request\.method !== "GET"\) return/);
  const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.dir, "rtl");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /rel="manifest"/);
});
