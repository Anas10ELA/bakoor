// Letter X (2026-12-07): the home-screen widget's states.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { widgetPrayers, widgetStateAt, widgetStates } = await import("../src/lib/widgetDay.js");
const { t } = await import("../src/lib/i18n.js");

// Monday 7 December 2026 (local time); the 11th is a Friday.
const timings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "12:00", Asr: "15:00", Maghrib: "17:30", Isha: "19:00" };
const days = ["2026-12-07", "2026-12-08"].map((date) => ({ date, timings }));
const at = (day, hours, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime();

test("the adhans of the days given, with the mosque's minutes and Friday's name", () => {
  const prayers = widgetPrayers({ days, rules: { offsets: { Fajr: 5 } } });
  assert.equal(prayers.length, 10);
  assert.equal(prayers[0].at, at(7, 5, 5));
  assert.equal(prayers[0].name, t("ar", "prayerFajr"));
  assert.ok(prayers.every((prayer, index) => index === 0 || prayer.at > prayers[index - 1].at));
  const friday = widgetPrayers({ days: [{ date: "2026-12-11", timings }], language: "en" });
  assert.equal(friday[1].name, t("en", "prayerJumuahName"));
  // A day without times is skipped, never filled from another day.
  assert.equal(widgetPrayers({ days: [{ date: "2026-12-09" }] }).length, 0);
});

test("before approval: the next prayer, «رتّب يومك», today's dots; empty after midnight", () => {
  const data = widgetStates({ days, planDate: "2026-12-07", completedIds: new Set(["prayer-Fajr"]), now: at(7, 10) });
  const first = data.states[0];
  assert.equal(first.start, at(7, 10));
  assert.deepEqual(first.prayer, { name: t("ar", "prayerDhuhr"), time: widgetPrayers({ days }).find((prayer) => prayer.at === at(7, 12)).time, at: at(7, 12) });
  assert.equal(first.title, t("ar", "widgetPlanTitle"));
  assert.deepEqual(first.dots, [true, false, false, false, false]);
  assert.equal(first.dotsLabel, "صلّيت 1 من 5 اليوم");
  // At the adhan the next prayer moves on.
  assert.equal(widgetStateAt(data, at(7, 12)).prayer.at, at(7, 15));
  const night = widgetStateAt(data, at(8, 1));
  assert.deepEqual(night.dots, [false, false, false, false, false]);
  assert.equal(night.prayer.at, at(8, 5));
  // Up to the last adhan known, then the fallback.
  assert.equal(data.states.at(-1).end, at(8, 19));
  assert.equal(widgetStateAt(data, at(8, 19)), null);
  assert.equal(data.fallback.title, t("ar", "widgetOpenTitle"));
  assert.equal(data.countdown, "بعد %s");
});

test("after approval: free time, the block, then «انتهى مسار اليوم»; never a blank", () => {
  const schedule = [{ id: "review", kind: "task", title: "مراجعة الدرس", start: 10 * 60 + 30, end: 11 * 60 + 30 }];
  const data = widgetStates({ days, planDate: "2026-12-07", schedule, approved: true, now: at(7, 10) });
  assert.equal(widgetStateAt(data, at(7, 10, 10)).title, t("ar", "liveGapTitle"));
  assert.equal(widgetStateAt(data, at(7, 11)).title, "مراجعة الدرس");
  assert.equal(widgetStateAt(data, at(7, 13)).title, t("ar", "widgetDayDoneTitle"));
  // Back to back, and every state has words.
  data.states.forEach((state, index) => {
    assert.ok(state.end > state.start);
    if (index) assert.equal(state.start, data.states[index - 1].end);
    assert.ok(state.title && state.text);
  });
  // Not approved: the path is not shown.
  const draft = widgetStates({ days, planDate: "2026-12-07", schedule, approved: false, now: at(7, 10) });
  assert.equal(widgetStateAt(draft, at(7, 11)).title, t("ar", "widgetPlanTitle"));
  // No prayer times on the phone yet: no states, only the fallback.
  assert.deepEqual(widgetStates({ days: [], planDate: "2026-12-07", now: at(7, 10) }).states, []);
});
