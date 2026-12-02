import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { bookingAroundPrayers, buildDayPath, buildSacredBlocks } = await import("../src/lib/dayPath.js");
const { t } = await import("../src/lib/i18n.js");
const {
  DEFAULT_RULES, JUMUAH_LEADS, OFFSET_LIMIT, OFFSET_PRAYERS, PRAYER_RULES_KEY,
  applyOffsets, hasOffsets, isFriday, isRamadan, jumuahDay, normalizeRules, ramadanDay, readPrayerRules, shiftClock, writePrayerRules,
} = await import("../src/lib/prayerRules.js");

// Competitive batch C1 (2026-12-02), from the Fajr Calendar comparison: the
// person's mosque (minutes per adhan), Friday (Jumu'ah) and Ramadan (suhoor,
// iftar, taraweeh). Prayers keep their own times; only what surrounds them grows.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const memory = () => { const data = new Map(); return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), data }; };
const timings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "12:00", Asr: "15:20", Maghrib: "17:40", Isha: "19:00" };
const min = (clock) => { const [h, m] = clock.split(":").map(Number); return h * 60 + m; };
const WEDNESDAY = "2026-12-02";
const FRIDAY = "2026-12-04";
const RAMADAN_FIRST = "2027-02-08";
const RAMADAN_LAST = "2027-03-08";

test("rules: defaults, limits and broken input", () => {
  assert.deepEqual(normalizeRules(null), { offsets: { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0 }, jumuah: { enabled: true, lead: 30 }, ramadan: "auto" });
  assert.deepEqual(normalizeRules(DEFAULT_RULES), normalizeRules(undefined));
  const odd = normalizeRules({ offsets: { Fajr: 45, Dhuhr: -90, Asr: "7", Maghrib: 2.6, Isha: "x", Sunrise: 10 }, jumuah: { enabled: false, lead: 20 }, ramadan: "always" });
  assert.deepEqual(odd.offsets, { Fajr: OFFSET_LIMIT, Dhuhr: -OFFSET_LIMIT, Asr: 7, Maghrib: 3, Isha: 0 }, "clamped to ±30, rounded; only the five prayers");
  assert.deepEqual(odd.jumuah, { enabled: false, lead: 30 }, "a lead that is not offered falls back to 30");
  assert.equal(odd.ramadan, "auto");
  assert.equal(hasOffsets(normalizeRules(null)), false);
  assert.equal(hasOffsets(odd), true);
  assert.deepEqual(JUMUAH_LEADS, [0, 15, 30, 45, 60]);
});

test("rules: kept on the device, and a broken copy reads as nothing", () => {
  const store = memory();
  assert.equal(readPrayerRules(store), null);
  writePrayerRules(store, { offsets: { Isha: 15 }, jumuah: { enabled: false, lead: 0 }, ramadan: "off" });
  assert.deepEqual(readPrayerRules(store), { offsets: { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 15 }, jumuah: { enabled: false, lead: 0 }, ramadan: "off" });
  store.setItem(PRAYER_RULES_KEY, "{broken");
  assert.equal(readPrayerRules(store), null);
  assert.equal(readPrayerRules(null), null);
});

test("mosque minutes: each adhan moves by its own minutes, around midnight too", () => {
  assert.equal(shiftClock("05:00", 7), "05:07");
  assert.equal(shiftClock("05:00", -7), "04:53");
  assert.equal(shiftClock("23:50", 15), "00:05");
  assert.equal(shiftClock("00:05", -10), "23:55");
  assert.equal(shiftClock("05:00 (EET)", 3), "05:03", "the provider's zone suffix is read");
  assert.equal(shiftClock("", 5), "");
  const moved = applyOffsets(timings, { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 3, Isha: 15 });
  assert.deepEqual(moved, { ...timings, Maghrib: "17:43", Isha: "19:15" }, "Sunrise and the rest untouched");
  assert.equal(applyOffsets(timings, normalizeRules(null).offsets), timings, "no minutes: the same object (no new requests)");
  assert.equal(applyOffsets(null, { Fajr: 5 }), null);
  assert.deepEqual(OFFSET_PRAYERS, ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]);
});

test("calendar: Friday by date, Ramadan 1448 by Umm al-Qura (8 Feb – 8 Mar 2027)", () => {
  assert.equal(isFriday(FRIDAY), true);
  assert.equal(isFriday(WEDNESDAY), false);
  assert.equal(isFriday("not a date"), false);
  assert.equal(isRamadan(RAMADAN_FIRST), true);
  assert.equal(isRamadan(RAMADAN_LAST), true);
  assert.equal(isRamadan("2027-02-07"), false);
  assert.equal(isRamadan("2027-03-09"), false);
  assert.equal(isRamadan(WEDNESDAY), false);
  const rules = normalizeRules(null);
  assert.equal(jumuahDay(FRIDAY, rules), true);
  assert.equal(jumuahDay(FRIDAY, normalizeRules({ jumuah: { enabled: false } })), false);
  assert.equal(jumuahDay(FRIDAY, null), false, "no rules: Friday's Dhuhr like any day (old callers)");
  assert.equal(ramadanDay(RAMADAN_FIRST, rules), true);
  assert.equal(ramadanDay(RAMADAN_FIRST, normalizeRules({ ramadan: "off" })), false);
  assert.equal(ramadanDay(RAMADAN_FIRST, null), false);
});

test("Friday: Dhuhr becomes «صلاة الجمعة», from leaving until after the prayer; the adhan does not move", () => {
  const plain = buildSacredBlocks(timings, "ar", { date: WEDNESDAY, rules: normalizeRules(null) }).find((block) => block.id === "prayer-Dhuhr");
  assert.equal(plain.jumuah, undefined);
  const friday = buildSacredBlocks(timings, "ar", { date: FRIDAY, rules: normalizeRules(null) }).find((block) => block.id === "prayer-Dhuhr");
  assert.equal(friday.title, "صلاة الجمعة");
  assert.equal(friday.subtitle, "الذهاب قبل الأذان بـ 30 د، والخطبة والصلاة");
  assert.deepEqual([friday.start, friday.end, friday.kind, friday.jumuah], [min("11:30"), min("12:45"), "prayer", true]);
  const atAdhan = buildSacredBlocks(timings, "en", { date: FRIDAY, rules: normalizeRules({ jumuah: { lead: 0 } }) }).find((block) => block.id === "prayer-Dhuhr");
  assert.deepEqual([atAdhan.title, atAdhan.subtitle, atAdhan.start, atAdhan.end], ["Jumu'ah Prayer", "The khutbah and the prayer", min("12:00"), min("12:45")]);
  const off = buildSacredBlocks(timings, "ar", { date: FRIDAY, rules: normalizeRules({ jumuah: { enabled: false } }) }).find((block) => block.id === "prayer-Dhuhr");
  assert.deepEqual([off.title, off.start, off.end], [plain.title, plain.start, plain.end]);
  // The day path: a task is not placed inside the Jumu'ah block.
  const day = buildDayPath({ tasks: [{ id: "read", title: "قراءة", duration_minutes: 60, scheduled_date: FRIDAY, status: "pending", priority: "important" }], timings, date: FRIDAY, today: FRIDAY, notBefore: min("11:00"), language: "ar", prayerRules: normalizeRules(null) });
  const jumuah = day.sacred.find((block) => block.id === "prayer-Dhuhr");
  assert.equal(jumuah.title, "صلاة الجمعة");
  const placed = day.schedule.filter((item) => item.kind === "task");
  assert.equal(placed.length, 1, "the task is placed");
  for (const block of placed) assert.ok(block.end <= jumuah.start || block.start >= jumuah.end, `${block.title} ${block.start}–${block.end} clear of Jumu'ah`);
});

test("Friday booking: «حجز وقت بنفسي» is cut around Jumu'ah, not the ordinary Dhuhr", () => {
  const rules = normalizeRules(null);
  const friday = bookingAroundPrayers(min("11:00"), min("13:00"), timings, "ar", { date: FRIDAY, rules });
  assert.equal(friday.prayers[0].title, "صلاة الجمعة");
  assert.deepEqual(friday.pieces, [{ start: min("11:00"), end: min("11:30") }, { start: min("12:45"), end: min("13:00") }]);
  const inside = bookingAroundPrayers(min("11:40"), min("12:30"), timings, "ar", { date: FRIDAY, rules });
  assert.deepEqual(inside.pieces, [], "inside Jumu'ah: nothing left, refused");
  const wednesday = bookingAroundPrayers(min("11:40"), min("12:30"), timings, "ar", { date: WEDNESDAY, rules });
  assert.ok(wednesday.pieces.length > 0, "an ordinary Dhuhr leaves room");
});

test("Ramadan: suhoor before the imsak, iftar after Maghrib, taraweeh after Isha; prayers keep their times", () => {
  const rules = normalizeRules(null);
  const blocks = buildSacredBlocks(timings, "ar", { date: RAMADAN_FIRST, rules });
  const byId = Object.fromEntries(blocks.map((block) => [block.id, block]));
  const maghrib = byId["prayer-Maghrib"];
  const isha = byId["prayer-Isha"];
  assert.deepEqual([byId["prayer-Fajr"].start, maghrib.start, isha.start], [min("05:00"), min("17:40"), min("19:00")]);
  assert.deepEqual([byId["ramadan-suhoor"].title, byId["ramadan-suhoor"].start, byId["ramadan-suhoor"].end], ["السحور", min("04:20"), min("04:50")]);
  assert.deepEqual([byId["ramadan-iftar"].title, byId["ramadan-iftar"].start, byId["ramadan-iftar"].end], ["الإفطار", maghrib.end, Math.min(maghrib.end + 30, isha.start)]);
  assert.deepEqual([byId["ramadan-taraweeh"].title, byId["ramadan-taraweeh"].start, byId["ramadan-taraweeh"].end], ["التراويح", isha.end, isha.end + 60]);
  for (const id of ["ramadan-suhoor", "ramadan-iftar", "ramadan-taraweeh"]) {
    assert.deepEqual([byId[id].kind, byId[id].locked, byId[id].color, byId[id].ramadan], ["adhkar", true, "worship", true], id);
  }
  // Iftar stops at Isha when Maghrib and Isha are close.
  const close = buildSacredBlocks({ ...timings, Isha: "18:30" }, "ar", { date: RAMADAN_FIRST, rules });
  const closeIftar = close.find((block) => block.id === "ramadan-iftar");
  assert.equal(closeIftar.end, close.find((block) => block.id === "prayer-Isha").start);
  // Outside Ramadan, or with Ramadan mode off: none of them.
  assert.equal(buildSacredBlocks(timings, "ar", { date: "2027-03-09", rules }).some((block) => block.ramadan), false);
  assert.equal(buildSacredBlocks(timings, "ar", { date: RAMADAN_FIRST, rules: normalizeRules({ ramadan: "off" }) }).some((block) => block.ramadan), false);
  // A Friday in Ramadan has both.
  const both = buildSacredBlocks(timings, "en", { date: "2027-02-12", rules });
  assert.equal(both.find((block) => block.id === "prayer-Dhuhr").title, "Jumu'ah Prayer");
  assert.deepEqual(both.filter((block) => block.ramadan).map((block) => block.title), ["Suhoor", "Iftar", "Taraweeh"]);
});

test("the old call (no date, no rules) builds exactly the same day as before", () => {
  const before = buildSacredBlocks(timings, "ar");
  assert.deepEqual(buildSacredBlocks(timings, "ar", { date: FRIDAY, rules: null }), before);
  assert.equal(before.some((block) => block.jumuah || block.ramadan), false);
});

test("wiring: the three prayer-time requests, the day, the composer, Settings, the sleep helper and the account field", () => {
  const dashboard = read("src/components/Dashboard.jsx");
  assert.equal((dashboard.match(/usePrayerTimes\(\{[^\n]*offsets: prayerRules\.offsets \}\)/g) || []).length, 3, "today, tomorrow and the other day");
  assert.match(dashboard, /prayerRules,\r?\n  \}\), \[prayerRules,/, "the day's variants rebuild when the rules change");
  assert.equal((dashboard.match(/bookingAroundPrayers\([^\n]*\{ date: targetDate, rules: prayerRules \}\)/g) || []).length, 2, "the note and the booking agree on Friday");
  assert.equal((dashboard.match(/onPrayerRulesChange=\{changePrayerRules\}/g) || []).length, 2, "both Settings screens");
  assert.match(dashboard, /savePreference\(\{ prayer_rules: rules \}\)[^\n]*\r?\n\s*catch \{ setMessage\(t\(language, "prayerRulesLocalOnly"\)\); \}/, "the account field may not exist yet: the device keeps it and says so");
  assert.match(read("src/components/SleepCalculator.jsx"), /usePrayerTimes\(\{ \.\.\.location, date: todayDate, offsets \}\)/);
  assert.match(read("src/hooks/usePrayerTimes.js"), /applyOffsets\(rawTimings, offsets\)/);
  const settings = read("src/components/SettingsView.jsx");
  for (const key of ["offsetsLabel", "jumuahLabel", "jumuahLeadLabel", "ramadanLabel"]) assert.match(settings, new RegExp(`t\\(language, "${key}"\\)`));
  const schema = JSON.parse(read("base44/entities/user-preference.jsonc"));
  const field = schema.properties.prayer_rules;
  assert.equal(field.type, "object");
  assert.deepEqual(field.properties.jumuah.properties.lead.enum, JUMUAH_LEADS);
  for (const key of OFFSET_PRAYERS) assert.deepEqual([field.properties.offsets.properties[key].minimum, field.properties.offsets.properties[key].maximum], [-OFFSET_LIMIT, OFFSET_LIMIT]);
  assert.deepEqual(field.properties.ramadan.enum, ["auto", "off"]);
});

test("words: every new string in Arabic and English", () => {
  const keys = ["offsetsLabel", "offsetsNone", "offsetsTitle", "offsetsLead", "offsetsReset", "offsetEarlier", "offsetLater", "offsetUnit", "jumuahLabel", "jumuahHintLead", "jumuahHintAdhan", "jumuahHintOff", "jumuahLeadLabel", "jumuahLeadMinutes", "jumuahLeadAtAdhan", "jumuahTitle", "jumuahSubtitleLead", "jumuahSubtitle", "ramadanLabel", "ramadanHint", "ramadanAuto", "ramadanOff", "suhoorTitle", "suhoorSubtitle", "iftarTitle", "iftarSubtitle", "taraweehTitle", "taraweehSubtitle", "prayerRulesLocalOnly"];
  for (const key of keys) {
    const ar = t("ar", key, { lead: 30, prayer: "الفجر" });
    const en = t("en", key, { lead: 30, prayer: "Fajr" });
    assert.ok(ar && ar !== key && /[؀-ۿ]/.test(ar), `ar ${key}`);
    assert.ok(en && en !== key && !/[؀-ۿ]/.test(en), `en ${key}`);
  }
  assert.equal(t("ar", "offsetEarlier", { prayer: "العشاء" }), "العشاء أبكر بدقيقة");
});
