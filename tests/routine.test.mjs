import test from "node:test";
import assert from "node:assert/strict";
import { formatClock, routineChain, routineOffer, routineStation, routineStepKind, stepSecondsLeft } from "../src/lib/routine.js";

const block = (id, start, end, extra = {}) => ({ id, start, end, title: id, ...extra });
const day = [
  block("prayer-Fajr", 294, 324, { kind: "prayer" }),
  block("adhkar-morning", 324, 339, { kind: "adhkar" }),
  block("wird", 342, 362, { kind: "task", sourceHabitId: "h1" }),
  block("breakfast", 420, 465, { kind: "fixed" }),
  block("prayer-Dhuhr", 701, 741, { kind: "prayer" }),
  block("study", 745, 790, { kind: "task", sourceId: "t1" }),
  block("prayer-Asr", 877, 917, { kind: "prayer" }),
];

test("the morning routine: Fajr, adhkar and the wird; a long break ends it", () => {
  assert.deepEqual(routineChain(day, new Set(), 280).map((b) => b.id), ["prayer-Fajr", "adhkar-morning", "wird"]);
  assert.equal(routineStation(day, day[0]), "Fajr");
});

test("done steps and past blocks are left out; the chain starts at what is open now", () => {
  assert.deepEqual(routineChain(day, new Set(["prayer-Fajr"]), 300).map((b) => b.id), ["adhkar-morning", "wird"]);
  assert.deepEqual(routineChain(day, new Set(), 700).map((b) => b.id), ["prayer-Dhuhr", "study"]);
  assert.equal(routineStation(day, day[5]), "Dhuhr");
});

test("offered only for two steps or more that start within 30 minutes", () => {
  const offer = routineOffer(day, new Set(), 280);
  assert.equal(offer.steps.length, 3);
  assert.equal(offer.minutes, 65);
  assert.equal(offer.station, "Fajr");
  assert.equal(routineOffer(day, new Set(), 200), null, "Fajr is 94 minutes away");
  assert.equal(routineOffer(day, new Set(), 420), null, "breakfast alone is not a routine");
  assert.equal(routineOffer([], new Set(), 0), null);
});

test("how each step is finished", () => {
  assert.equal(routineStepKind(day[2]), "habit");
  assert.equal(routineStepKind(day[5]), "task");
  assert.equal(routineStepKind(day[0]), "simple");
  assert.equal(routineStepKind(day[3]), "simple");
});

test("the step timer counts wall time minus pauses, and goes negative after", () => {
  const wird = day[2]; // 20 minutes
  assert.equal(stepSecondsLeft(wird, 0, 0), 1200);
  assert.equal(stepSecondsLeft(wird, 0, 300000), 900);
  assert.equal(stepSecondsLeft(wird, 0, 300000, 120000), 1020);
  assert.equal(stepSecondsLeft(wird, 0, 1260000), -60);
  assert.equal(formatClock(1020), "17:00");
  assert.equal(formatClock(-65), "01:05");
});

test("a routine stays short: a long task is not pulled in", () => {
  const morning = [
    block("gym", 580, 700, { kind: "task", sourceId: "g" }),
    block("prayer-Dhuhr", 701, 741, { kind: "prayer" }),
    block("wird", 745, 765, { kind: "task", sourceHabitId: "h" }),
  ];
  assert.equal(routineOffer(morning, new Set(), 570), null, "a two-hour task alone is not a routine");
  assert.deepEqual(routineChain(morning, new Set(["gym"]), 690).map((b) => b.id), ["prayer-Dhuhr", "wird"]);
  const long = [block("a", 600, 640), block("b", 640, 680), block("c", 680, 720)];
  assert.deepEqual(routineChain(long, new Set(), 590).map((b) => b.id), ["a", "b"], "stops before passing 90 minutes");
});
