// An amount with its unit, counted as Arabic counts (2026-12-11, after the
// owner noticed «5 دقيقة» and «2 صفحة»): 1 «صفحة واحدة», 2 «صفحتان»,
// 3–10 «4 صفحات», 11–99 «12 صفحة» (accusative: «12 حزباً»), and from 100 by
// the last two digits («103 صفحات»، «100 صفحة»). Fractions keep the
// singular («2.5 كم»). A unit saved as a word (older records, blueprints) is
// recognised; any other word is shown as written. No dependencies: used by
// dayPath.js and habitForm.js alike.
const AR = {
  minutes: ["دقيقة", "دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة"],
  pages: ["صفحة", "صفحة واحدة", "صفحتان", "صفحات", "صفحة"],
  hizb: ["حزب", "حزب واحد", "حزبان", "أحزاب", "حزباً"],
  repetitions: ["تكرار", "تكرار واحد", "تكراران", "تكرارات", "تكراراً"],
  rakahs: ["ركعة", "ركعة واحدة", "ركعتان", "ركعات", "ركعة"],
  kilometers: ["كم", "1 كم", "2 كم", "كم", "كم"],
};
const EN = {
  minutes: ["min", "min"],
  pages: ["page", "pages"],
  hizb: ["hizb", "hizb"],
  repetitions: ["rep", "reps"],
  rakahs: ["rak'ah", "rak'ahs"],
  kilometers: ["km", "km"],
};
// Words older records saved instead of a unit key.
const WORDS = {
  دقيقة: "minutes", دقائق: "minutes", min: "minutes", minutes: "minutes",
  صفحة: "pages", صفحات: "pages", page: "pages", pages: "pages",
  حزب: "hizb", أحزاب: "hizb",
  تكرار: "repetitions", تكرارات: "repetitions", reps: "repetitions",
  ركعة: "rakahs", ركعات: "rakahs", "rak'ahs": "rakahs",
  كم: "kilometers", km: "kilometers",
};
export const unitKey = (unit) => (AR[unit] ? unit : WORDS[String(unit || "").trim()] || null);

export function amountWithUnit(value, unit, language = "ar") {
  // A word the person typed is only counted in Arabic; in English it stays
  // as written (tests/appLanguage.test.mjs).
  const key = AR[unit] ? unit : language === "ar" ? unitKey(unit) : null;
  const number = Number(value);
  const shown = Number.isFinite(number) ? String(number) : String(value ?? "");
  if (!key) return [shown, String(unit || "").trim()].filter(Boolean).join(" ");
  if (language === "en") return `${shown} ${EN[key][number === 1 ? 0 : 1]}`;
  const [single, one, two, few, many] = AR[key];
  if (!Number.isInteger(number) || number < 1) return `${shown} ${single}`;
  if (number === 1) return one;
  if (number === 2) return two;
  const tail = number < 100 ? number : number % 100;
  if (tail >= 3 && tail <= 10) return `${shown} ${few}`;
  if (tail >= 11 && tail <= 99) return `${shown} ${many}`;
  return `${shown} ${single}`;
}
