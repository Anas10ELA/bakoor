// One-line task entry (Things 3 style): "مراجعة درس 30د بعد العصر" or
// "review lesson 45m after asr !". Reads how long, after which prayer and
// whether it is essential; what is left is the title. Anything it does not
// recognise stays in the title, so nothing the person typed is lost.

const ARABIC_DIGITS = /[٠-٩]/g;
const toLatinDigits = (text) => text.replace(ARABIC_DIGITS, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

// Arabic has no \b in JS regexps: a token must sit between spaces,
// punctuation or the ends of the text.
const START = "(?:^|(?<=[\\s،,.؛;!؟?]))";
const END = "(?=$|[\\s،,.؛;!؟?])";
const word = (body, flags = "giu") => new RegExp(`${START}(?:${body})${END}`, flags);

const DURATION_PREFIX = "(?:(?:لمدة|مدة|مدته|for)\\s+)?";
const NUMBER = "(\\d+(?:[.,]\\d+)?)";

const DURATION_RULES = [
  // fixed phrases first, so "ساعة ونص" is not read as "ساعة" + leftover
  { re: word(`${DURATION_PREFIX}(?:ساعتين|ساعتان)\\s+و\\s?(?:نص|نصف)`), minutes: () => 150 },
  { re: word(`${DURATION_PREFIX}(?:ساعة|ساعه)\\s+و\\s?(?:نص|نصف)`), minutes: () => 90 },
  { re: word(`${DURATION_PREFIX}(?:ساعة|ساعه)\\s+و\\s?ربع`), minutes: () => 75 },
  { re: word(`${DURATION_PREFIX}(?:نص|نصف)\\s+(?:ساعة|ساعه)`), minutes: () => 30 },
  { re: word(`${DURATION_PREFIX}ربع\\s+(?:ساعة|ساعه)`), minutes: () => 15 },
  { re: word(`${DURATION_PREFIX}(?:half\\s+an?\\s+hour)`), minutes: () => 30 },
  { re: word(`${DURATION_PREFIX}${NUMBER}\\s*(?:س|ساعة|ساعه|ساعات|h|hr|hrs|hour|hours)`), minutes: (m) => Math.round(Number(m[1].replace(",", ".")) * 60) },
  { re: word(`${DURATION_PREFIX}${NUMBER}\\s*(?:د|دق|دقيقة|دقيقه|دقائق|دقايق|m|min|mins|minute|minutes)`), minutes: (m) => Math.round(Number(m[1].replace(",", "."))) },
  { re: word(`${DURATION_PREFIX}(?:ساعتين|ساعتان)`), minutes: () => 120 },
  { re: word(`${DURATION_PREFIX}(?:an?\\s+hour)`), minutes: () => 60 },
  { re: word(`${DURATION_PREFIX}(?:ساعة|ساعه)`), minutes: () => 60 },
];

const AFTER = "(?:بعد|عقب)\\s+(?:صلاة\\s+|صلاه\\s+)?(?:ال)?";
const ANCHOR_RULES = [
  { anchor: "after_fajr", re: word(`${AFTER}فجر|الصبح|الصباح|صباحا|صباحاً|after\\s+(?:fajr|dawn)|in\\s+the\\s+morning|morning`) },
  { anchor: "after_dhuhr", re: word(`${AFTER}(?:ظهر|ظهيرة)|after\\s+(?:dhuhr|zuhr|duhr|noon)`) },
  { anchor: "after_asr", re: word(`${AFTER}عصر|العصرية|after\\s+asr`) },
  { anchor: "after_maghrib", re: word(`${AFTER}مغرب|after\\s+maghrib`) },
  { anchor: "after_isha", re: word(`${AFTER}(?:عشاء|عشا)|الليل|ليلا|ليلاً|after\\s+isha|tonight|at\\s+night`) },
];

const ESSENTIAL = word("ضروري|ضرورية|ضروريه|مهم\\s+جدا|مهم\\s+جداً|urgent|important|!+");

export const QUICK_MIN_MINUTES = 5;
export const QUICK_MAX_MINUTES = 480;

export function parseQuickTask(input) {
  let text = ` ${toLatinDigits(String(input || ""))} `;
  const found = {};
  const take = (re, onMatch) => {
    re.lastIndex = 0;
    const match = re.exec(text);
    if (!match) return false;
    onMatch(match);
    text = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`;
    return true;
  };

  // Hours and minutes may both be given ("1 س 30 د", "1h 30m").
  let minutes = 0;
  for (const rule of DURATION_RULES) {
    while (take(rule.re, (match) => { minutes += rule.minutes(match); }));
  }
  if (minutes > 0) found.duration = minutes;

  for (const rule of ANCHOR_RULES) {
    if (take(rule.re, () => { found.anchor = rule.anchor; })) break;
  }
  found.essential = false;
  while (take(ESSENTIAL, () => { found.essential = true; }));

  const title = text
    .replace(/\s+/g, " ")
    .replace(/^[\s،,.؛;:\-–]+|[\s،,.؛;:\-–]+$/g, "")
    .replace(/\s+(?:و|في|and|in)$/iu, "")
    .trim();
  return {
    title,
    duration: found.duration ?? null,
    durationValid: found.duration === undefined || (found.duration >= QUICK_MIN_MINUTES && found.duration <= QUICK_MAX_MINUTES),
    anchor: found.anchor ?? null,
    essential: found.essential,
  };
}
