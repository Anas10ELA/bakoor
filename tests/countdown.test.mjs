import test from "node:test";
import assert from "node:assert/strict";
import { blockCountdown, countdownState, formatCountdown, sessionElapsedSeconds, toggleSession } from "../src/lib/countdown.js";
import { taskTone } from "../src/lib/taskIcons.js";

const block = { start: 360, end: 405 };
const at = (hour, minute, second = 0, ms = 0) => new Date(2026, 10, 10, hour, minute, second, ms);

test("reserved time is full before start and drains only once its slot begins", () => {
  assert.equal(blockCountdown(block, at(5, 59)).phase, "upcoming");
  assert.equal(blockCountdown(block, at(5, 59)).fraction, 1);
  assert.equal(blockCountdown(block, at(6, 0)).phase, "active");
  assert.equal(blockCountdown(block, at(6, 22, 30)).fraction, .5);
  assert.equal(blockCountdown(block, at(6, 45)).fraction, 0);
});
test("past blocks are empty, not marked complete by the clock", () => {
  const result = blockCountdown(block, at(8, 0));
  assert.equal(result.phase, "elapsed");
  assert.equal(result.completed, false);
  assert.equal(result.remainingSeconds, 0);
});
test("midnight does not refill yesterday's blocks or drain tomorrow's", () => {
  assert.equal(blockCountdown(block, at(0, 1), false, "2026-11-09").phase, "elapsed");
  assert.equal(blockCountdown(block, at(0, 1), false, "2026-11-09").fraction, 0);
  assert.equal(blockCountdown(block, at(20, 0), false, "2026-11-11").phase, "upcoming");
  assert.equal(blockCountdown(block, at(20, 0), false, "2026-11-11").fraction, 1);
});
test("completion and undo produce correct visuals without changing source data", () => {
  const before = JSON.stringify(block);
  assert.equal(blockCountdown(block, at(6, 10), true).phase, "completed");
  assert.equal(blockCountdown(block, at(6, 10), true).fraction, 0);
  assert.equal(blockCountdown(block, at(6, 10), false).remainingSeconds, 2100);
  assert.equal(JSON.stringify(block), before);
});
test("invalid and overrun values cannot render negative or oversized fill", () => {
  assert.equal(countdownState(0, 120).fraction, 0);
  assert.equal(countdownState(120, 500).fraction, 1);
  assert.equal(countdownState(120, -100).fraction, 0);
  assert.equal(countdownState(NaN, Infinity).fraction, 0);
});
test("second and hour formatting remains stable at boundaries", () => {
  assert.equal(formatCountdown(0), "00:00");
  assert.equal(formatCountdown(59), "00:59");
  assert.equal(formatCountdown(60), "01:00");
  assert.equal(formatCountdown(3600), "01:00:00");
  assert.equal(formatCountdown(60.1), "01:01");
  assert.equal(blockCountdown(block, at(6, 35)).remainingSeconds, 600);
});
test("elapsed focus time uses timestamps even when interval callbacks were skipped", () => {
  assert.equal(sessionElapsedSeconds({ elapsedMs: 0, startedAt: 1000 }, 601000), 600);
});
test("pause and resume exclude paused time and retain fractional seconds", () => {
  const paused = toggleSession({ elapsedMs: 0, startedAt: 1000 }, 2550);
  assert.equal(sessionElapsedSeconds(paused, 100000), 1);
  const resumed = toggleSession(paused, 100000);
  assert.equal(sessionElapsedSeconds(resumed, 100450), 2);
  assert.equal(toggleSession(resumed, 100450).elapsedMs, 2000);
});
test("backward clock corrections never make elapsed time negative", () => {
  assert.equal(sessionElapsedSeconds({ elapsedMs: 2000, startedAt: 5000 }, 4000), 2);
});
test("visual tones follow task meaning, not effort level or language", () => {
  assert.equal(taskTone("study"), "learning");
  assert.equal(taskTone("fitness"), "movement");
  assert.equal(taskTone("meal"), "daily");
  assert.equal(taskTone("quran"), "devotion");
  assert.equal(taskTone("task", "prayer"), "prayer");
  assert.equal(taskTone("unknown"), "rest");
});
