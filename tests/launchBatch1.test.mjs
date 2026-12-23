import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEMO_STATE_KEY, carryCount, carryFlagKey, demoCarryOver, findInAccount, readCarryFlag, readDemoState, relinkBlock, writeCarryFlag } from "../src/lib/demoCarry.js";

// Launch batch 1 (2026-12-02): the demo's own work follows the visitor into
// their account; «احذف حسابي» asks for deletion inside the app.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const memory = (seed = {}) => { const data = new Map(Object.entries(seed)); return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }; };
const TODAY = "2026-12-02";
const state = {
  habits: [
    { id: "habit-quran", title: "ورد قرآني", amount: 20, unit: "minutes", minimum_amount: 5, minimum_unit: "minutes", active: true }, // a sample: never carried
    { id: "u-h1", title: "مشي 10 دقائق", amount: 10, unit: "minutes", minimum_amount: 2, minimum_unit: "minutes", preferred_anchor: "after_asr", active: true, completed_today: true, completion_count: 4, created_date: "2026-12-01T10:00:00Z" },
    { id: "u-h2", title: "عادة متوقفة", amount: 5, unit: "minutes", minimum_amount: 1, minimum_unit: "minutes", active: false },
  ],
  tasks: [
    { id: "task-gym", title: "الذهاب إلى النادي", scheduled_date: TODAY }, // a sample
    { id: "u-t1", title: "جلسة عمل عميقة", status: "planned", scheduled_date: TODAY, duration_minutes: 90, actual_minutes: 30 },
    { id: "u-t2", title: "مهمة أمس", status: "planned", scheduled_date: "2026-12-01" },
    { id: "u-t3", title: "مهمة منتهية", status: "completed", scheduled_date: TODAY },
    { id: "u-t4", title: "بلا تاريخ", status: "deferred" },
  ],
  blocks: [
    { id: "block-breakfast", title: "إعداد الفطور", start_time: "07:00", end_time: "07:45", scheduled_date: TODAY, generated_by: "user" }, // a sample
    { id: "u-b1", title: "مكالمة", start_time: "10:00", end_time: "10:30", scheduled_date: TODAY, generated_by: "user", linked_task_id: "u-t1", linked_task_title: "جلسة عمل عميقة", relative_offset_minutes: 60 },
    { id: "u-b2", title: "مولَّد", start_time: "11:00", end_time: "11:30", scheduled_date: TODAY, generated_by: "planner", source_task_id: "u-t1" },
    { id: "u-b3", title: "أمس", start_time: "09:00", end_time: "09:30", scheduled_date: "2026-12-01", generated_by: "user" },
    { id: "u-b4", title: "الغداء", start_time: "13:00", end_time: "13:45", scheduled_date: "2026-11-20", generated_by: "user", repeat_days: [0, 1, 2, 3, 4] },
  ],
};

test("only what the visitor made, still ahead, and not already in the account", () => {
  const offer = demoCarryOver(state, { today: TODAY });
  assert.deepEqual(offer.habits.map((item) => item.from), ["u-h1"], "no sample, no stopped habit");
  assert.deepEqual(offer.tasks.map((item) => item.from), ["u-t1", "u-t4"], "no sample, no past, no completed");
  assert.deepEqual(offer.blocks.map((item) => item.from), ["u-b1", "u-b4"], "their own blocks, today on or repeating; not the planner's");
  assert.equal(carryCount(offer), 5);
  const habit = offer.habits[0].record;
  assert.equal(habit.id, undefined);
  assert.equal(habit.created_date, undefined);
  assert.equal(habit.completed_today, false, "the demo's counters do not travel");
  assert.equal(habit.completion_count, 0);
  assert.equal(habit.preferred_anchor, "after_asr");
  assert.equal(offer.tasks[0].record.actual_minutes, undefined);
  assert.equal(offer.tasks[1].record.status, "planned", "a deferred task arrives planned");
  const account = { habits: [{ id: "a1", title: "  مشي 10   دقائق " }], tasks: [{ id: "a2", title: "جلسة عمل عميقة", scheduled_date: TODAY }], blocks: [] };
  const again = demoCarryOver(state, { today: TODAY, account });
  assert.deepEqual([again.habits.length, again.tasks.length], [0, 1], "already in the account: skipped");
  assert.equal(findInAccount("task", { title: "جلسة عمل عميقة", scheduled_date: TODAY }, account)?.id, "a2");
  assert.equal(carryCount(demoCarryOver(null, { today: TODAY })), 0);
  assert.equal(carryCount(demoCarryOver({ habits: [{ id: "x", title: "  " }] }, { today: TODAY })), 0, "a nameless item is not offered");
});

test("a block linked to a carried task follows it; a link to anything else is dropped", () => {
  const block = demoCarryOver(state, { today: TODAY }).blocks[0].record;
  assert.equal(relinkBlock(block, new Map([["u-t1", "acc-9"]])).linked_task_id, "acc-9");
  const loose = relinkBlock(block, new Map());
  assert.equal("linked_task_id" in loose || "linked_task_title" in loose || "relative_offset_minutes" in loose, false);
  assert.equal(relinkBlock({ title: "x" }, new Map()).title, "x");
});

test("asked once per account; carried means the demo starts fresh", () => {
  const store = memory({ [DEMO_STATE_KEY]: JSON.stringify(state) });
  assert.equal(readDemoState(store).habits.length, 3);
  assert.equal(readDemoState(memory({ [DEMO_STATE_KEY]: "{broken" })), null);
  assert.equal(readCarryFlag(store, "u1"), "");
  writeCarryFlag(store, "u1", "declined");
  assert.equal(readCarryFlag(store, "u1"), "declined");
  assert.ok(store.data.has(DEMO_STATE_KEY), "declined: the demo keeps its work");
  assert.equal(readCarryFlag(store, "u2"), "", "another account is asked on its own");
  writeCarryFlag(store, "u2", "done");
  assert.equal(store.data.get(carryFlagKey("u2")), "done");
  assert.ok(!store.data.has(DEMO_STATE_KEY), "carried: the demo starts fresh");
});

test("the app offers it after sign-in, never in the demo, and carries habits, then tasks, then blocks", () => {
  const app = read("src/App.jsx");
  assert.match(app, /if \(isDemo \|\| !user\?\.id \|\| !dataReady \|\| offlineSince\) return;\r?\n\s*const store = deviceStorage\(\);\r?\n\s*if \(readCarryFlag\(store, user\.id\)\) return;/);
  assert.match(app, /\[\["habit", offer\.habits\], \["task", offer\.tasks\], \["block", offer\.blocks\]\]/);
  assert.match(app, /findInAccount\(type, payload, dataRef\.current\) \|\| await addRecord\(type, payload\)/, "a retry never doubles");
});

test("«احذف حسابي»: an account only, behind «أفهم أن الحذف نهائي»; the function deletes, the request is the fallback", async () => {
  const settings = read("src/components/SettingsView.jsx");
  assert.match(settings, /\{!isDemo && onSendFeedback && <button type="button" className="settings-link settings-delete-account"/);
  const sheet = read("src/components/AccountDeleteSheet.jsx");
  assert.match(sheet, /disabled=\{!understood \|\| sending\}/);
  assert.match(sheet, /screen: ACCOUNT_DELETE_SCREEN/);
  assert.doesNotMatch(sheet, /\.delete\(|entities\./, "the sheet deletes nothing itself: the function does (tests/deleteAccountFunction.test.mjs)");
  const i18n = read("src/lib/i18n.js");
  for (const name of ["demoCarryTitle", "demoCarryLead", "demoCarryAccept", "demoCarryDecline", "demoCarryError", "demoCarryOffline", "deleteOpen", "deleteBody", "deleteUnderstood", "deleteSend", "deleteSentBody", "deleteRequestMessage"]) assert.equal((i18n.match(new RegExp(`\\b${name}:`, "g")) || []).length, 2, name);
  assert.equal((i18n.match(/\blistComma:/g) || []).length, 2, "no duplicate key");
  const page = read("public/privacy.html");
  assert.match(page, /من «حسابي» ثم «احذف حسابي»/);
  assert.match(page, /Account → "Delete my account"/);
  assert.match(page, /آخر تحديث: 23 ديسمبر 2026/);
  assert.match(page, /Last updated: 23 December 2026/);
});
