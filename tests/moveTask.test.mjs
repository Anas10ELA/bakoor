import test from "node:test";
import assert from "node:assert/strict";
import { landingStart, planMove, stepMove } from "../src/lib/moveTask.js";

const m = (clock) => { const [h, min] = clock.split(":").map(Number); return h * 60 + min; };
const block = (id, from, to, extra = {}) => ({ id, title: id, start: m(from), end: m(to), duration: m(to) - m(from), ...extra });
const prayer = (id, from, to) => block(id, from, to, { locked: true, kind: "prayer" });
// The afternoon from the screen recording.
const day = () => [
  prayer("asr", "15:16", "15:56"),
  prayer("adhkar", "15:56", "16:11"),
  block("wird", "16:45", "17:05"),
  block("german", "17:05", "17:25"),
  prayer("maghrib", "17:37", "18:12"),
  block("kahf", "18:15", "18:45"),
  prayer("isha", "19:07", "19:47"),
  block("study", "19:50", "20:50"),
  block("neck", "20:55", "21:00"),
];
const bounds = { earliest: m("04:00"), dayEnd: m("23:00") };
const at = (plan, id) => { const b = plan.schedule.find((item) => item.id === id); return [b.start, b.end]; };
const noOverlap = (schedule) => {
  const sorted = [...schedule].sort((a, b) => a.start - b.start);
  sorted.slice(1).forEach((b, i) => assert.ok(b.start >= sorted[i].end, `${sorted[i].id} overlaps ${b.id}`));
};

test("dropping on the first half of a task takes its place and pushes it later", () => {
  const plan = planMove(day(), "german", m("16:47"), bounds);
  assert.equal(plan.fits, true);
  assert.deepEqual(at(plan, "german"), [m("16:45"), m("17:05")]);
  assert.deepEqual(at(plan, "wird"), [m("17:05"), m("17:25")]);
  assert.deepEqual(plan.shifted.map((s) => s.id), ["wird"]);
  noOverlap(plan.schedule);
});

test("dropping on the second half of a task lands right after it", () => {
  const plan = planMove(day(), "kahf", m("17:00"), bounds);
  assert.deepEqual(at(plan, "kahf"), [m("17:05"), m("17:35")]);
  assert.deepEqual(at(plan, "german"), [m("18:12"), m("18:32")], "pushed past Maghrib, into Kahf's freed slot");
  noOverlap(plan.schedule);
  assert.equal(plan.fits, true);
});

test("a pushed task never crosses a prayer: it goes right after the prayer and the push carries on", () => {
  // Kahf (30 min) taken into the wird slot: wird → 17:15, german → 17:35 would cross Maghrib → 18:12.
  const plan = planMove(day(), "kahf", m("16:45"), bounds);
  assert.deepEqual(at(plan, "kahf"), [m("16:45"), m("17:15")]);
  assert.deepEqual(at(plan, "wird"), [m("17:15"), m("17:35")]);
  assert.deepEqual(at(plan, "german"), [m("18:12"), m("18:32")]);
  ["asr", "adhkar", "maghrib", "isha"].forEach((id) => assert.deepEqual(at(plan, id), at({ schedule: day() }, id), `${id} stays`));
  noOverlap(plan.schedule);
});

test("landing on a prayer: before it when there is room and the drop was early, else after it", () => {
  const plan = planMove(day(), "kahf", m("17:40"), bounds);
  assert.deepEqual(at(plan, "kahf"), [m("18:12"), m("18:42")], "not enough room before Maghrib (17:25–17:37)");
  const neck = planMove(day(), "neck", m("17:38"), bounds);
  assert.deepEqual(at(neck, "neck"), [m("17:32"), m("17:37")], "5 min fit before Maghrib");
  const late = planMove(day(), "neck", m("17:58"), bounds);
  assert.deepEqual(at(late, "neck"), [m("18:12"), m("18:17")]);
  const pushed = planMove(day(), "neck", m("18:00"), bounds);
  assert.deepEqual(at(pushed, "kahf"), [m("18:17"), m("18:47")], "Kahf makes room after the prayer");
  noOverlap(pushed.schedule);
});

test("a free spot keeps the exact 5-minute time and moves nothing else", () => {
  const plan = planMove(day(), "neck", m("21:32"), bounds);
  assert.deepEqual(at(plan, "neck"), [m("21:30"), m("21:35")]);
  assert.deepEqual(plan.shifted, []);
});

test("it fails only when the day has no room left", () => {
  const tight = { earliest: m("04:00"), dayEnd: m("21:00") };
  const plan = planMove(day(), "kahf", m("19:52"), tight);
  assert.equal(plan.fits, false);
  assert.equal(planMove(day(), "asr", m("12:00"), bounds).fits, false, "prayers do not move");
});

test("never before the plan's earliest minute (the past today)", () => {
  assert.equal(landingStart(day()[3], m("10:00"), day().filter((b) => b.id !== "german"), { earliest: m("16:30"), dayEnd: m("23:00") }), m("16:30"));
});

test("arrow keys: later pushes the next task, earlier trades places with the previous one", () => {
  const down = stepMove(day(), "wird", 5, bounds);
  assert.deepEqual(at(down, "wird"), [m("16:50"), m("17:10")]);
  assert.deepEqual(at(down, "german"), [m("17:10"), m("17:30")]);
  const up = stepMove(day(), "german", -5, bounds);
  assert.deepEqual(at(up, "german"), [m("16:45"), m("17:05")]);
  assert.deepEqual(at(up, "wird"), [m("17:05"), m("17:25")]);
  assert.equal(stepMove(day(), "asr", 5, bounds), null);
});
