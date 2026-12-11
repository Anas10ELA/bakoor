// Post-beta batch 4 (2026-12-11): the habit loop for a habit to break, after
// «العادات الذرية» and «قوة العادات». Offline: fixed lists and counting.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const kinds = await import("../src/lib/habitKinds.js");
const { APPWRITE_TABLES } = await import("../src/lib/appwriteRows.js");
const { t } = await import("../src/lib/i18n.js");

const today = "2026-12-11";
const habit = (plan = {}, extra = {}) => ({ id: "scroll", title: "التصفح قبل النوم", habit_type: "break", category: "personal", created_date: "2026-11-01T10:00:00Z", break_plan: kinds.breakPlanText(plan), ...extra });

test("the plan is kept in one column, and anything unknown is dropped", () => {
  const text = kinds.breakPlanText({ reward: "stress", when: "after_isha", instead: "wudu", friction: "phone_away" });
  assert.equal(text, "reward:stress|when:after_isha|instead:wudu|friction:phone_away");
  assert.deepEqual(kinds.readBreakPlan({ break_plan: text }), { reward: "stress", when: "after_isha", instead: "wudu", friction: "phone_away" });
  assert.equal(kinds.breakPlanText({ reward: "money", instead: "smoke" }), "");
  assert.deepEqual(kinds.readBreakPlan({}), { reward: null, when: null, instead: null, friction: null });
  assert.ok(text.length <= 255);
});

test("the form asks what the habit gives, and its record fits the Habit table", () => {
  assert.deepEqual(kinds.breakHabitFields({ title: "التصفح" }, { requireReward: true }), { error: "breakRewardError" });
  const { fields } = kinds.breakHabitFields({ title: "التصفح", reward: "boredom", when: "after_isha", instead: "read", friction: "log_out", why: "  أنام مبكراً " }, { requireReward: true });
  assert.equal(fields.break_plan, "reward:boredom|when:after_isha|instead:read|friction:log_out");
  assert.equal(fields.break_why, "أنام مبكراً");
  assert.equal(kinds.breakHabitFields({ title: "x", why: "ع".repeat(300) }).fields.break_why.length, 200);
  assert.deepEqual(Object.keys(fields).filter((key) => !APPWRITE_TABLES.Habit.columns.includes(key)), []);
});

test("the alternative follows the reward (keep the reward, change the routine)", () => {
  assert.deepEqual(kinds.insteadIdeas(habit({ reward: "stress" }), []), ["wudu", "breathe", "walk"]);
  assert.deepEqual(kinds.insteadIdeas(habit({ reward: "escape" }), []), ["start", "write", "leave"]);
  // The person's own plan comes first.
  assert.deepEqual(kinds.insteadIdeas(habit({ reward: "stress", instead: "call" }), []), ["call", "wudu", "breathe"]);
  // How they feel now outranks the plan's reward.
  assert.deepEqual(kinds.insteadIdeas(habit({ reward: "stress" }), [], { feel: "tired" }), ["rest", "water", "breathe"]);
});

test("Zayd learns: an idea after which the urge passed climbs, one before a slip falls", () => {
  const quit = habit({ reward: "stress" });
  let log = kinds.breakDayLog(quit, "2026-12-09", null, { won: "walk" });
  log = kinds.breakDayLog(quit, "2026-12-09", log, { won: "walk" });
  const slip = kinds.breakDayLog(quit, "2026-12-10", null, { lost: "wudu" });
  assert.deepEqual(kinds.ideaScores(quit, [log, slip]), { walk: 4, wudu: -2 });
  // wudu (tried, then a slip) falls below every idea not tried yet.
  assert.deepEqual(kinds.insteadIdeas(quit, [log, slip]), ["walk", "breathe", "water"]);
});

test("one log a day: urges resisted, a slip, its cue, and undo", () => {
  const quit = habit({ reward: "boredom" });
  const urge = kinds.breakDayLog(quit, today, null, { won: "walk" });
  assert.equal(urge.actual_unit, "urge");
  assert.equal(urge.actual_amount, 1);
  assert.equal(urge.completed_target, true);
  assert.equal(kinds.isSlip(urge), false);
  const slipped = kinds.breakDayLog(quit, today, { ...urge, id: "log1" }, { slip: true });
  assert.equal(slipped.id, "log1");
  assert.equal(slipped.actual_unit, "slip");
  assert.equal(slipped.completed_target, false);
  const withCue = kinds.breakDayLog(quit, today, slipped, { when: "after_isha", where: "bed", feel: "tired", instead: "rest" });
  assert.deepEqual(kinds.readDayNote(withCue.note), { when: "after_isha", where: "bed", feel: "tired", instead: "rest", won: ["walk"], lost: [] });
  // The batch 3 reader still reads it.
  assert.deepEqual(kinds.readSlipNote(withCue.note), { when: "after_isha", instead: "rest" });
  // Undo keeps the resisted urge; with none, nothing is left.
  assert.equal(kinds.breakDayLog(quit, today, withCue, { unslip: true }).actual_unit, "urge");
  assert.equal(kinds.breakDayLog(quit, today, kinds.slipPayload(quit, today), { unslip: true }), null);
  // The note stays within the column (500).
  let many = null;
  for (let i = 0; i < 40; i += 1) many = kinds.breakDayLog(quit, today, many, { won: "breathe", lost: "quran" });
  assert.ok(many.note.length <= 500);
});

test("the cue that keeps coming: time, place and feeling, twice or more", () => {
  const quit = habit();
  const logs = [
    kinds.breakDayLog(quit, "2026-12-05", null, { slip: true, when: "after_isha", where: "bed", feel: "tired" }),
    kinds.breakDayLog(quit, "2026-12-07", null, { won: "rest", when: "after_isha", where: "bed", feel: "bored" }),
  ];
  assert.deepEqual(kinds.usualCue(quit, logs), { when: "after_isha", where: "bed", feel: null });
});

test("the card's numbers: urges resisted, free days of the last 30, never slip twice", () => {
  const quit = habit();
  const logs = [
    kinds.breakDayLog(quit, "2026-12-10", null, { slip: true }),
    kinds.breakDayLog(quit, "2026-12-03", null, { won: "walk" }),
    kinds.breakDayLog(quit, "2026-12-04", null, { won: "wudu" }),
    kinds.breakDayLog(quit, "2026-10-01", null, { slip: true }),
  ];
  assert.deepEqual(kinds.breakStats(quit, logs, today), { resisted: 2, freeDays: 29, window: 30, missTwice: "yesterday" });
  const both = [...logs, kinds.breakDayLog(quit, today, null, { slip: true })];
  assert.equal(kinds.breakStats(quit, both, today).missTwice, "twice");
  // A habit begun three days ago counts three days.
  assert.equal(kinds.breakStats(habit({}, { created_date: "2026-12-09" }), [], today).window, 3);
});

test("counted in Arabic words, and every new line exists in both languages", () => {
  assert.deepEqual([1, 2, 3, 11].map((n) => kinds.timesLabel(n)), ["مرة واحدة", "مرتين", "3 مرات", "11 مرة"]);
  const keys = [
    ...kinds.BREAK_REWARDS.map((key) => `reward_${key}`), ...kinds.FRICTION_STEPS.map((key) => `friction_${key}`),
    ...kinds.URGE_PLACES.map((key) => `urgePlace_${key}`), ...kinds.URGE_FEELINGS.flatMap((key) => [`urgeFeel_${key}`, `urgeFeelLine_${key}`]),
    ...kinds.INSTEAD_IDEAS.flatMap((key) => [`instead_${key}`, `instead_${key}_tip`]),
    "breakRewardLabel", "breakRewardError", "breakPlanLine", "breakPlanLineAny", "urgeNow", "urgeTitle", "urgeAsk", "urgePassed", "urgeSlipped",
    "missTwice_today", "missTwice_yesterday", "missTwice_twice", "zaidPattern", "resistedLine", "freeOfWindow",
  ];
  for (const language of ["ar", "en"]) for (const key of keys) assert.notEqual(t(language, key), key, `${language}:${key}`);
  // Never shaming: no word of failure in the slip lines.
  for (const key of ["missTwice_today", "missTwice_yesterday", "missTwice_twice"]) assert.doesNotMatch(t("ar", key), /فشل|ضعيف|عار/);
});
