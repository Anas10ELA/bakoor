import test from "node:test";
import assert from "node:assert/strict";
import { parseQuickTask } from "../src/lib/quickAdd.js";

const parse = (text) => {
  const result = parseQuickTask(text);
  return [result.title, result.duration, result.anchor, result.essential];
};

test("Arabic: duration, prayer anchor and title", () => {
  assert.deepEqual(parse("مراجعة درس 30د بعد العصر"), ["مراجعة درس", 30, "after_asr", false]);
  assert.deepEqual(parse("مراجعة درس 30 دقيقة بعد صلاة العصر"), ["مراجعة درس", 30, "after_asr", false]);
  assert.deepEqual(parse("قراءة لمدة ساعة ونص بعد العشاء"), ["قراءة", 90, "after_isha", false]);
  assert.deepEqual(parse("مشي نص ساعة الصبح"), ["مشي", 30, "after_fajr", false]);
  assert.deepEqual(parse("تقرير العمل ساعتين بعد الظهر ضروري"), ["تقرير العمل", 120, "after_dhuhr", true]);
  assert.deepEqual(parse("اتصال بالوالدة ربع ساعة بعد المغرب"), ["اتصال بالوالدة", 15, "after_maghrib", false]);
});

test("Arabic-Indic digits and combined hours and minutes", () => {
  assert.deepEqual(parse("مذاكرة ٤٥ د"), ["مذاكرة", 45, null, false]);
  assert.deepEqual(parse("مشروع 1 س 30 د"), ["مشروع", 90, null, false]);
  assert.deepEqual(parse("مشروع 1.5 ساعة"), ["مشروع", 90, null, false]);
});

test("English", () => {
  assert.deepEqual(parse("review lesson 45m after asr"), ["review lesson", 45, "after_asr", false]);
  assert.deepEqual(parse("Write report 2h after dhuhr !"), ["Write report", 120, "after_dhuhr", true]);
  assert.deepEqual(parse("walk half an hour in the morning"), ["walk", 30, "after_fajr", false]);
  assert.deepEqual(parse("call mom 1h 15m tonight"), ["call mom", 75, "after_isha", false]);
});

test("words inside other words are left alone; nothing typed is lost", () => {
  // "الساعة" as part of a title is not a duration, "مهمة" is not "مهم جدا"
  assert.deepEqual(parse("إصلاح الساعة"), ["إصلاح الساعة", null, null, false]);
  assert.deepEqual(parse("مهمة البحث"), ["مهمة البحث", null, null, false]);
  assert.deepEqual(parse("homework"), ["homework", null, null, false]);
  assert.deepEqual(parse("   "), ["", null, null, false]);
});

test("durations out of range are flagged, not silently changed", () => {
  const long = parseQuickTask("ماراثون 10 ساعات");
  assert.equal(long.duration, 600);
  assert.equal(long.durationValid, false);
  assert.equal(parseQuickTask("شيء 3د").durationValid, false);
  assert.equal(parseQuickTask("شيء").durationValid, true);
});

test("i18n has no key defined twice (a later copy silently replaces the first)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/lib/i18n.js", import.meta.url), "utf8");
  for (const lang of ["ar", "en"]) {
    const start = src.indexOf(`\n  ${lang}: {`);
    const end = src.indexOf("\n  },", start);
    const keys = [...src.slice(start, end).matchAll(/^ {4}([A-Za-z0-9_]+):/gm)].map((m) => m[1]);
    const dup = keys.filter((key, index) => keys.indexOf(key) !== index);
    assert.deepEqual(dup, [], `${lang} duplicates: ${dup.join(", ")}`);
  }
});
