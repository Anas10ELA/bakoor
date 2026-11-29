import test from "node:test";
import assert from "node:assert/strict";
import { allPrayersDone, drawShareCard, shareCardModel, shareDateLine, shareFileName } from "../src/lib/shareCard.js";

const prayers = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].map((name, index) => ({ id: `prayer-${name}`, kind: "prayer", title: `صلاة ${name}`, start: 300 + index * 200, end: 330 + index * 200 }));
const schedule = [
  ...prayers,
  { id: "prayer-Fajr-next", kind: "prayer", title: "فجر الغد", start: 1740, end: 1770 },
  { id: "adhkar-morning", kind: "adhkar", title: "أذكار الصباح", start: 330, end: 345 },
  { id: "wird", kind: "task", icon: "quran", color: "worship", title: "ورد قرآني · 20 دقيقة", start: 350, end: 370 },
  { id: "meeting", kind: "task", title: "اجتماع مع أحمد في المكتب", start: 600, end: 660 },
];
const allDone = new Set([...prayers.map((p) => p.id), "adhkar-morning", "wird", "meeting"]);

test("all five prayers of the day; the next morning's Fajr does not count", () => {
  assert.equal(allPrayersDone(schedule, allDone), true);
  assert.equal(allPrayersDone(schedule, new Set(prayers.slice(0, 4).map((p) => p.id))), false);
  assert.equal(allPrayersDone(prayers.slice(0, 4), allDone), false);
});

test("the card carries the prayers, the date and only what the person chose", () => {
  const plain = shareCardModel({ language: "ar", planDate: "2026-11-23", schedule, completedIds: allDone });
  assert.equal(plain.headline, "أتممت صلواتي الخمس اليوم");
  assert.deepEqual(plain.prayers.map((p) => [p.name, p.done]), [["الفجر", true], ["الظهر", true], ["العصر", true], ["المغرب", true], ["العشاء", true]]);
  assert.deepEqual(plain.awrad, []);
  const withAwrad = shareCardModel({ language: "ar", planDate: "2026-11-23", schedule, completedIds: allDone, includeAwrad: true });
  assert.deepEqual(withAwrad.awrad, ["أذكار الصباح", "ورد قرآني"]);
  // no task, no time, no person
  const text = JSON.stringify(withAwrad);
  assert.equal(/اجتماع|أحمد|\d{1,2}:\d{2}/.test(text), false, text);
});

test("dates in both languages, file name by date", () => {
  assert.match(shareDateLine("2026-11-23", "en"), /November 23, 2026|23 November 2026/);
  assert.match(shareDateLine("2026-11-23", "ar"), /2026/);
  assert.equal(shareFileName("2026-11-23"), "bakoor-2026-11-23.png");
  const en = shareCardModel({ language: "en", planDate: "2026-11-23", schedule, completedIds: allDone });
  assert.equal(en.direction, "ltr");
  assert.equal(en.prayers[0].name, "Fajr");
});

test("drawing uses only text and shapes (no images, no network)", () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (target, key) => (key in target ? target[key] : (key === "createLinearGradient" || key === "createRadialGradient") ? () => ({ addColorStop() {} }) : (...args) => calls.push([key, ...args])),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  drawShareCard(ctx, shareCardModel({ language: "ar", planDate: "2026-11-23", schedule, completedIds: allDone, includeAwrad: true }), "story");
  const names = new Set(calls.map(([name]) => name));
  assert.equal(names.has("drawImage"), false);
  assert.ok(calls.some(([name, text]) => name === "fillText" && text === "أتممت صلواتي الخمس اليوم"));
  assert.equal(ctx.direction, "rtl");
});
