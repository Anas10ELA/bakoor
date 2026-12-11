// Post-beta batch 3 (2026-12-11): build and break habits.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const kinds = await import("../src/lib/habitKinds.js");
const { buildHabitTasks } = await import("../src/lib/dayPath.js");
const { APPWRITE_TABLES, toRow } = await import("../src/lib/appwriteRows.js");
const { t } = await import("../src/lib/i18n.js");

const today = "2026-12-11"; // a Friday
const build = { id: "read", title: "قراءة", category: "knowledge", amount: 10, unit: "pages", minimum_amount: 2, minimum_unit: "pages", duration_minutes: 20, minimum_duration_minutes: 5, preferred_anchor: "after_fajr", repeat_days: [0, 1, 2, 3, 4, 5, 6], active: true };
const done = (date, habit = build) => ({ habit_id: habit.id, log_date: date, actual_amount: habit.amount, actual_unit: habit.unit, completed_target: true });

test("a habit is build unless it says break", () => {
  assert.equal(kinds.habitType(build), "build");
  assert.equal(kinds.habitType({ habit_type: "break" }), "break");
  assert.equal(kinds.habitType({ habit_type: "something" }), "build");
  assert.deepEqual(kinds.buildHabits([build, { id: "x", habit_type: "break" }]).map((habit) => habit.id), ["read"]);
});

test("the streak counts due days done in a row; today not done yet keeps it", () => {
  const logs = ["2026-12-08", "2026-12-09", "2026-12-10"].map((date) => done(date));
  assert.equal(kinds.buildStreak(build, logs, today), 3);
  assert.equal(kinds.buildStreak(build, [...logs, done(today)], today), 4);
  // A missed day before today breaks it.
  assert.equal(kinds.buildStreak(build, [done("2026-12-08"), done("2026-12-10")], today), 1);
  // Days it is not due are skipped: Saturday and Sunday off.
  const weekdays = { ...build, repeat_days: [1, 2, 3, 4, 5] };
  assert.equal(kinds.buildStreak(weekdays, ["2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"].map((date) => done(date, weekdays)), today), 5);
  // A partial result is not a done day.
  assert.equal(kinds.buildStreak(build, [{ ...done("2026-12-10"), actual_amount: 1, completed_target: false }], today), 0);
});

const quit = { id: "scroll", title: "التصفح قبل النوم", category: "personal", habit_type: "break", created_date: "2026-11-20T10:00:00.000Z" };

test("days free from the start or the last slip; the best run is kept", () => {
  assert.deepEqual(kinds.daysFree(quit, [], today), { current: 21, best: 21, slippedToday: false, slips: 0 });
  const slips = [kinds.slipPayload(quit, "2026-12-01"), kinds.slipPayload(quit, "2026-12-08")];
  assert.deepEqual(kinds.daysFree(quit, slips, today), { current: 3, best: 11, slippedToday: false, slips: 2 });
  const now = kinds.daysFree(quit, [...slips, kinds.slipPayload(quit, today)], today);
  assert.equal(now.current, 0);
  assert.equal(now.slippedToday, true);
  // Another habit's logs and build results are not slips.
  assert.equal(kinds.daysFree(quit, [done("2026-12-10"), { ...kinds.slipPayload(build, "2026-12-10") }], today).current, 21);
});

test("a slip is a HabitLog of the day: the time of the urge and the idea chosen", () => {
  const payload = kinds.slipPayload(quit, today, { when: "after_isha", instead: "walk" });
  assert.deepEqual(payload, { habit_id: "scroll", log_date: today, actual_amount: 1, actual_unit: "slip", actual_duration_minutes: 0, completed_target: false, used_minimum: false, note: "when:after_isha|instead:walk" });
  assert.deepEqual(kinds.readSlipNote(payload.note), { when: "after_isha", instead: "walk" });
  // Only known values are written or read back.
  assert.equal(kinds.slipNote({ when: "noon", instead: "smoke" }), "");
  assert.deepEqual(kinds.readSlipNote("when:x|instead:y"), { when: null, instead: null });
  assert.ok(toRow("HabitLog", payload).note.length <= 500);
});

test("«زيد»: three ideas, the one chosen last time first, then the urge's time", () => {
  assert.deepEqual(kinds.insteadIdeas(quit, [], null), ["leave", "walk", "wudu"]);
  assert.deepEqual(kinds.insteadIdeas(quit, [], "after_maghrib"), ["call", "leave", "walk"]);
  const logs = [kinds.slipPayload(quit, "2026-12-05", { when: "after_isha", instead: "water" }), kinds.slipPayload(quit, "2026-12-08", { when: "after_isha" })];
  assert.equal(kinds.usualUrgeTime(quit, logs), "after_isha");
  assert.deepEqual(kinds.insteadIdeas(quit, logs, null), ["water", "wudu", "leave"]);
  // Every idea has words in both languages.
  for (const idea of kinds.INSTEAD_IDEAS) {
    for (const language of ["ar", "en"]) {
      assert.notEqual(t(language, `instead_${idea}`), `instead_${idea}`);
      assert.notEqual(t(language, `instead_${idea}_tip`), `instead_${idea}_tip`);
    }
  }
  for (const when of kinds.URGE_TIMES) assert.notEqual(t("ar", `habitAnchor_${when}`), `habitAnchor_${when}`);
});

test("a break habit is never booked, and its record fits the Habit table", () => {
  const { fields } = kinds.breakHabitFields({ title: "  التصفح قبل النوم ", category: "personal" });
  assert.equal(fields.title, "التصفح قبل النوم");
  assert.equal(fields.habit_type, "break");
  assert.ok(APPWRITE_TABLES.Habit.columns.includes("habit_type"));
  assert.deepEqual(Object.keys(fields).filter((key) => !APPWRITE_TABLES.Habit.columns.includes(key)), []);
  assert.deepEqual(kinds.breakHabitFields({ title: " " }), { error: "habitFormError" });
  const tasks = buildHabitTasks([build, { ...quit, ...fields, id: "scroll" }], [], today, "ar");
  assert.deepEqual(tasks.map((task) => task.sourceHabitId || task.habit_id || task.id).filter((id) => String(id).includes("scroll")), []);
  assert.equal(tasks.length, 1);
  // A build habit sends no habit_type, so the table works before the column exists.
  assert.equal("habit_type" in toRow("Habit", build), false);
});

test("sixty days of history, oldest first", () => {
  const dates = kinds.historyDates(today, 60);
  assert.equal(dates.length, 60);
  assert.equal(dates.at(-1), today);
  assert.equal(dates[0], "2026-10-13");
});

test("days in Arabic words, and English", () => {
  assert.deepEqual([0, 1, 2, 3, 10, 11, 100].map((n) => kinds.daysLabel(n, "ar")), ["0 يوماً", "يوم واحد", "يومان", "3 أيام", "10 أيام", "11 يوماً", "100 يوماً"]);
  assert.deepEqual([1, 2].map((n) => kinds.daysLabel(n, "en")), ["1 day", "2 days"]);
});

test("no app string is hidden by a website string of the same name", async () => {
  // Batch 1 hit «deleteTitle», batch 3 «zaidOffline»: every key is checked now.
  const { appCopy } = await import("../src/lib/appCopy.js");
  for (const language of ["ar", "en"]) {
    for (const [key, text] of Object.entries(appCopy[language])) {
      if (!/\{/.test(text)) assert.equal(t(language, key), text, `${language}:${key}`);
    }
  }
});
