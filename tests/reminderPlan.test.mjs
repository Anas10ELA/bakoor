// Letter I (2026-12-05): the phone schedules a week of adhan and evening
// reminders from the prayer times kept on it.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { fixtureTimings } = await import("./prayerFixture.mjs");
const { PRAYER_DONE_ACTION, PRAYER_DONE_CATEGORY, eveningSetting, phoneReminders, prayerDoneFromResponse, reminderDates, reminderSignature } = await import("../src/lib/reminderPlan.js");

// 2026-12-05 is a Saturday; the 11th is a Friday.
const week = reminderDates("2026-12-05").map((date) => ({ date, timings: fixtureTimings }));
const noRules = { jumuah: { enabled: false } };
const at1pm = new Date(2026, 11, 5, 13, 0);

test("a week of reminders from today's next prayer, each day from its own times", () => {
  assert.deepEqual(reminderDates("2026-12-30", 3), ["2026-12-30", "2026-12-31", "2027-01-01"]);
  const items = phoneReminders({ days: week, rules: noRules, now: at1pm, evening: { enabled: true, offset: 30 } });
  const prayers = items.filter((item) => item.kind === "prayer");
  assert.equal(prayers.length, 3 + 6 * 5, "today's Asr, Maghrib, Isha, then six full days");
  assert.equal(items.filter((item) => item.kind === "evening").length, 7);
  assert.equal(items[0].id, "2026-12-05:Asr");
  assert.equal(items[0].title, "حان وقت صلاة العصر");
  assert.equal(items[0].body, "أذان العصر الآن · 3:20 م");
  assert.equal(items[0].category, PRAYER_DONE_CATEGORY, "«تم» comes with the adhan");
  assert.equal(items[0].channel, "adhan");
  const evening = items.find((item) => item.kind === "evening");
  assert.equal(evening.at.getHours(), 19);
  assert.equal(evening.at.getMinutes(), 30, "30 minutes after Isha");
  assert.equal(evening.channel, "planning");
  assert.ok(items.every((item, index) => index === 0 || items[index - 1].at <= item.at), "soonest first");
  // A day whose times are not on the phone is skipped, not filled in.
  const gap = phoneReminders({ days: [week[0], { date: "2026-12-06", timings: null }, week[2]], rules: noRules, now: at1pm });
  assert.equal(gap.some((item) => item.date === "2026-12-06"), false);
});

test("the mosque's minutes and the lead before the adhan move the reminder", () => {
  const items = phoneReminders({ days: [week[0]], rules: { ...noRules, offsets: { Asr: 5 } }, now: at1pm });
  assert.equal(items[0].at.getMinutes(), 25);
  assert.equal(items[0].body, "أذان العصر الآن · 3:25 م");
  const early = phoneReminders({ days: [week[0]], rules: noRules, now: at1pm, lead: 10 });
  assert.equal(early[0].at.getMinutes(), 10);
  assert.equal(early[0].title, "العصر بعد 10 د");
  assert.equal(early[0].category, null, "no «تم» before the prayer's time");
  assert.equal(phoneReminders({ days: [week[0]], rules: noRules, now: at1pm, lead: 7 })[0].at.getMinutes(), 20, "an unknown lead is at the adhan");
});

test("Friday: Jumu'ah by name, and the time to leave when it comes first", () => {
  const friday = { date: "2026-12-11", timings: fixtureTimings };
  const items = phoneReminders({ days: [friday], rules: { jumuah: { enabled: true, lead: 30 } }, now: at1pm });
  const go = items.find((item) => item.kind === "jumuah");
  assert.equal(go.at.getHours(), 11);
  assert.equal(go.at.getMinutes(), 30);
  assert.equal(go.title, "حان الذهاب إلى الجمعة");
  assert.equal(go.body, "أذان الجمعة عند 12:00 م.");
  assert.equal(items.find((item) => item.prayer === "Dhuhr" && item.kind === "prayer").title, "حان وقت صلاة الجمعة");
  // Leaving at the adhan, or a reminder already earlier than that: one reminder only.
  assert.equal(phoneReminders({ days: [friday], rules: { jumuah: { enabled: true, lead: 0 } }, now: at1pm }).some((item) => item.kind === "jumuah"), false);
  assert.equal(phoneReminders({ days: [friday], rules: { jumuah: { enabled: true, lead: 15 } }, now: at1pm, lead: 15 }).some((item) => item.kind === "jumuah"), false);
  assert.equal(phoneReminders({ days: [friday], rules: noRules, now: at1pm }).find((item) => item.prayer === "Dhuhr").title, "حان وقت صلاة الظهر");
});

test("switches: adhan off keeps the evening reminder, evening off keeps the adhan", () => {
  const eveningOnly = phoneReminders({ days: week.slice(0, 2), rules: noRules, now: at1pm, prayers: false, evening: { enabled: true, offset: 30 } });
  assert.deepEqual(eveningOnly.map((item) => item.kind), ["evening", "evening"]);
  assert.equal(phoneReminders({ days: week.slice(0, 1), rules: noRules, now: at1pm, evening: { enabled: false, offset: 30 } }).some((item) => item.kind === "evening"), false);
  assert.deepEqual(eveningSetting(null), { enabled: true, offset: 30 });
  assert.deepEqual(eveningSetting({ evening_planning_enabled: false, evening_planning_offset_minutes: 45 }), { enabled: false, offset: 45 });
  assert.equal(phoneReminders({ days: week, rules: noRules, now: at1pm, limit: 5 }).length, 5);
});

test("the same week has the same fingerprint; a change gives a new one", () => {
  const a = phoneReminders({ days: week, rules: noRules, now: at1pm });
  const b = phoneReminders({ days: week, rules: noRules, now: new Date(2026, 11, 5, 14, 0) });
  assert.equal(reminderSignature(a), reminderSignature(b));
  assert.notEqual(reminderSignature(a), reminderSignature(phoneReminders({ days: week, rules: noRules, now: at1pm, lead: 5 })));
});

test("«تم» in the notification marks that day's prayer, nothing else", () => {
  const response = (actionIdentifier, data) => ({ actionIdentifier, notification: { request: { content: { data } } } });
  assert.deepEqual(prayerDoneFromResponse(response(PRAYER_DONE_ACTION, { kind: "prayer", prayer: "Asr", date: "2026-12-05" })), { date: "2026-12-05", blockId: "prayer-Asr" });
  assert.equal(prayerDoneFromResponse(response("expo.modules.notifications.actions.DEFAULT", { kind: "prayer", prayer: "Asr", date: "2026-12-05" })), null);
  assert.equal(prayerDoneFromResponse(response(PRAYER_DONE_ACTION, { kind: "evening", date: "2026-12-05" })), null);
  assert.equal(prayerDoneFromResponse(response(PRAYER_DONE_ACTION, { kind: "prayer", prayer: "Sunrise", date: "2026-12-05" })), null);
  assert.equal(prayerDoneFromResponse(null), null);
});
