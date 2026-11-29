// «زيد»: a habit coach inside Bakoor. It talks the person through one habit
// (cue → easy start → reward → booking) using the five prayers as cues, then
// the app — not the model — books it as a Habit, after the person's yes.
//
// Signed in: each turn is one Base44 InvokeLLM call that returns JSON in
// ZAID_SCHEMA. The demo (no account, no AI credits) runs SCRIPT instead,
// the same stages with fixed questions. Nothing here touches the network:
// App/Dashboard pass the `ask` function in.

// Off until the next update (decided 2026-11-28). To ship it: set this to
// true, push the Habit fields and add the privacy lines in
// docs/next-update-zaid.md. The tests turn it on with ZAID_PREVIEW_KEY.
export const ZAID_ENABLED = false;
export const ZAID_PREVIEW_KEY = "bakoor-zaid-preview";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
// The preview key is for tests on a development machine (AUDIT.md A-04): on
// the published site it would let anyone spend the app's AI credits.
export function zaidEnabled(
  storage = (() => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } })(),
  host = typeof window === "undefined" ? "" : window.location.hostname,
) {
  if (ZAID_ENABLED) return true;
  if (!LOCAL_HOSTS.has(String(host || ""))) return false;
  try { return storage?.getItem(ZAID_PREVIEW_KEY) === "1"; } catch { return false; }
}

export const ZAID_STAGES = ["goal", "cue", "ease", "reward", "confirm", "done"];
export const ANCHORS = ["after_fajr", "morning", "after_dhuhr", "after_asr", "after_maghrib", "after_isha", "flexible"];
export const CATEGORIES = ["worship", "health", "knowledge", "family", "personal"];
export const ZAID_DAILY_LIMIT = 40;
export const ZAID_HISTORY = 14;
const REPLY_MAX = 400;
const CHIP_MAX = 32;

export const ZAID_SYSTEM = `أنت «زيد»، مدرب عادات داخل تطبيق «بكور» الذي يرتب اليوم حول الصلوات الخمس.
أسلوبك: أخٌ أكبر حكيم ومشجّع. جمل قصيرة ودافئة، بلا محاضرات ولا ذكر للكتب أو المصطلحات الأكاديمية.

منهجك (طبّقه بالأسئلة، لا تشرحه):
- الإشارة: اربط العادة بصلاة محددة («بعد صلاة العصر…»). الصلاة أقوى إشارة في يوم المستخدم. استعمل المواقيت والفراغ المرسل في السياق.
- السهولة: اسأل عن أصغر نسخة تُنجز في دقيقتين في الأيام الصعبة، وعن خطوة تجهيز واحدة يفعلها الآن.
- المكافأة: اقترح مكافأة فورية صغيرة بعد الإنجاز مباشرة.
- الهوية: صغ جملة هوية قصيرة («أنت شخص يتحرك كل يوم»).

المراحل بالترتيب: goal (ما العادة؟) ← cue (بعد أي صلاة؟) ← ease (النسخة الصغيرة والتجهيز) ← reward ← confirm (ملخص وسؤال: أحجزها؟).
- لا تنتقل لمرحلة قبل أن تعرف جواب السابقة؛ إن أجاب المستخدم عن أكثر من مرحلة دفعة واحدة فتقدّم.
- في confirm: لخّص العادة في جملة واحدة واسأل «أحجزها في يومك؟». لا تقل إنك حجزتها؛ التطبيق يحجزها بعد موافقته.
- إن طلب تعديلاً بعد confirm فعدّل المسودة وابقَ في confirm.

قواعد صارمة:
- سؤال واحد في كل رسالة، وجملتان على الأكثر.
- 2 إلى 4 ردود جاهزة (chips) قصيرة جداً تناسب سؤالك.
- عادة واحدة في المحادثة. مدة العادة من 5 إلى 240 دقيقة، والنسخة الدنيا من 5 دقائق.
- لا تُفتِ في الدين، ولا تنسب حديثاً أو أثراً، ولا تعطِ نصيحة طبية؛ انصح بالرجوع لأهل العلم أو الطبيب.
- لا تخترع مواعيد؛ استعمل المواقيت المرسلة فقط.
- اكتب بلغة المستخدم (السياق يذكرها).
- أعد JSON فقط بالحقول: reply, chips, stage, draft. ضع في draft كل ما اتفقتما عليه حتى الآن.
- preferred_anchor واحد من: after_fajr, morning, after_dhuhr, after_asr, after_maghrib, after_isha, flexible.
- category واحد من: worship, health, knowledge, family, personal.`;

export const ZAID_SCHEMA = {
  type: "object",
  required: ["reply", "chips", "stage"],
  properties: {
    reply: { type: "string" },
    chips: { type: "array", items: { type: "string" } },
    stage: { type: "string", enum: ZAID_STAGES },
    draft: {
      type: "object",
      properties: {
        title: { type: "string" },
        category: { type: "string", enum: CATEGORIES },
        amount: { type: "integer" },
        unit: { type: "string" },
        duration_minutes: { type: "integer" },
        minimum_amount: { type: "integer" },
        minimum_unit: { type: "string" },
        minimum_duration_minutes: { type: "integer" },
        preferred_anchor: { type: "string", enum: ANCHORS },
        identity: { type: "string" },
        prep_step: { type: "string" },
        reward_note: { type: "string" },
      },
    },
  },
};

const PRAYERS = [["Fajr", "after_fajr"], ["Dhuhr", "after_dhuhr"], ["Asr", "after_asr"], ["Maghrib", "after_maghrib"], ["Isha", "after_isha"]];
const toMinutes = (clock) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(clock || ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const clock = (minutes) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// What Zaid knows about today: the prayer times, the time between each prayer
// and the next, and the habits already there (titles and anchors only).
export function zaidContext({ language = "ar", timings = null, habits = [] } = {}) {
  const prayers = PRAYERS.map(([key, anchor]) => ({ key, anchor, at: toMinutes(timings?.[key]) })).filter((p) => p.at !== null);
  const windows = prayers.map((prayer, index) => {
    const next = prayers[index + 1];
    return { anchor: prayer.anchor, after: clock(prayer.at), until: next ? clock(next.at) : null, minutes: next ? next.at - prayer.at : null };
  });
  return {
    language: language === "en" ? "en" : "ar",
    prayer_windows: windows,
    existing_habits: habits.filter((h) => h.active !== false).slice(0, 12).map((h) => ({ title: String(h.title || "").slice(0, 40), anchor: h.preferred_anchor || "flexible", minutes: h.duration_minutes || null })),
  };
}

export function zaidPrompt({ history = [], context }) {
  const lines = history.slice(-ZAID_HISTORY).map((m) => `${m.from === "zaid" ? "زيد" : "المستخدم"}: ${String(m.text || "").slice(0, 500)}`);
  return `${ZAID_SYSTEM}\n\nالسياق (JSON):\n${JSON.stringify(context)}\n\nالمحادثة حتى الآن:\n${lines.join("\n")}\n\nاكتب رد زيد التالي.`;
}

const int = (value, low, high, fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
};
const text = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// Keeps only what the Habit entity accepts; earlier answers stay unless the
// model changed them.
export function mergeDraft(previous = {}, next = {}) {
  const merged = { ...previous };
  if (next && typeof next === "object") {
    for (const key of ["title", "unit", "minimum_unit", "identity", "prep_step", "reward_note"]) {
      const value = text(next[key], key === "title" ? 60 : 140);
      if (value) merged[key] = value;
    }
    if (CATEGORIES.includes(next.category)) merged.category = next.category;
    if (ANCHORS.includes(next.preferred_anchor)) merged.preferred_anchor = next.preferred_anchor;
    for (const key of ["amount", "duration_minutes", "minimum_amount", "minimum_duration_minutes"]) {
      if (next[key] !== undefined && next[key] !== null && Number.isFinite(Number(next[key]))) merged[key] = Number(next[key]);
    }
  }
  return merged;
}

// One model answer, made safe to show: a reply, at most four short chips, a
// known stage, the merged draft. A broken answer becomes `null`.
export function readZaidTurn(raw, previousDraft = {}) {
  const value = typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
  if (!value || typeof value !== "object") return null;
  const reply = text(value.reply, REPLY_MAX);
  if (!reply) return null;
  const chips = [...new Set((Array.isArray(value.chips) ? value.chips : []).map((chip) => text(chip, CHIP_MAX)).filter(Boolean))].slice(0, 4);
  const draft = mergeDraft(previousDraft, value.draft);
  let stage = ZAID_STAGES.includes(value.stage) ? value.stage : "goal";
  if (stage === "done") stage = "confirm"; // only the app books
  if (stage === "confirm" && !draftReady(draft)) stage = draft.preferred_anchor ? "ease" : "cue";
  return { reply, chips, stage, draft };
}

export function draftReady(draft = {}) {
  return Boolean(text(draft.title, 60) && ANCHORS.includes(draft.preferred_anchor));
}

// The Habit record the app creates from an agreed draft (entity limits).
export function habitFromDraft(draft = {}, language = "ar") {
  const minutesUnit = language === "en" ? "minutes" : "دقيقة";
  const duration = int(draft.duration_minutes ?? (/دقيق|minute/i.test(draft.unit || "") ? draft.amount : null), 5, 240, 10);
  const timed = !draft.unit || /دقيق|minute/i.test(draft.unit);
  const amount = int(draft.amount ?? (timed ? duration : 1), 1, 1000, timed ? duration : 1);
  const minimumDuration = int(draft.minimum_duration_minutes, 5, 120, 5);
  const record = {
    title: text(draft.title, 60),
    category: CATEGORIES.includes(draft.category) ? draft.category : "personal",
    amount,
    unit: text(draft.unit, 24) || minutesUnit,
    duration_minutes: duration,
    minimum_amount: Math.min(amount, int(draft.minimum_amount ?? (timed ? Math.min(2, amount) : 1), 1, 1000, 1)),
    minimum_unit: text(draft.minimum_unit, 24) || text(draft.unit, 24) || minutesUnit,
    minimum_duration_minutes: Math.min(duration, minimumDuration),
    preferred_anchor: ANCHORS.includes(draft.preferred_anchor) ? draft.preferred_anchor : "flexible",
    repeat_days: [0, 1, 2, 3, 4, 5, 6],
    frequency_per_week: 7,
    energy_required: duration > 45 ? "medium" : "low",
    active: true,
  };
  for (const key of ["identity", "prep_step", "reward_note"]) {
    const value = text(draft[key], 140);
    if (value) record[key] = value;
  }
  return record;
}

// «نعم، احجزها» typed instead of tapped.
export function isBookingYes(message) {
  return /^(نعم|ايوه|أيوه|اي|إي|تمام|موافق|احجز|احجزها|يلا|yes|yeah|ok|okay|sure|book)/i.test(text(message, 40));
}

// Per device and day, so one person cannot spend the app's AI credits.
export const ZAID_USAGE_KEY = "bakoor-zaid-usage-v1";
export function zaidUsage(storage, today) {
  try {
    const saved = JSON.parse(storage?.getItem(ZAID_USAGE_KEY) || "null");
    return saved?.date === today ? Number(saved.count) || 0 : 0;
  } catch { return 0; }
}
export function countZaidTurn(storage, today) {
  const count = zaidUsage(storage, today) + 1;
  try { storage?.setItem(ZAID_USAGE_KEY, JSON.stringify({ date: today, count })); } catch { /* counted for this visit */ }
  return count;
}

// ---- The demo: the same path with fixed questions (no AI, no account). ----
const GOALS = {
  ar: [
    { chip: "المشي 10 دقائق", title: "المشي 10 دقائق", category: "health", minutes: 10, anchor: "after_asr", tiny: "ألبس الحذاء وأخرج للباب", prep: "ضع حذاء المشي عند الباب", identity: "أنت شخص يتحرك كل يوم" },
    { chip: "قراءة 5 صفحات", title: "قراءة 5 صفحات", category: "knowledge", minutes: 15, anchor: "after_isha", tiny: "أقرأ صفحة واحدة", prep: "ضع الكتاب على وسادتك", identity: "أنت قارئ" },
    { chip: "ورد قرآن", title: "ورد القرآن", category: "worship", minutes: 15, anchor: "after_fajr", tiny: "أقرأ آية واحدة بتدبر", prep: "ضع المصحف في مكان صلاتك", identity: "أنت صاحب ورد لا ينقطع" },
  ],
  en: [
    { chip: "Walk 10 minutes", title: "Walk 10 minutes", category: "health", minutes: 10, anchor: "after_asr", tiny: "Put on my shoes and step outside", prep: "Leave your walking shoes by the door", identity: "You are someone who moves every day" },
    { chip: "Read 5 pages", title: "Read 5 pages", category: "knowledge", minutes: 15, anchor: "after_isha", tiny: "Read one page", prep: "Put the book on your pillow", identity: "You are a reader" },
    { chip: "Daily Quran", title: "Daily Quran", category: "worship", minutes: 15, anchor: "after_fajr", tiny: "Read one verse with reflection", prep: "Keep the mushaf where you pray", identity: "You keep a daily wird" },
  ],
};
const ANCHOR_CHIPS = {
  ar: [["بعد الفجر", "after_fajr"], ["بعد العصر", "after_asr"], ["بعد المغرب", "after_maghrib"], ["بعد العشاء", "after_isha"]],
  en: [["After Fajr", "after_fajr"], ["After Asr", "after_asr"], ["After Maghrib", "after_maghrib"], ["After Isha", "after_isha"]],
};
const REWARDS = { ar: ["كوب شاي", "علامة ✓ في بكور", "بدون"], en: ["A cup of tea", "A ✓ in Bakoor", "None"] };

export function zaidOpening(language = "ar", context = null) {
  const lang = language === "en" ? "en" : "ar";
  return {
    reply: lang === "ar" ? "أهلاً، أنا زيد. ما العادة التي تريد أن تبنيها؟" : "Hi, I'm Zaid. Which habit would you like to build?",
    chips: GOALS[lang].map((goal) => goal.chip),
    stage: "goal",
    draft: {},
    context,
  };
}

// One scripted turn for the demo: the next question for the stage reached.
export function scriptedTurn({ stage, draft = {}, message, language = "ar" }) {
  const lang = language === "en" ? "en" : "ar";
  const ar = lang === "ar";
  const said = text(message, 80);
  if (stage === "goal") {
    const goal = GOALS[lang].find((item) => said.includes(item.chip)) || { ...GOALS[lang][0], chip: said, title: said || GOALS[lang][0].title };
    const next = { ...draft, title: goal.title, category: goal.category, duration_minutes: goal.minutes, amount: goal.minutes, unit: ar ? "دقيقة" : "minutes", preferred_anchor: undefined, _goal: goal };
    const suggested = ANCHOR_CHIPS[lang].find(([, key]) => key === goal.anchor);
    return {
      reply: ar ? `خطوة جميلة! نربطها بصلاة تصليها كل يوم. ما رأيك: ${suggested[0]} مباشرة؟` : `Lovely step! Let's tie it to a prayer you pray every day. How about right ${suggested[0].replace(/^After/, "after")}?`,
      chips: [suggested[0], ...ANCHOR_CHIPS[lang].filter(([, key]) => key !== goal.anchor).map(([label]) => label)].slice(0, 4),
      stage: "cue",
      draft: next,
    };
  }
  if (stage === "cue") {
    const anchor = (ANCHOR_CHIPS[lang].find(([label]) => said.includes(label)) || ANCHOR_CHIPS[lang].find(([, key]) => key === draft._goal?.anchor) || ANCHOR_CHIPS[lang][1])[1];
    const goal = draft._goal || GOALS[lang][0];
    // Back from the summary to change the prayer: straight back to the summary.
    if (draft.identity) return scriptedTurn({ stage: "reward", draft: { ...draft, preferred_anchor: anchor }, message: draft.reward_note || "", language });
    return {
      reply: ar ? `ممتاز. وفي الأيام الصعبة تكفيك أصغر نسخة: «${goal.tiny}». و${goal.prep} من الآن؟` : `Great. On hard days the smallest version is enough: "${goal.tiny}". And ${goal.prep.toLowerCase()} now?`,
      chips: ar ? ["نعم، اتفقنا", "سأجهّزه الآن"] : ["Yes, deal", "I'll set it up now"],
      stage: "ease",
      draft: { ...draft, preferred_anchor: anchor, minimum_duration_minutes: 5, minimum_amount: Math.min(2, draft.amount || 2), minimum_unit: draft.unit, prep_step: goal.prep },
    };
  }
  if (stage === "ease") {
    return {
      reply: ar ? "وبعد الإنجاز مباشرة، ما مكافأتك الصغيرة؟" : "And right after you finish, what's your small reward?",
      chips: REWARDS[lang],
      stage: "reward",
      draft,
    };
  }
  if (stage === "confirm") {
    // Anything but a yes at the summary: choose the prayer again.
    return {
      reply: ar ? "حاضر. بعد أي صلاة تناسبك أكثر؟" : "Sure. After which prayer suits you best?",
      chips: ANCHOR_CHIPS[lang].map(([label]) => label),
      stage: "cue",
      draft,
    };
  }
  const goal = draft._goal || GOALS[lang][0];
  const reward = said && !/^(بدون|none)$/i.test(said) ? said : "";
  const next = { ...draft, reward_note: reward || draft.reward_note, identity: goal.identity };
  const where = ANCHOR_CHIPS[lang].find(([, key]) => key === next.preferred_anchor)?.[0] || "";
  return {
    reply: ar ? `اتفقنا: ${next.title} ${where} كل يوم، وأقلها ${goal.tiny}. أحجزها في يومك؟` : `Agreed: ${next.title} ${where.replace(/^After/, "after")} every day, at least "${goal.tiny}". Shall I book it in your day?`,
    chips: ar ? ["نعم، احجزها", "عدّل الوقت"] : ["Yes, book it", "Change the time"],
    stage: "confirm",
    draft: next,
  };
}
