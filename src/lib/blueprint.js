// «قوالب بكور» (inspired by Hevy's shared routines): a person turns their
// day's routine into a link; a friend opens it and adds it to their own day
// in one tap. The routine travels inside the link (after "#", which never
// reaches a server), so nothing is stored for it and it works before sign-in.
// Every item becomes a Habit tied to a prayer, so it lands in the friend's
// day by their own city's prayer times.

import { STARTER_AUTHOR, STARTER_TEMPLATES } from "./starterTemplates.js";

export const BLUEPRINT_VERSION = 1;
export const BLUEPRINT_MAX_ITEMS = 12;
export const BLUEPRINT_TITLE_MAX = 40;
export const BLUEPRINT_NAME_MAX = 48;
export const BLUEPRINT_AUTHOR_MAX = 32;
export const BLUEPRINT_PENDING_KEY = "bakoor-blueprint-pending-v1";

// One letter per anchor keeps links short.
const ANCHOR_CODE = { after_fajr: "F", morning: "S", after_dhuhr: "D", after_asr: "A", after_maghrib: "M", after_isha: "I", flexible: "O" };
const CODE_ANCHOR = Object.fromEntries(Object.entries(ANCHOR_CODE).map(([anchor, code]) => [code, anchor]));
const CATEGORY_CODE = { worship: "w", health: "h", knowledge: "k", family: "f", personal: "p" };
const CODE_CATEGORY = Object.fromEntries(Object.entries(CATEGORY_CODE).map(([category, code]) => [code, category]));
export const ANCHOR_ORDER = ["after_fajr", "morning", "after_dhuhr", "after_asr", "after_maghrib", "after_isha", "flexible"];

export const WEEKDAY_NAMES = {
  ar: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
// 0 = Sunday, as in Habit.repeat_days.
export function weekdayOf(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  return new Date(year, month - 1, day, 12).getDay();
}
export function addDays(date, count) {
  const [year, month, day] = String(date).split("-").map(Number);
  const next = new Date(year, month - 1, day + count, 12);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}
// A set of weekdays as one small number (bit 0 = Sunday), to keep links short.
export function daysMask(days) {
  return [...new Set((days || []).map(Number))].filter((day) => day >= 0 && day <= 6).reduce((mask, day) => mask | (1 << day), 0);
}
export function maskDays(mask) {
  return ALL_DAYS.filter((day) => (Number(mask) >> day) & 1);
}
// An item's own weekdays, or null for every day.
export function itemDays(item) {
  const days = Array.isArray(item?.days) ? [...new Set(item.days.map(Number))].filter((day) => day >= 0 && day <= 6).sort() : null;
  return days && days.length && days.length < 7 ? days : null;
}
export function itemsOnDay(items, day) {
  return items.filter((item) => !itemDays(item) || itemDays(item).includes(day));
}
// A week template: items differ by day («روتيني الأسبوعي»).
export function isWeekBlueprint(items = []) {
  return items.some((item) => itemDays(item));
}

// The first date from `from` (included) that falls on one of `days`.
export function nextDateOn(from, days) {
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(from, offset);
    if (days.includes(weekdayOf(date))) return date;
  }
  return from;
}

const clean = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const minutes = (value, low, high, fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
};

// Task categories (the planner's) to habit categories (the entity's).
export function habitCategory(category) {
  if (CATEGORY_CODE[category]) return category;
  if (category === "study" || category === "growth") return "knowledge";
  return "personal";
}

// Which prayer a moment of the day follows: the last prayer that started at
// or before it. Before Fajr has no anchor of its own (flexible).
export function anchorAt(minute, prayers) {
  const order = { Fajr: "after_fajr", Dhuhr: "after_dhuhr", Asr: "after_asr", Maghrib: "after_maghrib", Isha: "after_isha" };
  const previous = prayers.filter((p) => Number.isFinite(p.start) && p.start <= minute).sort((a, b) => b.start - a.start)[0];
  return previous ? order[previous.key] || "flexible" : "flexible";
}

// The items a person can share from their day: habits and tasks on the path
// (never prayers, adhkar, or personal reservations). Habits are on by
// default; one-off tasks are off (they may be private, «مكالمة طبيب»).
export function shareableItems(schedule = [], habits = []) {
  const prayers = schedule
    .filter((block) => block.kind === "prayer")
    .map((block) => ({ key: String(block.id || "").replace(/^prayer-/, "").replace(/-next$/, ""), start: block.start }));
  const seen = new Set();
  const items = [];
  for (const block of [...schedule].sort((a, b) => a.start - b.start)) {
    if (block.kind !== "task" || block.locked) continue;
    const habit = block.sourceHabitId ? habits.find((item) => item.id === block.sourceHabitId) : null;
    const key = habit ? `habit:${habit.id}` : `task:${block.sourceId || block.id}`;
    if (seen.has(key)) continue; // a task split into sessions is one item
    seen.add(key);
    const sessions = schedule.filter((other) => other.kind === "task" && (habit ? other.sourceHabitId === habit.id : (other.sourceId || other.id) === (block.sourceId || block.id)));
    const total = sessions.reduce((sum, other) => sum + (Number(other.duration) || 0), 0) || Number(block.duration) || 15;
    items.push({
      key,
      title: clean(habit?.title || block.title, BLUEPRINT_TITLE_MAX),
      minutes: minutes(habit?.duration_minutes ?? total, 5, 240, 15),
      anchor: habit?.preferred_anchor && habit.preferred_anchor !== "flexible" ? habit.preferred_anchor : anchorAt(block.start, prayers),
      category: habitCategory(habit?.category || block.category || (block.icon === "worship" ? "worship" : "personal")),
      minimum: minutes(habit?.minimum_duration_minutes ?? 5, 5, 120, 5),
      kind: habit ? "habit" : "task",
      on: Boolean(habit),
    });
  }
  return items;
}

// From the habits tab: the active habits, each with its own prayer.
// `day` (0–6) keeps only the habits of that weekday: «روتيني يوم الأحد».
export function habitItems(habits = [], day = null) {
  return habits
    .filter((habit) => habit.active !== false)
    .filter((habit) => day === null || !Array.isArray(habit.repeat_days) || !habit.repeat_days.length || habit.repeat_days.map(Number).includes(day))
    .map((habit) => ({
      key: `habit:${habit.id}`,
      title: clean(habit.title, BLUEPRINT_TITLE_MAX),
      minutes: minutes(habit.duration_minutes, 5, 240, 15),
      anchor: ANCHOR_ORDER.includes(habit.preferred_anchor) ? habit.preferred_anchor : "flexible",
      category: habitCategory(habit.category),
      minimum: minutes(habit.minimum_duration_minutes ?? 5, 5, 120, 5),
      // The whole week keeps each habit's days; one weekday's routine does not need them.
      ...(day === null && itemDays({ days: habit.repeat_days }) ? { days: itemDays({ days: habit.repeat_days }) } : {}),
      kind: "habit",
      on: true,
    }))
    .sort((a, b) => ANCHOR_ORDER.indexOf(a.anchor) - ANCHOR_ORDER.indexOf(b.anchor));
}

// --- The link -------------------------------------------------------------
// UTF-8 by hand where the engine has no TextEncoder/TextDecoder (the phone
// app's JavaScript engine may lack them); the result is the same bytes.
// (The text is JSON, which writes half an emoji as "\ud83c", so
// encodeURIComponent never meets one.)
const utf8Bytes = (text) => (typeof TextEncoder === "function"
  ? new TextEncoder().encode(text)
  : Uint8Array.from(encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), (char) => char.charCodeAt(0)));
const utf8Text = (bytes) => (typeof TextDecoder === "function"
  ? new TextDecoder().decode(bytes)
  : decodeURIComponent(Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, "0")}`).join("")));
function toBase64Url(text) {
  const bytes = utf8Bytes(text);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(text) {
  const padded = String(text).replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(String(text).length / 4) * 4, "=");
  const binary = atob(padded);
  return utf8Text(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export function normalizeBlueprint(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== BLUEPRINT_VERSION || !Array.isArray(raw.i)) return null;
  const items = raw.i.slice(0, BLUEPRINT_MAX_ITEMS).map((entry) => {
    if (!Array.isArray(entry)) return null;
    const [title, mins, anchorCode, categoryCode, minimum, mask] = entry;
    const name = clean(title, BLUEPRINT_TITLE_MAX);
    if (!name) return null;
    const duration = minutes(mins, 5, 240, 15);
    return {
      title: name,
      minutes: duration,
      anchor: CODE_ANCHOR[anchorCode] || "flexible",
      category: CODE_CATEGORY[categoryCode] || "personal",
      minimum: Math.min(duration, minutes(minimum, 5, 120, 5)),
      ...(Number.isInteger(mask) && itemDays({ days: maskDays(mask) }) ? { days: maskDays(mask) } : {}),
    };
  }).filter(Boolean);
  if (!items.length) return null;
  // The creator's display name (as Hevy shows «made by»); never an e-mail.
  const day = Number.isInteger(raw.d) && raw.d >= 0 && raw.d <= 6 ? raw.d : null;
  const name = clean(raw.n, BLUEPRINT_NAME_MAX);
  let author = clean(raw.a, BLUEPRINT_AUTHOR_MAX);
  if (author.includes("@")) author = "";
  // «صمّمه بكور» only on Bakoor's own templates, exactly as published
  // (AUDIT.md A-03): anyone can type that name into a link.
  if (isReservedAuthor(author) && !isOfficialBlueprint({ name, day, items })) author = "";
  return { name, author, day, language: raw.l === "en" ? "en" : "ar", items };
}

// The app's own name, in any spelling or spacing, belongs to it.
export function isReservedAuthor(author) {
  const plain = String(author || "").toLowerCase().replace(/[\u064B-\u065F\u0640\s._-]/g, "");
  return plain.includes("بكور") || plain.includes("bakoor");
}

// A link that is one of Bakoor's starter templates, unchanged.
export function isOfficialBlueprint({ name, day = null, items = [] }) {
  const shape = (list) => JSON.stringify(list.map((item) => [item.title, item.minutes, item.anchor, item.category, Math.min(item.minutes, item.minimum ?? 5), itemDays(item)]));
  return STARTER_TEMPLATES.some((template) => template.name === name && (template.day ?? null) === day && shape(template.items) === shape(items));
}

export function encodeBlueprint({ name = "", author = "", day = null, language = "ar", items = [] }) {
  const payload = {
    v: BLUEPRINT_VERSION,
    n: clean(name, BLUEPRINT_NAME_MAX),
    ...(clean(author, BLUEPRINT_AUTHOR_MAX) && !String(author).includes("@") ? { a: clean(author, BLUEPRINT_AUTHOR_MAX) } : {}),
    l: language === "en" ? "en" : "ar",
    ...(Number.isInteger(day) && day >= 0 && day <= 6 ? { d: day } : {}),
    i: items.slice(0, BLUEPRINT_MAX_ITEMS).map((item) => {
      const row = [clean(item.title, BLUEPRINT_TITLE_MAX), minutes(item.minutes, 5, 240, 15), ANCHOR_CODE[item.anchor] || "O", CATEGORY_CODE[habitCategory(item.category)] || "p"];
      const minimum = minutes(item.minimum, 5, 120, 5);
      const days = itemDays(item);
      if (days) return [...row, minimum, daysMask(days)];
      return minimum !== 5 ? [...row, minimum] : row;
    }).filter((row) => row[0]),
  };
  return toBase64Url(JSON.stringify(payload));
}

// Launch L2: one of Bakoor's own templates, read exactly as its link would be
// (so it shows «من بكور» and passes isOfficialBlueprint).
export function starterBlueprint(template) {
  if (!template) return null;
  return readBlueprintHash(`#bp=${encodeBlueprint({ name: template.name, author: STARTER_AUTHOR, day: template.day ?? null, items: template.items })}`);
}

export function blueprintUrl(origin, blueprint) {
  return `${String(origin).replace(/\/+$/, "")}/#bp=${encodeBlueprint(blueprint)}`;
}

// The blueprint in a location hash ("#bp=…"), or null for anything else.
export function readBlueprintHash(hash) {
  const match = /(?:^#|&)bp=([A-Za-z0-9_-]{8,6000})/.exec(String(hash || ""));
  if (!match) return null;
  try { return normalizeBlueprint(JSON.parse(fromBase64Url(match[1]))); } catch { return null; }
}

// A name when the person did not write one: «روتين بعد الفجر».
export function suggestedName(items, language = "ar", day = null) {
  if (Number.isInteger(day)) return language === "en" ? `My ${WEEKDAY_NAMES.en[day]} routine` : `روتين يوم ${WEEKDAY_NAMES.ar[day]}`;
  if (isWeekBlueprint(items)) return language === "en" ? "My weekly routine" : "روتيني الأسبوعي";
  const counts = new Map();
  items.forEach((item) => counts.set(item.anchor, (counts.get(item.anchor) || 0) + item.minutes));
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const ar = { after_fajr: "روتين ما بعد الفجر", morning: "روتين الصباح", after_dhuhr: "روتين ما بعد الظهر", after_asr: "روتين ما بعد العصر", after_maghrib: "روتين ما بعد المغرب", after_isha: "روتين ما بعد العشاء", flexible: "روتيني اليومي" };
  const en = { after_fajr: "After-Fajr routine", morning: "Morning routine", after_dhuhr: "After-Dhuhr routine", after_asr: "After-Asr routine", after_maghrib: "After-Maghrib routine", after_isha: "After-Isha routine", flexible: "My daily routine" };
  return (language === "en" ? en : ar)[top || "flexible"];
}

// «عادة واحدة، عادتان، 3 عادات، 11 عادة» / "1 habit, 3 habits".
export function habitCount(count, language = "ar") {
  const n = Number(count) || 0;
  if (language === "en") return `${n} habit${n === 1 ? "" : "s"}`;
  if (n === 1) return "عادة واحدة";
  if (n === 2) return "عادتان";
  if (n >= 3 && n <= 10) return `${n} عادات`;
  return `${n} عادة`;
}

export function blueprintSummary(items) {
  const anchors = ANCHOR_ORDER.filter((anchor) => items.some((item) => item.anchor === anchor));
  return { count: items.length, minutes: items.reduce((sum, item) => sum + item.minutes, 0), anchors };
}

// --- Adding it to a day ------------------------------------------------------
// The Habit record for one item (daily, tied to its prayer).
export function habitFromItem(item, language = "ar", days = ALL_DAYS) {
  const unit = language === "en" ? "minutes" : "دقيقة";
  const duration = minutes(item.minutes, 5, 240, 15);
  const minimum = Math.min(duration, minutes(item.minimum, 5, 120, 5));
  return {
    title: clean(item.title, BLUEPRINT_TITLE_MAX),
    category: habitCategory(item.category),
    amount: duration,
    unit,
    duration_minutes: duration,
    minimum_amount: minimum,
    minimum_unit: unit,
    minimum_duration_minutes: minimum,
    preferred_anchor: ANCHOR_ORDER.includes(item.anchor) ? item.anchor : "flexible",
    repeat_days: [...new Set(days.map(Number).filter((day) => day >= 0 && day <= 6))].sort(),
    frequency_per_week: Math.max(1, new Set(days).size),
    energy_required: duration > 45 ? "medium" : "low",
    active: true,
  };
}

// For one day only («اليوم»، «غداً»، يوم تختاره): a Task on that date that
// follows its prayer (period_anchor; the planner reads it, see taskAnchor).
const TASK_CATEGORY = { worship: "worship", health: "health", knowledge: "study", family: "family", personal: "personal" };
export function taskFromItem(item, date, language = "ar") {
  const duration = minutes(item.minutes, 5, 240, 15);
  const anchor = item.anchor === "morning" ? "after_fajr" : item.anchor;
  return {
    title: clean(item.title, BLUEPRINT_TITLE_MAX),
    status: "planned",
    category: TASK_CATEGORY[habitCategory(item.category)] || "personal",
    priority: "important",
    difficulty: duration > 60 ? "medium" : "light",
    energy_required: duration > 45 ? "medium" : "low",
    scheduled_date: date,
    duration_minutes: duration,
    minimum_duration_minutes: Math.min(duration, minutes(item.minimum, 5, 120, 5)),
    ...(ANCHOR_ORDER.includes(anchor) && anchor !== "flexible" ? { period_anchor: anchor } : {}),
  };
}

// Where each item would land in the friend's day, with the planner itself
// (`plan` is buildDayPath's result for their day plus these items as habits
// with ids "bp-0", "bp-1"…). Statuses:
//   fits      — placed after its prayer
//   moved     — placed, but later than its prayer's window (that one is full)
//   duplicate — they already have this habit (off by default)
//   outside   — the day has no room (off by default)
export function forkPreview(items, { plan, existingHabits = [], isDuplicate }) {
  const placed = new Map();
  for (const block of plan?.schedule || []) {
    if (block.kind === "task" && String(block.sourceHabitId || "").startsWith("bp-") && !placed.has(block.sourceHabitId)) placed.set(block.sourceHabitId, block);
  }
  return items.map((item, index) => {
    const id = `bp-${index}`;
    const duplicate = existingHabits.find((habit) => habit.active !== false && isDuplicate(item.title, habit.title));
    const block = placed.get(id);
    const status = duplicate ? "duplicate" : !block ? "outside" : block.anchorMissed ? "moved" : "fits";
    return { ...item, id, status, start: block?.start ?? null, duplicateOf: duplicate?.title || null, on: status === "fits" || status === "moved" };
  });
}

// The candidate habits fed to the planner for the preview.
export function previewHabits(items, language = "ar") {
  return items.map((item, index) => ({ ...habitFromItem(item, language), id: `bp-${index}` }));
}

// --- Pending (opened before sign-in) -----------------------------------------
export function savePending(storage, blueprint) {
  try { storage?.setItem(BLUEPRINT_PENDING_KEY, JSON.stringify(blueprint)); } catch { /* shown this visit only */ }
}
export function readPending(storage) {
  try { return normalizeBlueprint(toRaw(JSON.parse(storage?.getItem(BLUEPRINT_PENDING_KEY) || "null"))); } catch { return null; }
}
export function clearPending(storage) {
  try { storage?.removeItem(BLUEPRINT_PENDING_KEY); } catch { /* nothing to clear */ }
}
// A stored (already normalized) blueprint back to the link shape, so it goes
// through the same checks.
function toRaw(blueprint) {
  if (!blueprint?.items) return null;
  return { v: BLUEPRINT_VERSION, n: blueprint.name, a: blueprint.author || "", ...(Number.isInteger(blueprint.day) ? { d: blueprint.day } : {}), l: blueprint.language, i: blueprint.items.map((item) => [item.title, item.minutes, ANCHOR_CODE[item.anchor] || "O", CATEGORY_CODE[item.category] || "p", item.minimum, ...(itemDays(item) ? [daysMask(itemDays(item))] : [])]) };
}
