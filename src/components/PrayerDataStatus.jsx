import { Clock3, Globe2, Loader2, MoonStar, RotateCcw, TriangleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import { minuteToClock } from "@/lib/dayClock";
import { deviceTimeZone, zonedClock } from "@/lib/zonedTime";

const PRAYER_LABELS = { Fajr: "prayerFajr", Sunrise: "sunrise", Maghrib: "prayerMaghrib", Isha: "prayerIsha" };

function clockText(instant, zone, language) {
  return zonedClock(instant, zone).toLocaleTimeString(language === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}

// Verification state of the prayer times, plus what the person should know
// about the clock: the city's zone differs from the device's, a prayer cannot
// be calculated at this latitude today, the clocks change today, or the shown
// plan was approved in another zone.
export default function PrayerDataStatus({ prayerData, language, planZone = "", planZoneCity = "", executionZone = "", clockChanges = [], onOpenSettings }) {
  const notices = [];
  if (prayerData.source !== "sample" && prayerData.confirmed && prayerData.zoneDiffers) {
    const now = Date.now();
    notices.push({ key: "zone", icon: Globe2, text: t(language, "prayerZoneDiffers", { zone: prayerData.timezone, cityTime: clockText(now, prayerData.timezone, language), deviceTime: clockText(now, deviceTimeZone(), language) }) });
  }
  const missing = (prayerData.unavailable || []).filter((key) => key !== "Sunrise");
  if (prayerData.confirmed && missing.length) {
    const names = missing.map((key) => t(language, PRAYER_LABELS[key] || key)).join(language === "ar" ? "، " : ", ");
    notices.push({ key: "latitude", icon: MoonStar, text: t(language, "prayerTimesUnavailable", { prayers: names, city: planZoneCity || prayerData.timezone }), action: onOpenSettings });
  }
  clockChanges.forEach((change) => {
    const from = minuteToClock(change.atMinute);
    const to = minuteToClock(change.atMinute + change.shift);
    notices.push({ key: `clock-${change.atMinute}`, icon: Clock3, text: t(language, change.shift > 0 ? "clockForwardNotice" : "clockBackNotice", { from, to }) });
  });
  if (executionZone && planZone && executionZone !== planZone) {
    notices.push({ key: "saved-zone", icon: Globe2, text: t(language, "savedPlanZoneNotice", { zone: executionZone }) });
  }

  const quiet = prayerData.source === "sample" || (prayerData.source === "live" && prayerData.timezoneCompatible);
  const loading = prayerData.source === "loading";
  const cached = prayerData.source === "cache" && prayerData.timezoneCompatible;
  const message = loading ? "prayerChecking" : cached ? "prayerCached" : "prayerNotVerified";
  return <>
    {!quiet && <div className="prayer-data-status" role={loading || cached ? "status" : "alert"}>
      {loading ? <Loader2 size={18} className="spin" /> : <TriangleAlert size={18} />}
      <span>{t(language, message)}</span>
      {!loading && <button type="button" onClick={prayerData.retry}><RotateCcw size={16} />{t(language, "memoryRetry")}</button>}
    </div>}
    {notices.map(({ key, icon: Icon, text, action }) => <div key={key} className="prayer-data-status prayer-clock-notice" role="status" data-notice={key}>
      <Icon size={18} />
      <span>{text}</span>
      {action && <button type="button" onClick={action}>{t(language, "prayerUnavailableSettings")}</button>}
    </div>)}
  </>;
}
