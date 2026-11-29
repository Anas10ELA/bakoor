import assert from "node:assert/strict";
import test from "node:test";
import { createTimelineScale } from "../src/lib/timelineScale.js";

test("short adjacent blocks have readable space and retain exact boundaries", () => {
  const scale = createTimelineScale([{ start: 360, end: 365 }, { start: 365, end: 375 }], 360, 600);
  assert.ok(scale.yForMinute(365) - scale.yForMinute(360) >= 84);
  assert.ok(scale.yForMinute(375) - scale.yForMinute(365) >= 84);
  assert.equal(scale.yForMinute(365), 84);
  assert.equal(scale.minuteAtY(84), 365);
});

test("forward and inverse mapping agree across expanded blocks and gaps", () => {
  const scale = createTimelineScale([{ start: 360, end: 365 }, { start: 480, end: 540 }], 300, 900);
  let previous = -1;
  for (let minute = 300; minute <= 900; minute += 0.5) {
    const y = scale.yForMinute(minute);
    assert.ok(y > previous);
    assert.ok(Math.abs(scale.minuteAtY(y) - minute) < 1e-8);
    previous = y;
  }
});

test("empty hours remain proportional and out-of-bounds reservations stay visible", () => {
  const scale = createTimelineScale([{ start: 240, end: 285 }, { start: 1380, end: 1420 }], 300, 1320);
  assert.equal(scale.start, 240);
  assert.equal(scale.end, 1420);
  assert.ok(Math.abs(scale.yForMinute(600) - scale.yForMinute(540) - 60 * 1.22) < 1e-8);
  assert.equal(scale.minuteAtY(-100), 240);
  assert.equal(scale.minuteAtY(scale.height + 100), 1420);
});

test("long titles get enough height without shrinking overlapping reservations", () => {
  const blocks = [{ start: 300, end: 310, title: "A long task title ".repeat(8) }, { start: 305, end: 350 }];
  const scale = createTimelineScale(blocks, 240, 600);
  assert.ok(scale.yForMinute(310) - scale.yForMinute(300) >= Math.ceil(blocks[0].title.length / 12) * 22 + 40);
  assert.ok(scale.yForMinute(350) - scale.yForMinute(305) >= 84);
});

test("empty timeline and invalid reservations do not break mapping", () => {
  const scale = createTimelineScale([{ start: NaN, end: 300 }, { start: 400, end: 390 }], 300, 600);
  assert.equal(scale.height, 300 * 1.22);
  assert.equal(scale.minuteAtY(scale.height / 2), 450);
  const empty = createTimelineScale([], 300, 300);
  assert.equal(empty.height, 0);
  assert.equal(empty.minuteAtY(0), 300);
});
