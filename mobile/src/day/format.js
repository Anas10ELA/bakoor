import { t } from "@/lib/i18n";
import { lang } from "../lang";

// The website's duration words (Dashboard.jsx formatDuration): «45 دقيقة»،
// «ساعة»، «ساعة و15 دقيقة».
export function formatDuration(minutes) {
  if (minutes < 60) return t(lang(), "minutes", { value: minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? t(lang(), "hourMinutes", { hours, minutes: rest }) : t(lang(), "hour", { value: hours });
}

// «السبت 5 ديسمبر» in Arabic words with Western digits, as on the website
// ("Saturday 5 December" in English).
export function dayTitle(iso) {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString(lang() === "en" ? "en-GB" : "ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });
  } catch {
    return iso;
  }
}
