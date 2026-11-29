import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const { buildDayPath, buildHabitTasks, taskDuplicatesHabit } = await import("../src/lib/dayPath.js");
const {
  BLUEPRINT_MAX_ITEMS, anchorAt, blueprintSummary, blueprintUrl, clearPending, encodeBlueprint, forkPreview, habitFromItem,
  previewHabits, readBlueprintHash, readPending, savePending, shareableItems, suggestedName,
} = await import("../src/lib/blueprint.js");

const date = "2026-11-17";
const memory = () => { const map = new Map(); return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) }; };
const routine = [
  { title: "أذكار الصباح", minutes: 15, anchor: "after_fajr", category: "worship", minimum: 5 },
  { title: "مذاكرة الألماني", minutes: 60, anchor: "after_fajr", category: "knowledge", minimum: 15 },
  { title: "المشي", minutes: 10, anchor: "after_asr", category: "health", minimum: 5 },
];

test("a routine survives the link, Arabic included, and the link stays short", () => {
  const url = blueprintUrl("https://bakoor.example/", { name: "روتين الفجر للتركيز", language: "ar", items: routine });
  assert.match(url, /^https:\/\/bakoor\.example\/#bp=[A-Za-z0-9_-]+$/);
  assert.ok(url.length < 400, `link length ${url.length}`);
  const back = readBlueprintHash(new URL(url).hash);
  assert.equal(back.name, "روتين الفجر للتركيز");
  assert.deepEqual(back.items, routine);
});

test("the creator's name travels with the template, never an e-mail, and can be left out", () => {
  const withName = readBlueprintHash(`#bp=${encodeBlueprint({ name: "x", author: "أنس", items: routine })}`);
  assert.equal(withName.author, "أنس");
  assert.equal(readBlueprintHash(`#bp=${encodeBlueprint({ name: "x", author: "anas@example.com", items: routine })}`).author, "");
  assert.equal(readBlueprintHash(`#bp=${encodeBlueprint({ name: "x", items: routine })}`).author, "");
});

test("broken, foreign or hostile links are ignored, and limits hold", () => {
  assert.equal(readBlueprintHash(""), null);
  assert.equal(readBlueprintHash("#other=1"), null);
  assert.equal(readBlueprintHash("#bp=not-base64-json!!"), null);
  assert.equal(readBlueprintHash(`#bp=${Buffer.from(JSON.stringify({ v: 9, i: [["x", 10, "F", "w"]] })).toString("base64url")}`), null, "unknown version");
  const many = Array.from({ length: 30 }, (_, i) => ({ title: `<b>t${i}</b>` + "x".repeat(80), minutes: 9999, anchor: "midnight", category: "?" }));
  const back = readBlueprintHash(`#bp=${encodeBlueprint({ name: "n".repeat(200), items: many })}`);
  assert.equal(back.items.length, BLUEPRINT_MAX_ITEMS);
  assert.equal(back.items[0].title.length, 40);
  assert.equal(back.items[0].minutes, 240);
  assert.equal(back.items[0].anchor, "flexible");
  assert.equal(back.items[0].category, "personal");
  assert.equal(back.name.length, 48);
});

test("what can be shared: habits on, one-off tasks off, never prayers or reservations; sessions counted once", () => {
  const schedule = [
    { id: "prayer-Fajr", kind: "prayer", start: 300, end: 320, locked: true },
    { id: "a", kind: "task", start: 330, end: 345, duration: 15, sourceHabitId: "h1", title: "أذكار · 1" },
    { id: "b1", kind: "task", start: 350, end: 410, duration: 60, sourceId: "t1", title: "مكالمة طبيب", category: "personal" },
    { id: "b2", kind: "task", start: 420, end: 450, duration: 30, sourceId: "t1", title: "مكالمة طبيب", category: "personal" },
    { id: "prayer-Asr", kind: "prayer", start: 900, end: 920, locked: true },
    { id: "c", kind: "task", start: 930, end: 940, duration: 10, sourceId: "t2", title: "مذاكرة", category: "study" },
    { id: "fixed-1", kind: "fixed", start: 1000, end: 1060, locked: true, title: "عمل" },
  ];
  const habits = [{ id: "h1", title: "أذكار الصباح", preferred_anchor: "after_fajr", duration_minutes: 15, category: "worship" }];
  const items = shareableItems(schedule, habits);
  assert.deepEqual(items.map((i) => [i.title, i.minutes, i.anchor, i.category, i.on]), [
    ["أذكار الصباح", 15, "after_fajr", "worship", true],
    ["مكالمة طبيب", 90, "after_fajr", "personal", false],
    ["مذاكرة", 10, "after_asr", "knowledge", false],
  ]);
  assert.equal(anchorAt(200, [{ key: "Fajr", start: 300 }]), "flexible");
});

test("Arabic number agreement for habits", async () => {
  const { habitCount } = await import("../src/lib/blueprint.js");
  assert.deepEqual([1, 2, 3, 10, 11, 12].map((n) => habitCount(n)), ["عادة واحدة", "عادتان", "3 عادات", "10 عادات", "11 عادة", "12 عادة"]);
  assert.deepEqual([1, 2].map((n) => habitCount(n, "en")), ["1 habit", "2 habits"]);
});

test("names and summary", () => {
  assert.equal(suggestedName(routine, "ar"), "روتين ما بعد الفجر");
  assert.equal(suggestedName(routine, "en"), "After-Fajr routine");
  assert.deepEqual(blueprintSummary(routine), { count: 3, minutes: 85, anchors: ["after_fajr", "after_asr"] });
});

test("each item becomes a daily habit tied to its prayer, within the Habit entity's limits", () => {
  const habit = habitFromItem({ title: "المشي", minutes: 10, anchor: "after_asr", category: "health", minimum: 30 });
  assert.equal(habit.preferred_anchor, "after_asr");
  assert.equal(habit.duration_minutes, 10);
  assert.equal(habit.minimum_duration_minutes, 10, "the minimum never exceeds the full habit");
  assert.deepEqual(habit.repeat_days, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(habit.unit, "دقيقة");
});

test("preview with the real planner: fits after its prayer, a duplicate is off, a full day leaves the rest outside", () => {
  const existing = [{ id: "mine", title: "أذكار الصباح", preferred_anchor: "after_fajr", duration_minutes: 15, amount: 1, minimum_amount: 1, unit: "minutes", active: true }];
  const items = [...routine, { title: "تلاوة طويلة", minutes: 240, anchor: "after_isha", category: "worship", minimum: 30 }];
  const habitTasks = buildHabitTasks([...existing, ...previewHabits(items, "en")], [], date, "en");
  const plan = buildDayPath({ tasks: habitTasks, timings: fixtureTimings, date, language: "en", dayStart: "04:00", dayEnd: "23:00" });
  const preview = forkPreview(items, { plan, existingHabits: existing, isDuplicate: taskDuplicatesHabit });
  const by = Object.fromEntries(preview.map((p) => [p.title, p]));
  assert.equal(by["أذكار الصباح"].status, "duplicate");
  assert.equal(by["أذكار الصباح"].on, false);
  assert.equal(by["المشي"].status, "fits");
  assert.ok(by["المشي"].start >= 15 * 60, "after Asr in the friend's own times");
  assert.equal(by["تلاوة طويلة"].on, by["تلاوة طويلة"].status !== "outside");
  assert.ok(["moved", "outside"].includes(by["تلاوة طويلة"].status), "four hours after Isha do not fit before 23:00");
});

test("a link opened before sign-in waits in the session", () => {
  const storage = memory();
  const blueprint = readBlueprintHash(`#bp=${encodeBlueprint({ name: "x", items: routine })}`);
  savePending(storage, blueprint);
  assert.deepEqual(readPending(storage), blueprint);
  clearPending(storage);
  assert.equal(readPending(storage), null);
});

test("weekly routines: one weekday's habits, named after the day; dates and weekdays", async () => {
  const { habitItems, suggestedName, weekdayOf, addDays, nextDateOn } = await import("../src/lib/blueprint.js");
  const habits = [
    { id: "a", title: "ورد", preferred_anchor: "after_fajr", duration_minutes: 15, repeat_days: [0, 1, 2, 3, 4, 5, 6] },
    { id: "b", title: "نادي", preferred_anchor: "after_asr", duration_minutes: 60, repeat_days: [0, 2] },
    { id: "c", title: "درس", preferred_anchor: "after_maghrib", duration_minutes: 45, repeat_days: [1] },
  ];
  assert.deepEqual(habitItems(habits, 0).map((i) => i.title), ["ورد", "نادي"], "Sunday: every-day habits and Sunday's own");
  assert.deepEqual(habitItems(habits, 1).map((i) => i.title), ["ورد", "درس"]);
  assert.equal(habitItems(habits).length, 3);
  assert.equal(suggestedName([], "ar", 0), "روتين يوم الأحد");
  assert.equal(suggestedName([], "en", 1), "My Monday routine");
  assert.equal(weekdayOf("2026-11-29"), 0, "29 Nov 2026 is a Sunday");
  assert.equal(addDays("2026-11-30", 2), "2026-12-02");
  assert.equal(nextDateOn("2026-11-27", [0]), "2026-11-29");
  const back = readBlueprintHash(`#bp=${encodeBlueprint({ name: "x", day: 0, items: routine })}`);
  assert.equal(back.day, 0);
  assert.equal(readBlueprintHash(`#bp=${encodeBlueprint({ name: "x", items: routine })}`).day, null);
});

test("applying: weekly → habits on the chosen days; one day → a task on that date tied to its prayer", async () => {
  const { taskFromItem } = await import("../src/lib/blueprint.js");
  const habit = habitFromItem(routine[2], "ar", [0, 3]);
  assert.deepEqual(habit.repeat_days, [0, 3]);
  assert.equal(habit.frequency_per_week, 2);
  const task = taskFromItem(routine[2], "2026-11-29", "ar");
  assert.equal(task.scheduled_date, "2026-11-29");
  assert.equal(task.period_anchor, "after_asr");
  assert.equal(task.category, "health");
  assert.equal(taskFromItem({ ...routine[1], category: "knowledge" }, "2026-11-29").category, "study");
  assert.equal("period_anchor" in taskFromItem({ ...routine[0], anchor: "flexible" }, "2026-11-29"), false);
  assert.equal(taskFromItem({ ...routine[0], anchor: "morning" }, "2026-11-29").period_anchor, "after_fajr");
});

test("the planner follows a one-day task's prayer, and ignores the entity's default «morning»", () => {
  const anchored = { id: "t1", title: "Walk", status: "planned", scheduled_date: date, duration_minutes: 20, priority: "important", energy_required: "low", period_anchor: "after_maghrib" };
  const plain = { id: "t2", title: "Read", status: "planned", scheduled_date: date, duration_minutes: 20, priority: "important", energy_required: "low", period_anchor: "morning" };
  const plan = buildDayPath({ tasks: [anchored, plain], timings: fixtureTimings, date, language: "en", dayStart: "04:00", dayEnd: "23:00" });
  const maghrib = plan.schedule.find((b) => b.id === "prayer-Maghrib");
  const walk = plan.schedule.find((b) => b.sourceId === "t1");
  const read = plan.schedule.find((b) => b.sourceId === "t2");
  assert.ok(walk.start >= maghrib.end, "after Maghrib");
  assert.ok(read.start < maghrib.start, "«morning» does not pull a task anywhere special");
});

test("Bakoor's starter templates: valid links, sensible values, and each fits a typical day", async () => {
  const { STARTER_AUTHOR, STARTER_TEMPLATES } = await import("../src/lib/starterTemplates.js");
  const { ANCHOR_ORDER } = await import("../src/lib/blueprint.js");
  assert.ok(STARTER_TEMPLATES.length >= 5 && STARTER_TEMPLATES.length <= 8);
  assert.equal(new Set(STARTER_TEMPLATES.map((t) => t.id)).size, STARTER_TEMPLATES.length);
  for (const template of STARTER_TEMPLATES) {
    const url = blueprintUrl("https://bakoor.example", { name: template.name, author: STARTER_AUTHOR, day: template.day ?? null, items: template.items });
    assert.ok(url.length < 700, `${template.id}: link ${url.length}`);
    const back = readBlueprintHash(new URL(url).hash);
    assert.equal(back.name, template.name);
    assert.equal(back.author, "بكور");
    assert.equal(back.day, template.day ?? null);
    assert.deepEqual(back.items, template.items, `${template.id} survives the link unchanged (values within limits)`);
    for (const item of template.items) {
      assert.ok(ANCHOR_ORDER.includes(item.anchor) && item.anchor !== "flexible", `${template.id}: «${item.title}» follows a prayer`);
      assert.ok(item.minimum <= item.minutes);
    }
    const habitTasks = buildHabitTasks(previewHabits(template.items, "ar"), [], date, "ar");
    const plan = buildDayPath({ tasks: habitTasks, timings: fixtureTimings, date, language: "ar", dayStart: "04:00", dayEnd: "23:00" });
    const preview = forkPreview(template.items, { plan, existingHabits: [], isDuplicate: taskDuplicatesHabit });
    assert.deepEqual(preview.filter((p) => p.status === "outside").map((p) => p.title), [], `${template.id}: everything fits an empty day`);
  }
});

test("a whole week in one link: each item keeps its days; old links still read the same", async () => {
  const { daysMask, maskDays, itemsOnDay, isWeekBlueprint, habitItems } = await import("../src/lib/blueprint.js");
  assert.equal(daysMask([0, 2]), 5);
  assert.deepEqual(maskDays(5), [0, 2]);
  const week = [
    { title: "ورد", minutes: 15, anchor: "after_fajr", category: "worship", minimum: 5 },
    { title: "نادي", minutes: 60, anchor: "after_asr", category: "health", minimum: 20, days: [0, 2, 4] },
    { title: "درس", minutes: 45, anchor: "after_maghrib", category: "knowledge", minimum: 5, days: [1] },
  ];
  const url = blueprintUrl("https://bakoor.example", { name: "أسبوعي", items: week });
  const back = readBlueprintHash(new URL(url).hash);
  assert.deepEqual(back.items, week);
  assert.equal(isWeekBlueprint(back.items), true);
  assert.deepEqual(itemsOnDay(back.items, 0).map((i) => i.title), ["ورد", "نادي"]);
  assert.deepEqual(itemsOnDay(back.items, 1).map((i) => i.title), ["ورد", "درس"]);
  assert.equal(suggestedName(back.items, "ar"), "روتيني الأسبوعي");
  assert.equal(isWeekBlueprint(routine), false, "a one-day template stays one");
  const shared = habitItems([
    { id: "a", title: "ورد", preferred_anchor: "after_fajr", duration_minutes: 15, repeat_days: [0, 1, 2, 3, 4, 5, 6] },
    { id: "b", title: "نادي", preferred_anchor: "after_asr", duration_minutes: 60, repeat_days: [0, 2] },
  ]);
  assert.equal("days" in shared[0], false, "every day needs no days");
  assert.deepEqual(shared[1].days, [0, 2]);
  assert.equal("days" in habitItems([{ id: "b", title: "نادي", preferred_anchor: "after_asr", repeat_days: [0, 2] }], 0)[0], false, "one weekday's routine carries no days");
});
