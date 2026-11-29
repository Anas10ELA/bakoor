// International time (2026-11-18): the city's zone differs from the device,
// travel with an approved plan, DST changes, high latitudes and sleep across
// DST. Every assertion uses explicit instants and IANA zones, so the result
// does not depend on the zone of the machine running the tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const z = await import("../src/lib/zonedTime.js");
const { activeDay, minuteOnPlanDate, savedPlanZone } = await import("../src/lib/dayClock.js");
const { buildDayPath, buildSacredBlocks, findPrayerConflict, getLocalDate, getTomorrowDate, minuteOfDay, planningNotBefore } = await import("../src/lib/dayPath.js");
const { blockCountdown } = await import("../src/lib/countdown.js");
const { dateAtMinute, upcomingReminders } = await import("../src/lib/reminders.js");
const { beforeFajrPlan, calculateSleep, nextClockDate } = await import("../src/lib/sleep.js");
const { getPrayerWindow } = await import("../src/lib/nowView.js");
const prayer = await import("../src/lib/prayerData.js");

const at = (iso) => new Date(iso);
const memoryStorage = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }; };

test("a zoned clock reads the city's wall clock while keeping the real instant", () => {
  const instant = at("2026-11-18T21:30:00Z");
  const makkah = z.zonedClock(instant, "Asia/Riyadh");
  assert.equal(makkah.getHours(), 0);
  assert.equal(makkah.getMinutes(), 30);
  assert.equal(getLocalDate(makkah), "2026-11-19");
  assert.equal(getTomorrowDate(makkah), "2026-11-20");
  assert.equal(minuteOfDay(makkah), 30);
  assert.equal(makkah.getTime(), instant.getTime());
  assert.equal(makkah - instant, 0, "elapsed-time arithmetic still uses the instant");
  const london = z.zonedClock(instant, "Europe/London");
  assert.equal(getLocalDate(london), "2026-11-18");
  assert.equal(london.getHours(), 21);
  // Half-hour and 45-minute zones.
  const kathmandu = z.zonedClock(instant, "Asia/Kathmandu");
  assert.equal(`${kathmandu.getHours()}:${kathmandu.getMinutes()}`, "3:15");
  assert.equal(z.formatZoneDifference(z.zoneDifferenceMinutes(instant, "Asia/Kathmandu", "Europe/London")), "+5:45");
  assert.equal(z.formatZoneDifference(z.zoneDifferenceMinutes(instant, "America/New_York", "Africa/Cairo")), "-7");
  // An invalid zone falls back to a plain device Date instead of failing.
  assert.ok(z.zonedClock(instant, "Not/AZone") instanceof Date);
  assert.equal(z.resolvePlanZone("", "Bad/Zone", "Asia/Jakarta"), "Asia/Jakarta");
});

test("the planning day follows the city when the device shows another zone", () => {
  // Device in London at 22:30; the city is Makkah, where it is 01:30 tomorrow.
  const instant = at("2026-11-18T22:30:00Z");
  const city = z.zonedClock(instant, "Asia/Riyadh");
  const normal = activeDay(city, "04:00", "23:00");
  assert.equal(normal.date, "2026-11-19");
  assert.equal(Math.floor(normal.minute), 90);
  // A Makkah day that ends at 02:00 is still the 18th's day.
  const overnight = activeDay(city, "04:00", "02:00");
  assert.equal(overnight.date, "2026-11-18");
  assert.equal(Math.floor(overnight.minute), 1530);
  assert.equal(Math.floor(minuteOnPlanDate("2026-11-18", city)), 1530);
  assert.equal(planningNotBefore("2026-11-19", city), 90);
  // The same instant in New York is still the afternoon of the 18th.
  assert.equal(activeDay(z.zonedClock(instant, "America/New_York")).date, "2026-11-18");
});

test("international matrix: wall clock round trips and DST changes are found", () => {
  const cases = [
    ["Africa/Cairo", "2026-01-15", []], ["Africa/Cairo", "2026-04-24", [[0, 60]]], ["Africa/Cairo", "2026-10-29", [[1440, -60]]],
    ["Asia/Riyadh", "2026-06-21", []],
    ["Europe/London", "2026-03-29", [[60, 60]]], ["Europe/London", "2026-10-25", [[120, -60]]],
    ["America/New_York", "2026-03-08", [[120, 60]]], ["America/New_York", "2026-11-01", [[120, -60]]],
    ["Asia/Jakarta", "2026-07-01", []],
    ["Australia/Sydney", "2026-04-05", [[180, -60]]], ["Australia/Sydney", "2026-10-04", [[120, 60]]],
    ["Asia/Kathmandu", "2026-12-21", []],
    ["Europe/Oslo", "2026-03-29", [[120, 60]]], ["Europe/Oslo", "2026-10-25", [[180, -60]]],
  ];
  for (const [zone, date, expected] of cases) {
    assert.deepEqual(z.clockChanges(date, zone, 0, 1440).map((change) => [change.atMinute, change.shift]), expected, `${zone} ${date}`);
    const skipped = z.skippedRanges(date, zone, 0, 1440);
    for (let minute = 0; minute < 1440; minute += 30) {
      if (skipped.some((range) => minute >= range.start && minute < range.end)) continue;
      const instant = z.zonedInstant(date, minute, zone);
      assert.equal(z.zonedDate(instant, zone), date, `${zone} ${date} ${minute}`);
      const parts = z.zonedParts(instant, zone);
      assert.equal(parts.hour * 60 + parts.minute, minute, `${zone} ${date} ${minute}`);
    }
  }
});

test("a skipped time moves forward and a repeated time is its first occurrence", () => {
  // London, 29 March 2026: 01:00 -> 02:00. 01:30 does not exist.
  const gap = z.zonedInstant("2026-03-29", 90, "Europe/London");
  assert.equal(new Date(gap).toISOString(), "2026-03-29T01:30:00.000Z");
  assert.equal(z.zonedParts(gap, "Europe/London").hour, 2);
  // London, 25 October 2026: 01:30 happens twice; the first is BST.
  assert.equal(new Date(z.zonedInstant("2026-10-25", 90, "Europe/London")).toISOString(), "2026-10-25T00:30:00.000Z");
  assert.equal(z.realMinutesBetween("2026-03-29", 0, 300, "Europe/London"), 240);
  assert.equal(z.realMinutesBetween("2026-10-25", 0, 300, "Europe/London"), 360);
  assert.equal(z.realMinutesBetween("2026-06-01", 0, 300, "Europe/London"), 300);
  // Cairo's Thursday ends with 23:00-24:00 twice; Friday starts at 01:00 in spring.
  assert.deepEqual(z.skippedRanges("2026-04-24", "Africa/Cairo", 0, 1440), [{ start: 0, end: 60 }]);
});

test("the plan minute never runs backwards through a repeated hour", () => {
  const zone = "Europe/London";
  const minutes = ["2026-10-25T00:30:00Z", "2026-10-25T00:59:00Z", "2026-10-25T01:10:00Z", "2026-10-25T01:59:00Z", "2026-10-25T02:05:00Z"]
    .map((iso) => z.zonedClock(at(iso), zone).axisMinute);
  assert.deepEqual(minutes.map(Math.round), [90, 119, 120, 120, 125]);
  for (let index = 1; index < minutes.length; index += 1) assert.ok(minutes[index] >= minutes[index - 1]);
  // Cairo: Thursday 23:00-24:00 twice; the second pass waits at 24:00 (1440).
  const cairo = z.zonedClock(at("2026-10-29T21:30:00Z"), "Africa/Cairo");
  assert.equal(getLocalDate(cairo), "2026-10-29");
  assert.equal(cairo.getHours(), 23);
  assert.equal(Math.round(cairo.axisMinute), 1440);
  assert.equal(activeDay(cairo, "04:00", "23:00").date, "2026-10-29");
  assert.equal(Math.round(activeDay(cairo, "04:00", "02:00").minute), 1440);
});

test("countdowns measure real time across a DST change", () => {
  const block = { id: "night", start: 30, end: 210, duration: 180 };
  // London, 25 October: 00:30-03:30 lasts 4 real hours.
  const fall = blockCountdown(block, z.zonedClock(at("2026-10-25T00:00:00Z"), "Europe/London"), false, "2026-10-25");
  assert.equal(fall.phase, "active");
  assert.equal(fall.totalSeconds, 4 * 3600);
  assert.equal(fall.remainingSeconds, 3.5 * 3600);
  // During the repeated hour the countdown keeps going down.
  const later = blockCountdown(block, z.zonedClock(at("2026-10-25T01:30:00Z"), "Europe/London"), false, "2026-10-25");
  assert.equal(later.remainingSeconds, 2 * 3600);
  // London, 29 March: 00:30-03:30 lasts 2 real hours.
  const spring = blockCountdown(block, z.zonedClock(at("2026-03-29T00:30:00Z"), "Europe/London"), false, "2026-03-29");
  assert.equal(spring.totalSeconds, 2 * 3600);
  // A plain Date keeps the old wall-clock behaviour.
  assert.equal(blockCountdown(block, new Date(2026, 5, 1, 1, 0), false, "2026-06-01").remainingSeconds, 150 * 60);
});

test("adhan reminders fire at the city's adhan, not the device's clock time", () => {
  const timings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "11:45", Asr: "14:50", Maghrib: "17:10", Isha: "18:40" };
  // Makkah 05:00 is 02:00 UTC.
  assert.equal(dateAtMinute("2026-11-19", 300, "Asia/Riyadh").toISOString(), "2026-11-19T02:00:00.000Z");
  const events = upcomingReminders({ planDate: "2026-11-19", timings, now: at("2026-11-19T01:00:00Z"), zone: "Asia/Riyadh" });
  assert.equal(events[0].prayer, "Fajr");
  assert.equal(events[0].at.toISOString(), "2026-11-19T02:00:00.000Z");
  assert.equal(events[0].clock, "05:00");
  assert.equal(events.find((event) => event.prayer === "Isha").at.toISOString(), "2026-11-19T15:40:00.000Z");
});

test("sleep across DST is measured in real hours", () => {
  // Bed at 23:00 on 24 October in London, 8 hours + 15 minutes to fall asleep:
  // the clocks go back, so the wake-up reads 06:15, not 07:15.
  const fall = calculateSleep({ mode: "wake", time: "23:00", duration: 480, latency: 15, date: "2026-10-24", zone: "Europe/London" });
  assert.equal(fall.wakeTime, "06:15");
  assert.equal(fall.clockShift, -60);
  assert.equal(fall.duration, 480);
  // In spring the same night reads 08:15.
  const spring = calculateSleep({ mode: "wake", time: "23:00", duration: 480, latency: 15, date: "2026-03-28", zone: "Europe/London" });
  assert.equal(spring.wakeTime, "08:15");
  assert.equal(spring.clockShift, 60);
  // Wake at 06:00 on 25 October: go to bed at 22:45 the evening before (real 8h15).
  const bed = calculateSleep({ mode: "bed", time: "06:00", duration: 480, latency: 15, date: "2026-10-25", zone: "Europe/London" });
  assert.equal(bed.bedtime, "22:45");
  assert.equal(bed.dayOffset, -1);
  // An ordinary night is unchanged, and without a zone it is wall-clock maths.
  assert.equal(calculateSleep({ mode: "wake", time: "23:00", duration: 480, latency: 15, date: "2026-06-01", zone: "Europe/London" }).wakeTime, "07:15");
  assert.equal(calculateSleep({ mode: "wake", time: "23:00", duration: 480, latency: 15 }).wakeTime, "07:15");
  assert.equal(nextClockDate({ nowMinute: 22 * 60, minute: 23 * 60, today: "a", tomorrow: "b" }), "a");
  assert.equal(nextClockDate({ nowMinute: 22 * 60, minute: 6 * 60, today: "a", tomorrow: "b" }), "b");
});

test("waking before Fajr counts the real time left in a DST night", () => {
  // London, 25 October: at 22:00 BST, Fajr 05:45 GMT; wake 05:30 is 8.5 real
  // hours away, not 7.5, so 8 hours still fit.
  const plan = beforeFajrPlan({ nowMinute: 22 * 60, fajr: "05:45", duration: 480, latency: 15, now: at("2026-10-24T21:00:00Z").getTime(), fajrDate: "2026-10-25", zone: "Europe/London" });
  assert.equal(plan.fitsTonight, true);
  assert.equal(plan.bedtime, "22:15");
  const plain = beforeFajrPlan({ nowMinute: 22 * 60, fajr: "05:45", duration: 480, latency: 15 });
  assert.equal(plain.fitsTonight, false, "wall-clock maths sees only 7.5 hours");
});

const polar = (date, timings, rule = "ANGLE_BASED", method = 3) => ({
  code: 200,
  data: { timings, date: { gregorian: { date: date.split("-").reverse().join("-") } }, meta: { timezone: "Europe/Oslo", method: { id: method }, latitudeAdjustmentMethod: rule } },
});

test("high-latitude days: times that cannot exist are left out, never invented", () => {
  // Tromsø, 21 June 2026 (provider response): midnight sun.
  const summer = prayer.parsePrayerResponse(polar("2026-06-21", { Fajr: "00:46", Sunrise: "00:46", Dhuhr: "12:46", Asr: "17:58", Sunset: "00:46", Maghrib: "00:46", Isha: "00:46" }), { city: "Tromsø", country: "Norway", method: 3, date: "2026-06-21" });
  assert.deepEqual(summer.unavailable, ["Fajr", "Sunrise", "Maghrib", "Isha"]);
  assert.equal(summer.timings.Dhuhr, "12:46");
  assert.equal(summer.timings.Isha, null);
  // Tromsø, 21 December 2026 with "middle of the night": polar night.
  const winter = prayer.parsePrayerResponse(polar("2026-12-21", { Fajr: "06:28", Sunrise: "11:42", Dhuhr: "11:42", Asr: "12:14", Sunset: "11:42", Maghrib: "11:42", Isha: "16:44" }, "MIDDLE_OF_THE_NIGHT"), { city: "Tromsø", country: "Norway", method: 3, date: "2026-12-21", latitudeAdjustment: 1 });
  assert.deepEqual(winter.unavailable, ["Sunrise", "Maghrib"]);
  assert.equal(winter.timings.Fajr, "06:28");
  assert.equal(winter.timings.Isha, "16:44");
  assert.equal(winter.latitudeAdjustment, "MIDDLE_OF_THE_NIGHT");
  // Oslo, 21 June 2026 with no adjustment: twilight all night, Fajr = Isha.
  const none = prayer.parsePrayerResponse(polar("2026-06-21", { Fajr: "01:19", Sunrise: "03:54", Dhuhr: "13:19", Asr: "18:00", Sunset: "22:44", Maghrib: "22:44", Isha: "01:19" }, "NONE"), { city: "Oslo", country: "Norway", method: 3, date: "2026-06-21", latitudeAdjustment: 0 });
  assert.deepEqual(none.unavailable, ["Fajr", "Isha"]);
  assert.equal(none.timings.Maghrib, "22:44");
  // With the default rule the same city has Isha after midnight.
  const angle = prayer.parsePrayerResponse(polar("2026-06-21", { Fajr: "02:21", Sunrise: "03:54", Dhuhr: "13:19", Asr: "18:00", Sunset: "22:44", Maghrib: "22:44", Isha: "00:12" }), { city: "Oslo", country: "Norway", method: 3, date: "2026-06-21" });
  assert.deepEqual(angle.unavailable, []);
  assert.equal(angle.timings.Isha, "00:12");
  // An explicit placeholder is "cannot be calculated" for Fajr/Isha only.
  const dashes = prayer.parsePrayerResponse(polar("2026-06-21", { Fajr: "-----", Sunrise: "03:54", Dhuhr: "13:19", Asr: "18:00", Maghrib: "22:44", Isha: "-----" }), { city: "Oslo", country: "Norway", method: 3, date: "2026-06-21" });
  assert.deepEqual(dashes.unavailable, ["Fajr", "Isha"]);
  assert.throws(() => prayer.parsePrayerResponse(polar("2026-06-21", { Fajr: "02:21", Sunrise: "03:54", Dhuhr: "-----", Asr: "18:00", Maghrib: "22:44", Isha: "00:12" }), { city: "Oslo", country: "Norway", method: 3, date: "2026-06-21" }));
  // The provider must have applied the rule that was asked for.
  assert.throws(() => prayer.parsePrayerResponse(polar("2026-06-21", { Fajr: "02:21", Sunrise: "03:54", Dhuhr: "13:19", Asr: "18:00", Maghrib: "22:44", Isha: "00:12" }), { city: "Oslo", country: "Norway", method: 3, date: "2026-06-21", latitudeAdjustment: 2 }), /MISMATCH/);
});

test("the high-latitude rule is part of the request key without breaking old cache rows", () => {
  const request = { city: "Oslo", country: "Norway", method: 3, date: "2026-06-21" };
  assert.equal(prayer.prayerRequestKey(request), JSON.stringify(["oslo", "norway", 3, "2026-06-21"]));
  assert.equal(prayer.prayerRequestKey({ ...request, latitudeAdjustment: null }), prayer.prayerRequestKey(request));
  assert.notEqual(prayer.prayerRequestKey({ ...request, latitudeAdjustment: 1 }), prayer.prayerRequestKey(request));
  assert.notEqual(prayer.prayerRequestKey({ ...request, latitudeAdjustment: 0 }), prayer.prayerRequestKey(request));
  const storage = memoryStorage();
  assert.equal(prayer.readLatitudeRule(storage), null);
  prayer.writeLatitudeRule(storage, "2");
  assert.equal(prayer.readLatitudeRule(storage), 2);
  prayer.writeLatitudeRule(storage, "");
  assert.equal(prayer.readLatitudeRule(storage), null);
  prayer.writeLatitudeRule(storage, 0);
  assert.equal(prayer.readLatitudeRule(storage), 0);
});

test("the account's high-latitude rule wins; this device's copy is the fallback", () => {
  assert.equal(prayer.effectiveLatitudeRule({ latitude_adjustment_method: 1 }, 0), 1);
  assert.equal(prayer.effectiveLatitudeRule({ latitude_adjustment_method: 0 }, 2), 0, "0 (no adjustment) is a real choice");
  assert.equal(prayer.effectiveLatitudeRule({}, 2), 2);
  assert.equal(prayer.effectiveLatitudeRule(undefined, 2), 2);
  assert.equal(prayer.effectiveLatitudeRule({ latitude_adjustment_method: 7 }, 3), 3, "an invalid account value is ignored");
  assert.equal(prayer.effectiveLatitudeRule({}, null), null, "nothing chosen: the provider's default");
});

test("the city's zone is remembered per city on this device", () => {
  const storage = memoryStorage();
  assert.equal(prayer.readCityZone(storage, "Makkah", "Saudi Arabia"), "");
  prayer.writeCityZone(storage, "Makkah", "Saudi Arabia", "Asia/Riyadh");
  prayer.writeCityZone(storage, "London", "UK", "Europe/London");
  prayer.writeCityZone(storage, "Nowhere", "X", "Not/AZone");
  assert.equal(prayer.readCityZone(storage, " makkah ", "SAUDI ARABIA"), "Asia/Riyadh");
  assert.equal(prayer.readCityZone(storage, "London", "UK"), "Europe/London");
  assert.equal(prayer.readCityZone(storage, "Nowhere", "X"), "");
  storage.setItem(prayer.CITY_ZONE_KEY, "broken");
  assert.equal(prayer.readCityZone(storage, "London", "UK"), "");
});

test("the planner reserves the prayers that exist and nothing for the ones that do not", () => {
  const timings = { Fajr: null, Sunrise: null, Dhuhr: "12:46", Asr: "17:58", Maghrib: null, Isha: null };
  const sacred = buildSacredBlocks(timings, "en");
  assert.deepEqual(sacred.filter((block) => block.kind === "prayer").map((block) => block.id), ["prayer-Dhuhr", "prayer-Asr"]);
  assert.ok(!sacred.some((block) => block.start === 0), "no prayer is drawn at 00:00");
  const date = "2026-06-21";
  const path = buildDayPath({ tasks: [{ id: "a", title: "Read", status: "planned", scheduled_date: date, duration_minutes: 60, priority: "important", energy_required: "medium" }], timings, date, today: date, language: "en" });
  const task = path.schedule.find((block) => block.kind === "task");
  assert.ok(task, "the task is still placed");
  assert.ok(!path.schedule.some((block) => block.id === "prayer-Isha"));
  // A fixed block is still cut around the prayers that do exist.
  assert.equal(findPrayerConflict(12 * 60 + 50, 13 * 60, timings, "en")?.id, "prayer-Dhuhr");
  // The Now header runs between the prayers that exist.
  const window = getPrayerWindow(timings, 13 * 60 + 30);
  assert.equal(window.previous.key, "Dhuhr");
  assert.equal(window.next.key, "Asr");
});

test("nothing is planned inside an hour the clock skips", () => {
  const date = "2026-03-29";
  const changes = z.clockChanges(date, "Europe/London", 0, 1440);
  assert.deepEqual(changes.map((change) => [change.atMinute, change.shift]), [[60, 60]]);
  const tasks = Array.from({ length: 6 }, (_, index) => ({ id: `t${index}`, title: `Task ${index}`, status: "planned", scheduled_date: date, duration_minutes: 30, priority: "important", energy_required: "low" }));
  const path = buildDayPath({ tasks, timings: fixtureTimings, date, today: date, dayStart: "00:00", dayEnd: "04:00", language: "en", clockChanges: changes });
  for (const block of path.schedule.filter((item) => item.kind === "task")) {
    assert.ok(block.end <= 60 || block.start >= 120, `${block.id} ${block.start}-${block.end} is in the skipped hour`);
  }
  assert.deepEqual(path.skipped.map((range) => [range.start, range.end]), [[60, 120]]);
  const without = buildDayPath({ tasks, timings: fixtureTimings, date, today: date, dayStart: "00:00", dayEnd: "04:00", language: "en" });
  assert.equal(path.capacity.availableMinutes, without.capacity.availableMinutes - 60);
});

test("an approved plan keeps the zone it was made in when the person travels", () => {
  // Approved in Cairo, the city is now London: the plan stays on Cairo's clock.
  assert.equal(savedPlanZone({ savedZone: "Africa/Cairo", planZone: "Europe/London", date: "2026-11-18" }), "Africa/Cairo");
  // Same city: nothing changes.
  assert.equal(savedPlanZone({ savedZone: "Africa/Cairo", planZone: "Africa/Cairo", date: "2026-11-18" }), "Africa/Cairo");
  // Another name for the same clock all day is the city's clock.
  assert.equal(savedPlanZone({ savedZone: "Asia/Kuwait", planZone: "Asia/Riyadh", date: "2026-11-18" }), "Asia/Riyadh");
  // A missing or broken saved zone uses the city's.
  assert.equal(savedPlanZone({ savedZone: "", planZone: "Europe/London", date: "2026-11-18" }), "Europe/London");
  assert.equal(savedPlanZone({ savedZone: "Not/AZone", planZone: "Europe/London", date: "2026-11-18" }), "Europe/London");
  // A Cairo block at 09:00 is the same instant wherever the device is.
  const cairoNine = z.zonedInstant("2026-11-18", 9 * 60, "Africa/Cairo");
  assert.equal(new Date(cairoNine).toISOString(), "2026-11-18T07:00:00.000Z");
  const shownInLondon = z.zonedClock(cairoNine, "Africa/Cairo");
  assert.equal(minuteOfDay(shownInLondon), 9 * 60);
});

// Device location (2026-11-18): prayer times from the location service.
const geo = await import("../src/lib/geolocation.js");

test("device coordinates are rounded to about 1 km and validated", () => {
  assert.equal(geo.roundCoordinate(30.04443), 30.04);
  assert.equal(geo.roundCoordinate(-0.12765), -0.13);
  assert.equal(geo.validCoordinates(30.04, 31.24), true);
  assert.equal(geo.validCoordinates(0, 0), true, "the equator and the prime meridian are real places");
  assert.equal(geo.validCoordinates(null, 31), false);
  assert.equal(geo.validCoordinates("", 31), false);
  assert.equal(geo.validCoordinates(91, 0), false);
  assert.equal(geo.validCoordinates(0, 181), false);
  assert.ok(Math.abs(geo.distanceKm({ latitude: 30.04, longitude: 31.24 }, { latitude: 21.42, longitude: 39.83 }) - 1290) < 30, "Cairo to Makkah");
});

test("the profile chooses coordinates only when the location service was chosen", () => {
  const gps = { location_source: "gps", latitude: 51.5074, longitude: -0.1278, city: "Cairo", country: "Egypt" };
  assert.deepEqual(geo.prayerLocation(gps), { city: "Cairo", country: "Egypt", latitude: 51.51, longitude: -0.13 });
  assert.deepEqual(geo.prayerLocation({ ...gps, location_source: "manual" }), { city: "Cairo", country: "Egypt", latitude: null, longitude: null });
  assert.deepEqual(geo.prayerLocation({ location_source: "gps", city: "Cairo", country: "Egypt" }).latitude, null, "gps without coordinates falls back to the city");
  assert.equal(geo.hasLocation(geo.prayerLocation(gps)), true);
  assert.equal(geo.hasLocation(geo.NO_LOCATION), false);
  assert.deepEqual(geo.locationZoneKey(geo.prayerLocation(gps)), { city: "@51.51,-0.13", country: "gps" });
  assert.deepEqual(geo.locationZoneKey({ city: "Cairo", country: "Egypt" }), { city: "Cairo", country: "Egypt" });
});

test("travel is noticed only beyond 25 km and only for the location service", () => {
  const cairo = { location_source: "gps", latitude: 30.04, longitude: 31.24 };
  assert.equal(geo.travelledTo(cairo, { latitude: 30.06, longitude: 31.33 }), null, "across town");
  assert.deepEqual(geo.travelledTo(cairo, { latitude: 51.5074, longitude: -0.1278 }), { latitude: 51.51, longitude: -0.13 });
  assert.equal(geo.travelledTo({ ...cairo, location_source: "manual" }, { latitude: 51.5, longitude: -0.1 }), null, "a typed city is never replaced");
  assert.deepEqual(geo.travelledTo({ location_source: "gps" }, { latitude: 30.04, longitude: 31.24 }), { latitude: 30.04, longitude: 31.24 });
});

test("asking for the device location reports refusals instead of failing silently", async () => {
  const fake = (outcome) => ({ getCurrentPosition: (ok, fail) => (outcome.coords ? ok(outcome) : fail(outcome)) });
  assert.deepEqual(await geo.requestDeviceLocation({ geolocation: fake({ coords: { latitude: 21.4225, longitude: 39.8262, accuracy: 20 } }) }), { latitude: 21.42, longitude: 39.83, accuracy: 20 });
  await assert.rejects(geo.requestDeviceLocation({ geolocation: fake({ code: 1 }) }), /denied/);
  await assert.rejects(geo.requestDeviceLocation({ geolocation: fake({ code: 2 }) }), /unavailable/);
  await assert.rejects(geo.requestDeviceLocation({ geolocation: fake({ code: 3 }) }), /timeout/);
  await assert.rejects(geo.requestDeviceLocation({ geolocation: null }), /unsupported/);
  assert.equal(await geo.locationPermissionState(null), "unknown");
  assert.equal(await geo.locationPermissionState({ query: async () => ({ state: "granted" }) }), "granted");
  assert.equal(await geo.locationPermissionState({ query: async () => { throw new Error("no"); } }), "unknown");
});

test("prayer requests by coordinates have their own key and must be answered for those coordinates", () => {
  const request = { latitude: 30.04, longitude: 31.24, method: 5, date: "2026-11-18" };
  assert.equal(prayer.prayerRequestKey(request), JSON.stringify(["@", 30.04, 31.24, 5, "2026-11-18"]));
  assert.notEqual(prayer.prayerRequestKey({ ...request, latitude: 30.05 }), prayer.prayerRequestKey(request));
  assert.equal(prayer.prayerRequestKey({ city: "Cairo", country: "Egypt", method: 5, date: "2026-11-18" }), JSON.stringify(["cairo", "egypt", 5, "2026-11-18"]), "city keys are unchanged");
  const payload = (lat, lng) => ({ code: 200, data: { timings: { Fajr: "04:52", Sunrise: "06:22", Dhuhr: "11:40", Asr: "14:38", Maghrib: "16:58", Isha: "18:18" }, date: { gregorian: { date: "18-11-2026" } }, meta: { latitude: lat, longitude: lng, timezone: "Africa/Cairo", method: { id: 5 } } } });
  assert.equal(prayer.parsePrayerResponse(payload(30.04, 31.24), request).timezone, "Africa/Cairo");
  assert.throws(() => prayer.parsePrayerResponse(payload(51.51, -0.13), request), /MISMATCH/);
  assert.throws(() => prayer.parsePrayerResponse(payload(undefined, undefined), request), /MISMATCH/);
});

// Prayer times change every day (2026-11-18).
const { samplePrayerTimes } = await import("../src/lib/samplePrayerTimes.js");

test("demo sample times follow the date, within a couple of minutes of AlAdhan", () => {
  // AlAdhan, Cairo coordinates, Egyptian method (fetched 2026-11-18).
  const provider = {
    "2026-11-18": { Fajr: "04:52", Sunrise: "06:22", Dhuhr: "11:40", Asr: "14:38", Maghrib: "16:58" },
    "2026-06-21": { Fajr: "04:08", Sunrise: "05:54", Dhuhr: "12:57", Asr: "16:32", Maghrib: "19:59" },
    "2026-12-21": { Fajr: "05:14", Sunrise: "06:47", Dhuhr: "11:53", Asr: "14:41", Maghrib: "16:59" },
  };
  const minutes = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  for (const [date, expected] of Object.entries(provider)) {
    const sample = samplePrayerTimes(date);
    for (const [key, value] of Object.entries(expected)) assert.ok(Math.abs(minutes(sample[key]) - minutes(value)) <= 2, `${date} ${key}: ${sample[key]} vs ${value}`);
  }
  assert.notDeepEqual(samplePrayerTimes("2026-11-18"), samplePrayerTimes("2026-11-19"), "consecutive days differ");
});

test("tomorrow's Fajr is never taken from today's times", () => {
  const date = "2026-11-18";
  const tasks = [{ id: "n", title: "Night", status: "planned", scheduled_date: date, duration_minutes: 30, priority: "important", energy_required: "low" }];
  const without = buildDayPath({ tasks, timings: fixtureTimings, date, today: date, dayStart: "14:00", dayEnd: "06:00", language: "en" });
  assert.ok(!without.schedule.some((block) => block.id === "prayer-Fajr-next"));
  const withNext = buildDayPath({ tasks, timings: fixtureTimings, nextTimings: { ...fixtureTimings, Fajr: "05:02" }, date, today: date, dayStart: "14:00", dayEnd: "06:00", language: "en" });
  assert.equal(withNext.schedule.find((block) => block.id === "prayer-Fajr-next").start, 1440 + 302);
});
