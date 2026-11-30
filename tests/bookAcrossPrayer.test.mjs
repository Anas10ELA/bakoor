import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { bookingAroundPrayers, buildDayPath } = await import("../src/lib/dayPath.js");
import { clock12 } from "../src/lib/timeWheel.js";

// «حجز وقت بنفسي» (2026-11-30, the owner's screenshot): «العمل على بكور»
// 6:00–8:45 م with Maghrib 5:37 م was refused. Now it is kept as typed and the
// day cuts it around the prayers; it is refused only when nothing is left.
const timings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "11:40", Asr: "14:40", Maghrib: "17:37", Isha: "18:55" };
const date = "2026-11-30";
const minutes = (clock) => { const [h, m] = clock.split(":").map(Number); return h * 60 + m; };

test("the owner's case: 18:00–20:45 crosses Maghrib and Isha; the pieces are what the day shows", () => {
  const { prayers, pieces } = bookingAroundPrayers(minutes("18:00"), minutes("20:45"), timings, "ar");
  assert.deepEqual(prayers.map((prayer) => [prayer.id, prayer.start, prayer.end]), [["prayer-Maghrib", 1057, 1092], ["prayer-Isha", 1135, 1175]]);
  assert.deepEqual(pieces, [{ start: 1092, end: 1135 }, { start: 1175, end: 1245 }]);
  const day = buildDayPath({ blocks: [{ id: "work", title: "العمل على بكور", block_type: "fixed", generated_by: "user", scheduled_date: date, start_time: "18:00", end_time: "20:45" }], timings, date, language: "ar" });
  assert.deepEqual(day.fixed.map((block) => [block.start, block.end]), pieces.map((piece) => [piece.start, piece.end]), "the note and the timeline agree");
  const maghrib = day.sacred.find((block) => block.id === "prayer-Maghrib");
  assert.deepEqual([maghrib.start, maghrib.end], [1057, 1092], "the prayer keeps its time");
});

test("clear of prayers: nothing to say; inside a prayer: nothing left, so refused", () => {
  assert.deepEqual(bookingAroundPrayers(minutes("08:00"), minutes("09:00"), timings), { prayers: [], pieces: [{ start: 480, end: 540 }] });
  const inside = bookingAroundPrayers(minutes("17:40"), minutes("18:05"), timings);
  assert.equal(inside.prayers[0].id, "prayer-Maghrib");
  assert.deepEqual(inside.pieces, []);
  assert.deepEqual(bookingAroundPrayers(600, 700, {}), { prayers: [], pieces: [{ start: 600, end: 700 }] }, "no prayer times: nothing to check");
});

test("times read like the fields: 12-hour with ص/م", () => {
  assert.equal(clock12(1057), "5:37 م");
  assert.equal(clock12(0), "12:00 ص");
  assert.equal(clock12(720, "AM", "PM"), "12:00 PM");
  assert.equal(clock12(1500), "1:00 ص", "past midnight wraps");
});

test("the form keeps a block across a prayer and explains it; refuses only an empty one", () => {
  const form = readFileSync(new URL("../src/components/Dashboard.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(form, /findPrayerConflict/);
  assert.match(form, /if \(!around\.pieces\.length\) \{ const prayer = around\.prayers\[0\]; throw new Error\(t\(language, "blockOverlapsPrayer"/);
  assert.match(form, /booking\?\.prayers\.length > 0 && booking\.pieces\.length > 0 && \(\s*<p className="composer-prayer-note"/);
});
