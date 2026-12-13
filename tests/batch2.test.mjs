import test from "node:test";
import assert from "node:assert/strict";
import { blueprintUrl, isReservedAuthor, readBlueprintHash } from "../src/lib/blueprint.js";
import { STARTER_AUTHOR, STARTER_TEMPLATES } from "../src/lib/starterTemplates.js";
import { ZAID_ENABLED, ZAID_PREVIEW_KEY, zaidEnabled } from "../src/lib/zaid.js";
import { prayerNotDue } from "../src/lib/prayerDue.js";
import { FALLBACK_METHOD, knownMethodForCountry, methodForCountry } from "../src/lib/regionDefaults.js";

// AUDIT.md batch 2 (2026-11-29).
const read = (blueprint) => readBlueprintHash(new URL(blueprintUrl("https://bakoor.example", blueprint)).hash);

test("A-03: «صمّمه بكور» only on Bakoor's own templates, unchanged", () => {
  const official = STARTER_TEMPLATES.find((template) => template.id === "friday");
  assert.equal(read({ name: official.name, author: STARTER_AUTHOR, day: official.day, items: official.items }).author, "بكور", "the published Friday template keeps it");
  const edited = official.items.map((item, index) => (index === 0 ? { ...item, minutes: item.minutes + 5 } : item));
  assert.equal(read({ name: official.name, author: STARTER_AUTHOR, day: official.day, items: edited }).author, "", "an edited copy loses it");
  const spoof = { name: "ورد مزيّف", items: [{ title: "زر الرابط: example.invalid", minutes: 10, anchor: "after_fajr", category: "worship", minimum: 5 }] };
  for (const author of ["بكور", "فريق بكور", "ب كـور", "Bakoor", "BAKOOR team", "bakoor.app"]) {
    assert.equal(read({ ...spoof, author }).author, "", `«${author}» is reserved`);
  }
  assert.equal(read({ ...spoof, author: "أنس" }).author, "أنس", "a person's own name stays");
  assert.equal(isReservedAuthor("بكري"), false);
});

test("A-04: the Zaid preview key works on a development machine only", () => {
  const storage = { getItem: (key) => (key === ZAID_PREVIEW_KEY ? "1" : null) };
  assert.equal(ZAID_ENABLED, false);
  assert.equal(zaidEnabled(storage, "localhost"), true);
  assert.equal(zaidEnabled(storage, "127.0.0.1"), true);
  assert.equal(zaidEnabled(storage, "6b16e555003b8d554288.appwrite.network"), false, "the published site ignores it");
  assert.equal(zaidEnabled(storage, ""), false);
  assert.equal(zaidEnabled({ getItem: () => null }, "localhost"), false);
});

test("A-22: a prayer is not marked prayed before its time", () => {
  const fajr = { kind: "prayer", start: 5 * 60 + 1 };
  const today = "2026-11-30";
  assert.equal(prayerNotDue(fajr, { planDate: today, today, nowMinute: 60 }), true, "01:00, Fajr at 05:01");
  assert.equal(prayerNotDue(fajr, { planDate: today, today, nowMinute: 5 * 60 + 1 }), false, "at its time");
  assert.equal(prayerNotDue(fajr, { planDate: today, today, nowMinute: 9 * 60 }), false, "later the same day");
  assert.equal(prayerNotDue(fajr, { planDate: "2026-11-29", today, nowMinute: 60 }), false, "a past day");
  assert.equal(prayerNotDue(fajr, { planDate: "2026-12-01", today, nowMinute: 23 * 60 }), true, "a day not yet come");
  assert.equal(prayerNotDue({ kind: "task", start: 9999 }, { planDate: today, today, nowMinute: 0 }), false, "only prayers");
  assert.equal(prayerNotDue({ kind: "prayer", start: 1500 }, { planDate: today, today, nowMinute: 1400 }), true, "next morning's Fajr on an overnight day");
});

test("A-19: Arabic country names find their usual method", () => {
  assert.equal(knownMethodForCountry("السعودية"), 4, "Umm al-Qura");
  assert.equal(knownMethodForCountry("  المملكة العربية السعودية "), 4);
  assert.equal(knownMethodForCountry("Saudi Arabia"), 4);
  assert.equal(knownMethodForCountry("مصر"), 5);
  assert.equal(knownMethodForCountry("الإمارات"), 16);
  assert.equal(knownMethodForCountry("Narnia"), null, "unknown: no suggestion");
  assert.equal(methodForCountry("Narnia"), FALLBACK_METHOD, "first-time setup keeps its fallback");
  assert.equal(methodForCountry("السعودية"), 4, "first-time setup now understands Arabic too");
});
