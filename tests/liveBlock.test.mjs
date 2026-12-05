// Letter J (2026-12-05): the current block in the notification shade.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { liveSegmentAt, liveSegments, readLiveSetting, writeLiveSetting } = await import("../src/lib/liveBlock.js");

const date = "2026-12-05";
const at = (hours, minutes = 0) => new Date(2026, 11, 5, hours, minutes).getTime();
const schedule = [
  { id: "report", kind: "task", title: "كتابة التقرير", start: 13 * 60, end: 14 * 60 },
  { id: "prayer-Asr", kind: "prayer", title: "صلاة العصر", start: 15 * 60 + 20, end: 15 * 60 + 40 },
  { id: "call", kind: "task", title: "مكالمة", start: 15 * 60 + 30, end: 16 * 60 },
  { id: "old", kind: "task", title: "انتهت", start: 9 * 60, end: 10 * 60 },
];

test("the rest of the day, back to back, with free time named and never blank", () => {
  const segments = liveSegments({ schedule, planDate: date, now: at(13, 15) });
  assert.deepEqual(segments.map((item) => item.id), ["report", "gap-prayer-Asr", "prayer-Asr", "call"]);
  const [report, gap, asr, call] = segments;
  assert.equal(report.start, at(13, 15), "starts now, not in the past");
  assert.equal(report.end, at(14));
  assert.equal(report.text, "حتى 2:00 م · التالي: صلاة العصر");
  assert.equal(gap.title, "فسحة في يومك");
  assert.equal(gap.text, "التالي: صلاة العصر · 3:20 م");
  assert.deepEqual([gap.start, gap.end], [at(14), at(15, 20)]);
  assert.equal(asr.kind, "prayer");
  assert.equal(call.start, at(15, 40), "an overlapping block starts after the prayer");
  assert.equal(call.text, "حتى 4:00 م");
  assert.ok(segments.every((item, index) => index === 0 || segments[index - 1].end <= item.start), "no overlaps");
});

test("free time before the first block counts down to it; done blocks become free time", () => {
  const segments = liveSegments({ schedule, completedIds: new Set(["report"]), planDate: date, now: at(12) });
  assert.equal(segments[0].kind, "gap");
  assert.deepEqual([segments[0].start, segments[0].end], [at(12), at(15, 20)]);
  assert.equal(liveSegmentAt(segments, at(13, 30)).id, "gap-prayer-Asr");
  assert.equal(liveSegmentAt(segments, at(15, 25)).id, "prayer-Asr");
  assert.equal(liveSegmentAt(segments, at(17)), null, "after the last block nothing is shown");
  assert.deepEqual(liveSegments({ schedule, planDate: date, now: at(17) }), []);
});

test("a gap under a minute is not its own segment", () => {
  const tight = [
    { id: "a", title: "أ", start: 600, end: 630 },
    { id: "b", title: "ب", start: 630, end: 660 },
  ];
  assert.deepEqual(liveSegments({ schedule: tight, planDate: date, now: at(10) }).map((item) => item.id), ["a", "b"]);
});

test("the countdown is on unless turned off", () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.equal(readLiveSetting(storage), true);
  writeLiveSetting(storage, false);
  assert.equal(readLiveSetting(storage), false);
  writeLiveSetting(storage, true);
  assert.equal(readLiveSetting(storage), true);
});
