// Letter L (2026-12-05): the Fajr alarm's times and setting.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { fixtureTimings } = await import("./prayerFixture.mjs");
const { fajrAlarmLabels, fajrAlarms, readFajrAlarm, writeFajrAlarm } = await import("../src/lib/fajrAlarm.js");

const days = ["2026-12-05", "2026-12-06", "2026-12-07"].map((date) => ({ date, timings: fixtureTimings }));
const at = (day, hours, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime();

test("one alarm a day at Fajr, from the next one on", () => {
  const alarms = fajrAlarms({ days, now: at(5, 22) });
  assert.deepEqual(alarms.map((item) => item.id), ["2026-12-06:fajr-alarm", "2026-12-07:fajr-alarm"]);
  assert.equal(alarms[0].at, at(6, 5));
  assert.equal(alarms[0].date, "2026-12-06");
  assert.equal(alarms[0].minute, 300);
  assert.equal(alarms[0].title, "منبّه الفجر");
  assert.equal(alarms[0].text, "أذان الفجر الآن · 5:00 ص");
  // After midnight, today's Fajr is still ahead.
  assert.equal(fajrAlarms({ days, now: at(5, 1) })[0].id, "2026-12-05:fajr-alarm");
});

test("the mosque's minutes and the lead move it; a day without times has none", () => {
  const alarms = fajrAlarms({ days, rules: { offsets: { Fajr: 5 } }, lead: 15, now: at(5, 22) });
  assert.equal(alarms[0].at, at(6, 4, 50), "05:05 at the mosque, 15 minutes before");
  assert.equal(alarms[0].minute, 290);
  assert.equal(alarms[0].text, "الفجر بعد 15 د · 5:05 ص");
  assert.equal(fajrAlarms({ days, lead: 7, now: at(5, 22) })[0].at, at(6, 5), "an unknown lead is at the adhan");
  assert.equal(fajrAlarms({ days: [{ date: "2026-12-06", timings: null }], now: at(5, 22) }).length, 0);
});

test("the setting is off until turned on, and labels carry the snooze", () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.deepEqual(readFajrAlarm(storage), { on: false, lead: 0 });
  writeFajrAlarm(storage, { on: true, lead: 20 });
  assert.deepEqual(readFajrAlarm(storage), { on: true, lead: 20 });
  writeFajrAlarm(storage, { on: true, lead: 99 });
  assert.equal(readFajrAlarm(storage).lead, 0);
  assert.deepEqual(fajrAlarmLabels(), { channel: "منبّه الفجر", awake: "استيقظت", snooze: "غفوة 5 د", snoozeMinutes: 5 });
});
