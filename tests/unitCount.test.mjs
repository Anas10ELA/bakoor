// Amounts counted as Arabic counts (2026-12-11): «5 دقائق», «صفحتان», not «5 دقيقة».
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { amountWithUnit } = await import("../src/lib/unitCount.js");
const { buildHabitTasks } = await import("../src/lib/dayPath.js");
const { t } = await import("../src/lib/i18n.js");

test("Arabic: one, two, three to ten, eleven and on, and the hundreds", () => {
  const pages = [1, 2, 3, 10, 11, 30, 99, 100, 103, 111].map((n) => amountWithUnit(n, "pages"));
  assert.deepEqual(pages, ["صفحة واحدة", "صفحتان", "3 صفحات", "10 صفحات", "11 صفحة", "30 صفحة", "99 صفحة", "100 صفحة", "103 صفحات", "111 صفحة"]);
  assert.deepEqual([1, 2, 5, 30].map((n) => amountWithUnit(n, "minutes")), ["دقيقة واحدة", "دقيقتان", "5 دقائق", "30 دقيقة"]);
  assert.deepEqual([1, 2, 4, 12].map((n) => amountWithUnit(n, "hizb")), ["حزب واحد", "حزبان", "4 أحزاب", "12 حزباً"]);
  assert.deepEqual([2, 4, 11].map((n) => amountWithUnit(n, "rakahs")), ["ركعتان", "4 ركعات", "11 ركعة"]);
  assert.deepEqual([3, 15].map((n) => amountWithUnit(n, "repetitions")), ["3 تكرارات", "15 تكراراً"]);
  assert.deepEqual([1, 2.5, 5].map((n) => amountWithUnit(n, "kilometers")), ["1 كم", "2.5 كم", "5 كم"]);
  assert.equal(amountWithUnit(0, "pages"), "0 صفحة");
});

test("older word units are counted in Arabic; any other word stays as written", () => {
  assert.equal(amountWithUnit(5, "دقيقة"), "5 دقائق");
  assert.equal(amountWithUnit(10, "صفحات"), "10 صفحات");
  assert.equal(amountWithUnit(3, "جولة"), "3 جولة");
  assert.equal(amountWithUnit(10, "صفحات", "en"), "10 صفحات");
});

test("English: singular for one, the plural otherwise", () => {
  assert.deepEqual([1, 10].map((n) => amountWithUnit(n, "pages", "en")), ["1 page", "10 pages"]);
  assert.equal(amountWithUnit(20, "minutes", "en"), "20 min");
});

test("the day's habit task is counted too, title and minimum", () => {
  const habit = { id: "walk", title: "المشي", amount: 20, unit: "minutes", minimum_amount: 5, repeat_days: [0, 1, 2, 3, 4, 5, 6] };
  const [task] = buildHabitTasks([habit], [], "2026-12-11", "ar");
  assert.match(task.title, /· 20 دقيقة$/);
  assert.equal(task.minimum_version, "الوصول إلى 5 دقائق");
  for (const key of ["habitLoggedAmount", "habitMinimumReach", "habitResultTargetAmount", "quickMinimumAmount"]) {
    for (const language of ["ar", "en"]) assert.notEqual(t(language, key), key);
  }
});
