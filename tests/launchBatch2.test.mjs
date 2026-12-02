import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dayHarvest, harvestTime } from "../src/lib/nowView.js";
import { PRAYER_WEEK_KEY, fivePrayerStreak } from "../src/lib/weekStrip.js";
import { PRAYER_LEAD_KEY, readPrayerLead, upcomingReminders, writePrayerLead } from "../src/lib/reminders.js";
import { isOfficialBlueprint, starterBlueprint } from "../src/lib/blueprint.js";
import { STARTER_TEMPLATES } from "../src/lib/starterTemplates.js";
import { WEEK_ONE_SCREEN, askWeekOne, closeWeekOne, weekOneKey, weekOneRecord } from "../src/lib/weekOne.js";
import { ZAID_DAILY_LIMIT } from "../src/lib/zaid.js";

// Launch L2 (2026-12-02): retention ideas 2–7 (AUDIT.md, the launch plan).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const memory = (seed = {}) => { const data = new Map(Object.entries(seed)); return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }; };

test("idea 2, «احصد يومك»: done when every session is; open tasks of today only; habits are not tasks", () => {
  const schedule = [
    { id: "prayer-Isha", kind: "prayer" },
    { id: "task-a-1", kind: "task", sourceId: "a" }, { id: "task-a-2", kind: "task", sourceId: "a" },
    { id: "task-b-1", kind: "task", sourceId: "b" },
    { id: "task-c-1", kind: "task", sourceId: "c" },
    { id: "habit-h", kind: "task", sourceId: "h", sourceHabitId: "h" },
    { id: "task-d-1", kind: "task", sourceId: "d" },
  ];
  const tasks = [
    { id: "a", title: "A", scheduled_date: "2026-12-02" },
    { id: "b", title: "B", scheduled_date: "2026-12-02" },
    { id: "c", title: "C", scheduled_date: "2026-12-03" }, // already moved to tomorrow
    { id: "d", title: "D", scheduled_date: "2026-12-02", status: "completed" },
  ];
  const harvest = dayHarvest(schedule, new Set(["task-a-1", "task-a-2"]), tasks, "2026-12-02");
  assert.equal(harvest.total, 3, "the task already moved to tomorrow leaves today's count");
  assert.equal(harvest.done, 1);
  assert.deepEqual(harvest.open.map((task) => task.id), ["b"]);
  assert.deepEqual(dayHarvest([], new Set(), tasks), { total: 0, done: 0, open: [] });
  assert.equal(harvestTime({ mode: "space", window: { previous: { key: "Isha" } } }), true);
  assert.equal(harvestTime({ mode: "rest", window: null }), true);
  assert.equal(harvestTime({ mode: "space", window: { previous: { key: "Asr" } } }), false);
  const now = read("src/components/NowView.jsx");
  assert.match(now, /isCurrentPlan && harvestTime\(state\) && <HarvestCard/);
  assert.match(read("src/components/Dashboard.jsx"), /\(items\) => moveTasksToPlanningDate\(items, tomorrowDate\)/, "the same move as «لم تُنجز اليوم»");
});

test("idea 3: Bakoor's own templates open as official ones; shown for fewer than three habits", () => {
  for (const template of STARTER_TEMPLATES) {
    const blueprint = starterBlueprint(template);
    assert.ok(blueprint, template.id);
    assert.equal(blueprint.items.length, template.items.length, template.id);
    assert.ok(isOfficialBlueprint(blueprint), `${template.id} reads «من بكور»`);
  }
  assert.equal(starterBlueprint(null), null);
  const habits = read("src/components/HabitsView.jsx");
  assert.match(habits, /habits\.filter\(\(habit\) => habit\.active !== false\)\.length < 3/);
  assert.match(habits, /const FIRST_STARTERS = \["bukoor", "light-wird", "after-work"\]/);
  assert.match(read("src/App.jsx"), /const blueprint = starterBlueprint\(template\);[\s\S]*setPendingBlueprint\(blueprint\)/);
});

test("idea 4: the reminder at the adhan or 5/10/15 minutes before, same id, the adhan's own time in the text", () => {
  const timings = { Fajr: "05:00", Dhuhr: "12:00", Asr: "15:00", Maghrib: "17:00", Isha: "18:30" };
  const now = new Date(2026, 11, 2, 11, 0);
  const atAdhan = upcomingReminders({ planDate: "2026-12-02", timings, now });
  const early = upcomingReminders({ planDate: "2026-12-02", timings, now, lead: 10 });
  assert.equal(atAdhan[0].prayer, "Dhuhr");
  assert.equal(early[0].at.getTime(), atAdhan[0].at.getTime() - 10 * 60000);
  assert.equal(early[0].clock, "12:00");
  assert.equal(early[0].id, atAdhan[0].id, "one reminder per prayer whatever the lead");
  assert.equal(early[0].lead, 10);
  assert.equal(upcomingReminders({ planDate: "2026-12-02", timings, now, lead: 7 })[0].lead, 0, "only 0, 5, 10 or 15");
  const store = memory();
  assert.equal(readPrayerLead(store), 0);
  writePrayerLead(store, 15);
  assert.equal(store.data.get(PRAYER_LEAD_KEY), "15");
  assert.equal(readPrayerLead(store), 15);
  writePrayerLead(store, 99);
  assert.equal(readPrayerLead(store), 0);
});

test("idea 5: days in a row with all five prayers, from this device's three weeks", () => {
  const five = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const store = memory({ [PRAYER_WEEK_KEY]: JSON.stringify({
    "u|2026-12-02": ["Fajr", "Dhuhr"], // today, still going
    "u|2026-12-01": five, "u|2026-11-30": five, "u|2026-11-29": five,
    "u|2026-11-28": ["Fajr"],
    "u|2026-11-27": five,
    "other|2026-12-01": five,
  }) });
  assert.equal(fivePrayerStreak(store, "u", "2026-12-02"), 3, "today not finished: counts up to yesterday");
  const full = memory({ [PRAYER_WEEK_KEY]: JSON.stringify({ "u|2026-12-02": five, "u|2026-12-01": five }) });
  assert.equal(fivePrayerStreak(full, "u", "2026-12-02"), 2);
  assert.equal(fivePrayerStreak(store, "nobody", "2026-12-02"), 0);
  assert.equal(fivePrayerStreak(memory({ [PRAYER_WEEK_KEY]: "{broken" }), "u", "2026-12-02"), 0);
  assert.match(read("src/components/NowView.jsx"), /isCurrentPlan && streak >= 2 && <p className="now-streak">/);
});

test("idea 6: «كيف كان أسبوعك الأول؟» from day 7 to day 30, once, never in the demo", () => {
  const store = memory();
  const created = "2026-11-20T10:00:00Z";
  assert.equal(askWeekOne({ createdDate: created, now: new Date("2026-11-26T10:00:00Z"), storage: store, userId: "u" }), false, "day 6");
  assert.equal(askWeekOne({ createdDate: created, now: new Date("2026-11-27T10:00:00Z"), storage: store, userId: "u" }), true, "day 7");
  assert.equal(askWeekOne({ createdDate: created, now: new Date("2026-12-21T10:00:00Z"), storage: store, userId: "u" }), false, "after day 30");
  assert.equal(askWeekOne({ createdDate: created, now: new Date("2026-11-27T10:00:00Z"), storage: store, userId: "u", isDemo: true }), false);
  closeWeekOne(store, "u", "answered");
  assert.equal(store.data.get(weekOneKey("u")), "answered");
  assert.equal(askWeekOne({ createdDate: created, now: new Date("2026-11-28T10:00:00Z"), storage: store, userId: "u" }), false, "once");
  const record = weekOneRecord({ choice: "notForMe", label: "لم يناسبني", note: "  أحتاج تذكيراً قبل الفجر ", language: "ar" });
  assert.deepEqual([record.screen, record.category, record.message], [WEEK_ONE_SCREEN, "bug", "لم يناسبني\nأحتاج تذكيراً قبل الفجر"]);
  assert.equal(weekOneRecord({ choice: "nope", label: "x" }), null);
});

test("idea 7: Zaid's daily limit is already there; Zaid stays off until the owner releases it", () => {
  assert.equal(ZAID_DAILY_LIMIT, 40);
  const zaid = read("src/lib/zaid.js");
  assert.match(zaid, /export const ZAID_ENABLED = false;/);
  assert.match(read("src/components/ZaidSheet.jsx"), /zaidUsage\(device\(\), today\) >= ZAID_DAILY_LIMIT/);
});

test("every new line is in Arabic and English, and no key overwrites another", () => {
  const i18n = read("src/lib/i18n.js");
  for (const key of ["harvestTitle", "harvestScore", "harvestAllDone", "harvestMove", "streakLine", "weekOneTitle", "weekOne_helpful", "weekOne_okay", "weekOne_notForMe", "weekOneNote", "weekOneThanks", "prayerLeadLabel", "prayerLeadHint", "prayerLeadAtAdhan", "prayerLeadMinutes", "prayerReminderSoonTitle", "prayerReminderSoonBody", "startersTitle", "startersHide", "startersAll"]) {
    assert.equal((i18n.match(new RegExp(`\\b${key}:`, "g")) || []).length, 2, key);
  }
});
