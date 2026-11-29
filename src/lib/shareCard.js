// The "my day with Bakoor" card, offered once all five prayers of the day are
// done. It is drawn on the device and only leaves it if the person shares or
// saves it. It never carries a name, a city, prayer times or tasks: only the
// five prayers, the date and, if the person chooses, the names of the
// adhkar / wird they finished.

export const PRAYER_ORDER = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const PRAYER_NAMES = {
  ar: { Fajr: "الفجر", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء" },
  en: { Fajr: "Fajr", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha" },
};
const COPY = {
  ar: { headline: "أتممت صلواتي الخمس اليوم", footer: "بكور · رتّب يومك حول الصلاة", brand: "بكور" },
  en: { headline: "All five prayers, done today", footer: "Bakoor · plan your day around prayer", brand: "Bakoor" },
};
export const SHARE_SIZES = { square: { width: 1080, height: 1080 }, story: { width: 1080, height: 1920 } };

// The five prayers of the plan's own day (not the next morning's Fajr).
export function todaysPrayers(schedule = []) {
  return schedule.filter((block) => /^prayer-(Fajr|Dhuhr|Asr|Maghrib|Isha)$/.test(block?.id || ""));
}

export function allPrayersDone(schedule = [], completedIds = new Set()) {
  const prayers = todaysPrayers(schedule);
  return prayers.length === 5 && prayers.every((block) => completedIds.has(block.id));
}

// Hijri (Umm al-Qura) and Gregorian dates for the plan date, in the card's
// language; the Hijri part is left out where the browser cannot format it.
export function shareDateLine(planDate, language = "ar") {
  const [year, month, day] = String(planDate).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const locale = language === "ar" ? "ar" : "en";
  const parts = [];
  try {
    const hijri = new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura-nu-latn`, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
    if (/\d/.test(hijri)) parts.push(hijri);
  } catch { /* no Hijri calendar in this browser */ }
  parts.push(new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date));
  return parts.join(" · ");
}

// Everything the card shows, as text. `includeAwrad` adds the finished adhkar
// and worship blocks by name (no times, no tasks).
export function shareCardModel({ language = "ar", planDate, schedule = [], completedIds = new Set(), includeAwrad = false }) {
  const lang = language === "ar" ? "ar" : "en";
  const done = new Set(todaysPrayers(schedule).filter((block) => completedIds.has(block.id)).map((block) => block.id.slice(7)));
  const awrad = includeAwrad
    ? schedule.filter((block) => completedIds.has(block.id) && (block.kind === "adhkar" || block.color === "worship" || block.icon === "quran")).map((block) => String(block.title || "").split(" · ")[0].trim()).filter(Boolean)
    : [];
  return {
    language: lang,
    direction: lang === "ar" ? "rtl" : "ltr",
    brand: COPY[lang].brand,
    headline: COPY[lang].headline,
    footer: COPY[lang].footer,
    dateLine: shareDateLine(planDate, lang),
    prayers: PRAYER_ORDER.map((key) => ({ key, name: PRAYER_NAMES[lang][key], done: done.has(key) })),
    awrad: [...new Set(awrad)].slice(0, 4),
  };
}

export function shareFileName(planDate) {
  return `bakoor-${planDate}.png`;
}

// Draws the card on a canvas 2D context (Dawn identity: indigo sky, a gold
// sunrise, five gold prayer marks). Pure drawing: no network, no images.
export function drawShareCard(ctx, model, format = "square") {
  const { width, height } = SHARE_SIZES[format] || SHARE_SIZES.square;
  const rtl = model.direction === "rtl";
  const font = (weight, size) => `${weight} ${size}px "IBM Plex Sans Arabic", Tahoma, "Segoe UI", Arial, sans-serif`;
  ctx.save();
  ctx.direction = model.direction;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#1c2541");
  sky.addColorStop(1, "#0b132b");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width / 2, height * 0.1, 0, width / 2, height * 0.1, width * 0.75);
  glow.addColorStop(0, "rgba(255, 200, 87, 0.30)");
  glow.addColorStop(1, "rgba(255, 200, 87, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const unit = width / 1080;
  const story = format === "story";
  const top = story ? height * 0.2 : height * 0.12;
  // the sunrise mark and the brand
  ctx.strokeStyle = "#ffc857";
  ctx.lineWidth = 6 * unit;
  ctx.beginPath();
  ctx.arc(width / 2, top + 40 * unit, 46 * unit, Math.PI, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width / 2 - 90 * unit, top + 40 * unit);
  ctx.lineTo(width / 2 + 90 * unit, top + 40 * unit);
  ctx.stroke();
  ctx.fillStyle = "#ffc857";
  ctx.font = font(700, 44 * unit);
  ctx.fillText(model.brand, width / 2, top + 110 * unit);

  // five prayers
  const rowY = story ? height * 0.45 : height * 0.43;
  const gap = 180 * unit;
  // Fajr first in reading order: right to left in Arabic, left to right in English.
  model.prayers.forEach((prayer, index) => {
    const offset = (index - 2) * gap;
    const x = width / 2 + (rtl ? -offset : offset);
    ctx.beginPath();
    ctx.arc(x, rowY, 40 * unit, 0, 2 * Math.PI);
    if (prayer.done) { ctx.fillStyle = "#ffc857"; ctx.fill(); } else { ctx.strokeStyle = "rgba(255, 200, 87, 0.5)"; ctx.lineWidth = 5 * unit; ctx.stroke(); }
    if (prayer.done) {
      ctx.strokeStyle = "#0b132b";
      ctx.lineWidth = 7 * unit;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x - 17 * unit, rowY + 1 * unit);
      ctx.lineTo(x - 5 * unit, rowY + 13 * unit);
      ctx.lineTo(x + 18 * unit, rowY - 12 * unit);
      ctx.stroke();
    }
    ctx.fillStyle = "#f9fbff";
    ctx.font = font(600, 34 * unit);
    ctx.fillText(prayer.name, x, rowY + 86 * unit);
  });

  // headline, date, awrad
  const textY = story ? height * 0.62 : height * 0.68;
  ctx.fillStyle = "#f9fbff";
  ctx.font = font(700, (story ? 66 : 60) * unit);
  ctx.fillText(model.headline, width / 2, textY, width - 120 * unit);
  ctx.fillStyle = "#c9cfdf";
  ctx.font = font(400, 34 * unit);
  ctx.fillText(model.dateLine, width / 2, textY + 80 * unit, width - 120 * unit);
  if (model.awrad.length) {
    ctx.fillStyle = "#ffd67d";
    ctx.font = font(600, 34 * unit);
    ctx.fillText(model.awrad.join(" · "), width / 2, textY + 150 * unit, width - 120 * unit);
  }

  ctx.fillStyle = "rgba(201, 207, 223, 0.75)";
  ctx.font = font(400, 28 * unit);
  ctx.fillText(model.footer, width / 2, height - (story ? 140 : 70) * unit, width - 120 * unit);
  ctx.restore();
}

// The share button can be hidden for good from Settings (some prefer to keep
// worship private). Per device; on by default.
export const SHARE_SETTING_KEY = "bakoor-share-v1";
export function readShareEnabled(storage = typeof localStorage === "undefined" ? null : localStorage) {
  try { return JSON.parse(storage?.getItem(SHARE_SETTING_KEY) || "null")?.enabled !== false; } catch { return true; }
}
export function writeShareEnabled(enabled, storage = typeof localStorage === "undefined" ? null : localStorage) {
  try { storage?.setItem(SHARE_SETTING_KEY, JSON.stringify({ enabled: Boolean(enabled) })); } catch { /* kept for this visit */ }
}
