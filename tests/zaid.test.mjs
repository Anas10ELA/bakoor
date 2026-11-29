import test from "node:test";
import assert from "node:assert/strict";
import { ZAID_SCHEMA, countZaidTurn, draftReady, habitFromDraft, isBookingYes, mergeDraft, readZaidTurn, scriptedTurn, zaidContext, zaidOpening, zaidPrompt, zaidUsage } from "../src/lib/zaid.js";

const timings = { Fajr: "05:18", Dhuhr: "12:08", Asr: "15:16", Maghrib: "17:37", Isha: "19:07" };

test("context: the time between each prayer and the next, and the habits already there", () => {
  const context = zaidContext({ timings, habits: [{ title: "ورد", preferred_anchor: "after_fajr", duration_minutes: 15 }, { title: "متوقفة", active: false }] });
  assert.deepEqual(context.prayer_windows.find((w) => w.anchor === "after_asr"), { anchor: "after_asr", after: "15:16", until: "17:37", minutes: 141 });
  assert.equal(context.prayer_windows.at(-1).until, null);
  assert.deepEqual(context.existing_habits, [{ title: "ورد", anchor: "after_fajr", minutes: 15 }]);
  assert.equal(zaidContext({}).prayer_windows.length, 0, "no invented times without prayer data");
});

test("prompt: persona, context and only the recent conversation; never the person's e-mail", () => {
  const history = Array.from({ length: 30 }, (_, i) => ({ from: i % 2 ? "zaid" : "me", text: `m${i}` }));
  const prompt = zaidPrompt({ history, context: zaidContext({ timings }) });
  assert.match(prompt, /أنت «زيد»/);
  assert.match(prompt, /"after":"15:16"/);
  assert.equal(prompt.includes("m0"), false);
  assert.equal(prompt.includes("m29"), true);
  assert.doesNotMatch(prompt, /@/);
  assert.deepEqual(ZAID_SCHEMA.required, ["reply", "chips", "stage"]);
});

test("a model answer is made safe: short chips, known stage, merged draft, no booking by the model", () => {
  const turn = readZaidTurn({ reply: "  ما رأيك بعد العصر؟ ", chips: ["بعد العصر", "بعد العصر", "x".repeat(80), "", "a", "b", "c"], stage: "cue", draft: { title: "المشي", preferred_anchor: "after_asr", amount: "10", category: "sports" } }, { unit: "دقيقة" });
  assert.equal(turn.reply, "ما رأيك بعد العصر؟");
  assert.equal(turn.chips.length, 4);
  assert.equal(turn.chips[1].length, 32);
  assert.deepEqual(turn.draft, { unit: "دقيقة", title: "المشي", preferred_anchor: "after_asr", amount: 10 });
  assert.equal(readZaidTurn({ reply: "حجزتها", chips: [], stage: "done", draft: { title: "مشي", preferred_anchor: "after_asr" } }).stage, "confirm", "only the app books");
  assert.equal(readZaidTurn({ reply: "أحجزها؟", chips: [], stage: "confirm", draft: { title: "مشي" } }).stage, "cue", "no summary without a prayer");
  assert.equal(readZaidTurn("not json"), null);
  assert.equal(readZaidTurn({ reply: "", chips: [] }), null);
  assert.equal(readZaidTurn('{"reply":"أهلاً","chips":["مشي"],"stage":"goal"}').reply, "أهلاً");
});

test("the habit booked from a draft fits the Habit entity", () => {
  const habit = habitFromDraft({ title: "المشي 10 دقائق", category: "health", amount: 10, unit: "دقيقة", duration_minutes: 10, preferred_anchor: "after_asr", identity: "أنت شخص يتحرك كل يوم", prep_step: "الحذاء عند الباب", reward_note: "كوب شاي" });
  assert.equal(habit.preferred_anchor, "after_asr");
  assert.equal(habit.duration_minutes, 10);
  assert.equal(habit.minimum_amount, 2);
  assert.equal(habit.minimum_duration_minutes, 5);
  assert.deepEqual(habit.repeat_days, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(habit.identity, "أنت شخص يتحرك كل يوم");
  const wild = habitFromDraft({ title: "x", amount: 99999, duration_minutes: 1, minimum_amount: 5000, preferred_anchor: "midnight", category: "?" , _goal: {} });
  assert.equal(wild.duration_minutes, 5);
  assert.ok(wild.minimum_amount <= wild.amount);
  assert.equal(wild.preferred_anchor, "flexible");
  assert.equal(wild.category, "personal");
  assert.equal("_goal" in wild, false);
  const pages = habitFromDraft({ title: "قراءة", amount: 5, unit: "صفحات", duration_minutes: 15, minimum_amount: 1, minimum_unit: "صفحة", preferred_anchor: "after_isha" });
  assert.deepEqual([pages.amount, pages.unit, pages.minimum_amount, pages.minimum_unit], [5, "صفحات", 1, "صفحة"]);
  assert.equal(draftReady({ title: "x" }), false);
  assert.equal(draftReady({ title: "x", preferred_anchor: "after_asr" }), true);
  assert.deepEqual(mergeDraft({ title: "a" }, { title: "" }), { title: "a" });
});

test("a typed yes books; anything else does not", () => {
  ["نعم", "نعم احجزها", "تمام", "yes", "OK"].forEach((m) => assert.equal(isBookingYes(m), true, m));
  ["لا", "عدّل الوقت", "بعد العصر", ""].forEach((m) => assert.equal(isBookingYes(m), false, m));
});

test("daily limit per device", () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  assert.equal(zaidUsage(storage, "2026-11-27"), 0);
  countZaidTurn(storage, "2026-11-27");
  assert.equal(countZaidTurn(storage, "2026-11-27"), 2);
  assert.equal(zaidUsage(storage, "2026-11-28"), 0, "a new day starts again");
});

test("the demo walks goal → cue → ease → reward → confirm and books a valid habit", () => {
  for (const language of ["ar", "en"]) {
    const open = zaidOpening(language);
    let turn = scriptedTurn({ stage: open.stage, draft: open.draft, message: open.chips[0], language });
    assert.equal(turn.stage, "cue");
    turn = scriptedTurn({ stage: turn.stage, draft: turn.draft, message: turn.chips[0], language });
    assert.equal(turn.stage, "ease");
    assert.equal(turn.draft.preferred_anchor, "after_asr");
    turn = scriptedTurn({ stage: turn.stage, draft: turn.draft, message: turn.chips[0], language });
    assert.equal(turn.stage, "reward");
    turn = scriptedTurn({ stage: turn.stage, draft: turn.draft, message: turn.chips[0], language });
    assert.equal(turn.stage, "confirm");
    assert.ok(draftReady(turn.draft));
    const changed = scriptedTurn({ stage: "confirm", draft: turn.draft, message: turn.chips[1], language });
    assert.equal(changed.stage, "cue");
    const back = scriptedTurn({ stage: "cue", draft: changed.draft, message: changed.chips[3], language });
    assert.equal(back.stage, "confirm", "changing the prayer returns to the summary");
    assert.equal(back.draft.preferred_anchor, "after_isha");
    const habit = habitFromDraft(back.draft, language);
    assert.equal(habit.preferred_anchor, "after_isha");
    assert.ok(habit.prep_step && habit.identity);
  }
});
