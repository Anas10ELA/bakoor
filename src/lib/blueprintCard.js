// The picture sent with a blueprint link (WhatsApp/Telegram show it in the
// chat): dawn indigo, the routine's name, its prayers as gold pills, up to
// five items, and a count. Drawn on the device; no network, no images.
import { habitCount } from "./blueprint.js";

export const BLUEPRINT_CARD = { width: 1080, height: 1080 };

const PRAYER_LABEL = {
  ar: { after_fajr: "بعد الفجر", morning: "الصباح", after_dhuhr: "بعد الظهر", after_asr: "بعد العصر", after_maghrib: "بعد المغرب", after_isha: "بعد العشاء", flexible: "وقت مرن" },
  en: { after_fajr: "After Fajr", morning: "Morning", after_dhuhr: "After Dhuhr", after_asr: "After Asr", after_maghrib: "After Maghrib", after_isha: "After Isha", flexible: "Flexible" },
};

export function blueprintCardModel({ name, author = "", items, summary, language = "ar" }) {
  const ar = language !== "en";
  const labels = PRAYER_LABEL[ar ? "ar" : "en"];
  const lines = items.slice(0, 5).map((item) => `${item.title} · ${item.minutes} ${ar ? "د" : "min"}`);
  const more = items.length - lines.length;
  return {
    direction: ar ? "rtl" : "ltr",
    brand: ar ? "بكور" : "Bakoor",
    name,
    author: author ? (ar ? `صمّمه ${author}` : `Made by ${author}`) : "",
    pills: summary.anchors.map((anchor) => labels[anchor]),
    lines: more > 0 ? [...lines, ar ? `+${more} أخرى` : `+${more} more`] : lines,
    count: `${habitCount(summary.count, ar ? "ar" : "en")} · ${summary.minutes} ${ar ? "دقيقة" : "min"}`,
    footer: ar ? "افتح الرابط وأضفه إلى يومك بلمسة" : "Open the link and add it to your day in one tap",
  };
}

export function drawBlueprintCard(ctx, model) {
  const { width, height } = BLUEPRINT_CARD;
  const font = (weight, size) => `${weight} ${size}px "IBM Plex Sans Arabic", Tahoma, "Segoe UI", Arial, sans-serif`;
  const rtl = model.direction === "rtl";
  ctx.save();
  ctx.direction = model.direction;
  ctx.textBaseline = "middle";

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#1c2541");
  sky.addColorStop(1, "#0b132b");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width / 2, 0, 0, width / 2, 0, width * 0.8);
  glow.addColorStop(0, "rgba(255, 200, 87, 0.28)");
  glow.addColorStop(1, "rgba(255, 200, 87, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const side = 96;
  const startX = rtl ? width - side : side;
  ctx.textAlign = rtl ? "right" : "left";

  // brand: sunrise mark + name
  const markX = rtl ? width - side - 36 : side + 36;
  ctx.strokeStyle = "#ffc857";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(markX, 132, 34, Math.PI, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(markX - 60, 132);
  ctx.lineTo(markX + 60, 132);
  ctx.stroke();
  ctx.fillStyle = "#ffc857";
  ctx.font = font(700, 40);
  ctx.fillText(model.brand, rtl ? markX - 92 : markX + 92, 116);

  // the routine's name
  ctx.fillStyle = "#f9fbff";
  ctx.font = font(700, 72);
  ctx.fillText(model.name, startX, 272, width - side * 2);

  if (model.author) {
    ctx.fillStyle = "#c9cfdf";
    ctx.font = font(600, 32);
    ctx.fillText(model.author, startX, 196, width - side * 2);
  }

  // prayer pills
  let x = startX;
  ctx.font = font(700, 32);
  for (const pill of model.pills) {
    const w = ctx.measureText(pill).width + 56;
    if ((rtl ? x - w : x + w) < side - 1 || (rtl ? x - w : x + w) > width - side + 1) break;
    const left = rtl ? x - w : x;
    ctx.fillStyle = "rgba(255, 200, 87, 0.18)";
    ctx.beginPath();
    ctx.roundRect(left, 344, w, 64, 32);
    ctx.fill();
    ctx.fillStyle = "#ffd67d";
    ctx.textAlign = "center";
    ctx.fillText(pill, left + w / 2, 377);
    ctx.textAlign = rtl ? "right" : "left";
    x = rtl ? left - 16 : left + w + 16;
  }

  // items
  ctx.font = font(600, 40);
  model.lines.forEach((line, index) => {
    const y = 500 + index * 76;
    ctx.fillStyle = "#ffc857";
    ctx.beginPath();
    ctx.arc(rtl ? startX - 10 : startX + 10, y, 9, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#f9fbff";
    ctx.fillText(line, rtl ? startX - 40 : startX + 40, y, width - side * 2 - 40);
  });

  // count and footer
  ctx.fillStyle = "#c9cfdf";
  ctx.font = font(600, 36);
  ctx.fillText(model.count, startX, height - 176, width - side * 2);
  ctx.fillStyle = "rgba(201, 207, 223, 0.75)";
  ctx.font = font(400, 30);
  ctx.fillText(model.footer, startX, height - 112, width - side * 2);
  ctx.restore();
}
