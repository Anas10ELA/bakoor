import test from "node:test";
import assert from "node:assert/strict";
import { dayCapacity, dayGapModel, gapPillHeight, mergeIntervals, prayerMinutesFromSchedule, prayerStations, stationGaps } from "../src/lib/dayGaps.js";

// Cairo, late November: Fajr 04:51, Dhuhr 11:43, Asr 14:36, Maghrib 16:57, Isha 18:19.
const prayers = { Fajr: 291, Dhuhr: 703, Asr: 876, Maghrib: 1017, Isha: 1099 };
const prayerBlocks = Object.entries(prayers).map(([name, start]) => ({ id: `prayer-${name}`, kind: "prayer", start, end: start + 15 }));

test("five stations from prayer to prayer, the last to the end of the day", () => {
  const stations = prayerStations(prayers, 1380);
  assert.deepEqual(stations.map((s) => [s.from, s.to, s.start, s.end]), [
    ["Fajr", "Dhuhr", 291, 703], ["Dhuhr", "Asr", 703, 876], ["Asr", "Maghrib", 876, 1017], ["Maghrib", "Isha", 1017, 1099], ["Isha", "end", 1099, 1380],
  ]);
  // A missing time is left out, never guessed.
  assert.equal(prayerStations({ ...prayers, Isha: null }, 1380).length, 3);
  assert.deepEqual(prayerMinutesFromSchedule([...prayerBlocks, { id: "prayer-Fajr-next", start: 1730, end: 1745 }]), prayers);
});

test("overlapping and touching blocks merge; order does not matter", () => {
  assert.deepEqual(mergeIntervals([{ start: 600, end: 660 }, { start: 300, end: 330 }, { start: 640, end: 700 }, { start: 700, end: 720 }, { start: 310, end: 320 }, { start: 5, end: 5 }]), [[300, 330], [600, 720]]);
});

test("a task crossing a prayer is cut into both stations; slivers under 15 minutes are not gaps", () => {
  const schedule = [...prayerBlocks, { id: "study", start: 660, end: 760 }, { id: "walk", start: 306, end: 400 }, { id: "read", start: 410, end: 690 }];
  const [fajr, dhuhr] = stationGaps(schedule, prayerStations(prayers, 1380));
  // Fajr→Dhuhr: 291–306 prayer+walk, 400–410 is a 10-minute sliver, read to 690, study 660–703.
  assert.deepEqual(fajr.gaps, []);
  assert.equal(fajr.busyMinutes, 412 - 10);
  // Dhuhr→Asr: study continues 703–760 (prayer 703–718 overlaps), then free to Asr.
  assert.deepEqual(dhuhr.gaps.map((g) => [g.start, g.end, g.minutes]), [[760, 876, 116]]);
});

test("capacity: busy and free add up to 100%", () => {
  const empty = dayGapModel(prayerBlocks, { dayEnd: 1380 });
  assert.equal(empty.capacity.busyPercent + empty.capacity.freePercent, 100);
  assert.equal(empty.capacity.busyMinutes, 75);
  assert.equal(empty.stations.every((s) => s.gaps.length === 1), true);
  assert.deepEqual(dayCapacity([]), { totalMinutes: 0, busyMinutes: 0, freeMinutes: 0, gapMinutes: 0, busyPercent: 0, freePercent: 0 });
});

test("pill height: log growth between a thumb target and a cap", () => {
  assert.equal(gapPillHeight(15), 36);
  assert.equal(gapPillHeight(5), 36);
  assert.equal(Math.round(gapPillHeight(120) * 10) / 10, 81.7);
  assert.equal(gapPillHeight(240), 88);
  assert.equal(gapPillHeight(600), 88);
  // A fully empty day (one pill per station) fits in one screen.
  const empty = dayGapModel(prayerBlocks, { dayEnd: 1380 });
  const pills = empty.stations.flatMap((s) => s.gaps).reduce((sum, gap) => sum + gapPillHeight(gap.minutes), 0);
  assert.ok(pills <= 460, `pills ${pills}`);
});

test("a day ending after midnight keeps one axis", () => {
  const [isha] = stationGaps([{ id: "prayer-Isha", start: 1099, end: 1114 }, { id: "late", start: 1430, end: 1470 }], prayerStations({ Isha: 1099 }, 1530));
  assert.deepEqual(isha.gaps.map((g) => [g.start, g.end]), [[1114, 1430], [1470, 1530]]);
});

test("scales as N log N: 20,000 blocks in well under a frame budget per 1,000", () => {
  const blocks = Array.from({ length: 20000 }, (_, i) => ({ start: (i * 37) % 1300 + 80, end: (i * 37) % 1300 + 85 }));
  const started = performance.now();
  stationGaps(blocks, prayerStations(prayers, 1380));
  assert.ok(performance.now() - started < 200);
});

test("free time reads naturally, and only the part still ahead is offered", async () => {
  const { freeDurationText, usableGap, gapDurations } = await import("../src/lib/dayGaps.js");
  assert.equal(freeDurationText(120, "ar"), "ساعتان");
  assert.equal(freeDurationText(60, "ar"), "ساعة");
  assert.equal(freeDurationText(195, "ar"), "3 ساعات و15 د");
  assert.equal(freeDurationText(45, "ar"), "45 د");
  assert.equal(freeDurationText(135, "en"), "2 hr 15 min");
  const gap = { start: 600, end: 720, minutes: 120 };
  assert.deepEqual(usableGap(gap, 642), { start: 645, end: 720, minutes: 75 });
  assert.equal(usableGap(gap, 710), null);
  assert.equal(usableGap(gap).start, 600);
  assert.deepEqual(gapDurations(120), [30, 45, 60, 90, 120]);
  assert.deepEqual(gapDurations(20), [15, 20]);
});

test("prayers as 48 rows, and an empty day fits its budget with every pill still a 48 touch slot", async () => {
  const { createElasticScale, createTimelineScale, isCompactBlock, COMPACT_ROW_HEIGHT, EMPTY_DAY_MAX_HEIGHT } = await import("../src/lib/timelineScale.js");
  const { gapSlotHeight } = await import("../src/lib/dayGaps.js");
  const compact = (block) => (isCompactBlock(block) ? COMPACT_ROW_HEIGHT : null);
  const day = [...prayerBlocks.map((b) => ({ ...b, end: b.start + 40 })), { id: "adhkar-morning", kind: "adhkar", start: 331, end: 346 }].sort((a, b) => a.start - b.start);
  const row = createTimelineScale(day, 291, 1380, 2.1, { compact });
  assert.equal(Math.round(row.yForMinute(day[0].end) - row.yForMinute(day[0].start)), COMPACT_ROW_HEIGHT);
  const model = dayGapModel(day, { dayEnd: 1380 });
  const gaps = model.stations.flatMap((s) => s.gaps).map((g) => ({ ...g, height: gapSlotHeight(g.minutes) }));
  const scale = createElasticScale(day, 291, 1380, 2.1, { gaps, compact });
  assert.ok(scale.height <= EMPTY_DAY_MAX_HEIGHT + 0.5, `height ${scale.height}`);
  const heights = gaps.map((g) => scale.yForMinute(g.end) - scale.yForMinute(g.start));
  assert.ok(heights.every((h) => h >= 47.9), heights.join(","));
  // Longer free time is never drawn shorter than less free time.
  const order = gaps.map((g, i) => [g.minutes, heights[i]]).sort((a, b) => a[0] - b[0]);
  assert.ok(order.every(([, h], i) => i === 0 || h >= order[i - 1][1] - 0.01));
  // A day with a task keeps the formula heights.
  const busy = [...day, { id: "t", kind: "task", title: "x", start: 800, end: 830 }];
  const busyGaps = dayGapModel(busy, { dayEnd: 1380 }).stations.flatMap((s) => s.gaps).map((g) => ({ ...g, height: gapSlotHeight(g.minutes) }));
  const busyScale = createElasticScale(busy, 291, 1380, 2.1, { gaps: busyGaps, compact });
  const first = busyGaps[0];
  assert.equal(Math.round(busyScale.yForMinute(first.end) - busyScale.yForMinute(first.start)), Math.round(first.height));
});

test("live cards are capsules: log height, capped, content can still grow them", async () => {
  const { capsuleHeight, createTimelineScale, ROW_GUTTER } = await import("../src/lib/timelineScale.js");
  assert.equal(capsuleHeight(15), 80);
  assert.equal(capsuleHeight(30), 80);
  assert.equal(capsuleHeight(60), 96);
  assert.equal(capsuleHeight(120), 112);
  assert.equal(capsuleHeight(600), 128);
  for (const minutes of [15, 45, 60, 90, 120, 200, 600]) assert.equal(capsuleHeight(minutes) % 8, 0, "on the 8pt grid");
  const block = { id: "gym", kind: "task", start: 600, end: 720 };
  const scale = createTimelineScale([block], 600, 720, 2.1, { capsule: (b) => capsuleHeight(b.end - b.start) });
  assert.equal(Math.round(scale.height), 112);
  const grown = createTimelineScale([block], 600, 720, 2.1, { capsule: (b) => capsuleHeight(b.end - b.start), measured: { gym: 170 } });
  // measured 170 + the 8 gutter, rounded up to the 8pt grid
  assert.equal(Math.round(grown.height), Math.ceil((170 + ROW_GUTTER) / 8) * 8);
});

test("capsule scale handles short uncovered stretches (never NaN; slivers take no room)", async () => {
  const { capsuleHeight, createTimelineScale } = await import("../src/lib/timelineScale.js");
  const blocks = [{ id: "a", kind: "task", start: 600, end: 630 }, { id: "b", kind: "task", start: 640, end: 670 }];
  const scale = createTimelineScale(blocks, 600, 670, 2.1, { capsule: (b) => capsuleHeight(b.end - b.start) });
  assert.ok(Number.isFinite(scale.height));
  assert.equal(Math.round(scale.yForMinute(640) - scale.yForMinute(630)), 0);
});

test("free-time slots sit on the 8pt grid: 48 at least (a full touch area), 96 at most", async () => {
  const { gapSlotHeight } = await import("../src/lib/dayGaps.js");
  assert.equal(gapSlotHeight(15), 48);
  assert.equal(gapSlotHeight(120), 88);
  assert.equal(gapSlotHeight(240), 96);
  assert.equal(gapSlotHeight(900), 96);
  for (const minutes of [15, 20, 45, 60, 100, 180, 400]) assert.equal(gapSlotHeight(minutes) % 8, 0);
});

test("live day: unusable slivers between items take no room, so the 8 gutter holds", async () => {
  const { capsuleHeight, createTimelineScale } = await import("../src/lib/timelineScale.js");
  const blocks = [{ id: "a", kind: "task", start: 600, end: 630 }, { id: "b", kind: "task", start: 635, end: 665 }];
  const live = createTimelineScale(blocks, 600, 665, 2.1, { capsule: (b) => capsuleHeight(b.end - b.start) });
  assert.equal(Math.round(live.yForMinute(635) - live.yForMinute(630)), 0);
  assert.equal(Math.round(live.height), 160);
  const planner = createTimelineScale(blocks, 600, 665, 2.1);
  assert.ok(planner.yForMinute(635) - planner.yForMinute(630) > 0, "the proposal keeps real minutes for dragging");
});
