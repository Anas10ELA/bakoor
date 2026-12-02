import { useEffect, useMemo, useState } from "react";
import { samplePrayerTimes } from "@/lib/samplePrayerTimes";
import { getLocalDate } from "@/lib/dayPath";
import { validPrayerMethod } from "@/lib/prayerMethods";
import { matchingClockZones, parsePrayerResponse, prayerRequestKey, prayerRequestOptions, readPrayerCache, validAsrSchool, validLatitudeAdjustment, writeCityZone, writePrayerCache } from "@/lib/prayerData";
import { deviceTimeZone, isValidTimeZone } from "@/lib/zonedTime";
import { locationZoneKey, roundCoordinate, validCoordinates } from "@/lib/geolocation";
import { applyOffsets } from "@/lib/prayerRules";

const NO_TIMINGS = Object.freeze({});
const prayerLabels = { Fajr: "الفجر", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء" };

function localStorageOrNull() {
  try { return window.localStorage; } catch { return null; }
}

// Prayer times for a city and date. The times are wall-clock times in the
// city's own zone (`timezone`), which may differ from the device's: the
// planner reads "now" in that zone, so a device on another clock no longer
// blocks planning (`zoneDiffers` only tells the person).
// With valid latitude/longitude (the device's location service) the times are
// requested for those coordinates; otherwise for the typed city and country.
export function usePrayerTimes({ city = "Cairo", country = "Egypt", method = 5, date = getLocalDate(), sample = false, latitudeAdjustment = null, latitude = null, longitude = null, asrSchool = null, offsets = null } = {}) {
  const rule = validLatitudeAdjustment(latitudeAdjustment) ? Number(latitudeAdjustment) : null;
  const school = validAsrSchool(asrSchool) ? Number(asrSchool) : 0;
  const coordinates = validCoordinates(latitude, longitude);
  const lat = coordinates ? roundCoordinate(latitude) : null;
  const lng = coordinates ? roundCoordinate(longitude) : null;
  const request = useMemo(() => ({ city: city.trim(), country: country.trim(), method, date, latitudeAdjustment: rule, latitude: lat, longitude: lng, asrSchool: school }), [city, country, method, date, rule, lat, lng, school]);
  const zoneKey = locationZoneKey(request);
  const key = prayerRequestKey(request);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (sample) {
      // Demo only: approximate Cairo times for this date, so sample days
      // change like real ones (never used for a real account).
      setResult({ key, data: { timings: samplePrayerTimes(request.date), timezone: deviceTimeZone(), unavailable: [] }, source: "sample" });
      return;
    }
    if ((!coordinates && (!request.city || !request.country)) || !validPrayerMethod(request.method)) {
      setResult({ key, data: null, source: "unavailable" });
      return;
    }
    const storage = localStorageOrNull();
    const cached = readPrayerCache(storage, request);
    if (cached) writeCityZone(storage, zoneKey.city, zoneKey.country, cached.timezone);
    setResult({ key, data: cached, source: cached ? "cache" : "loading" });
    let ignored = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    const params = coordinates
      ? new URLSearchParams({ latitude: String(lat), longitude: String(lng), method: String(request.method) })
      : new URLSearchParams({ city: request.city, country: request.country, method: String(request.method) });
    for (const [name, value] of Object.entries(prayerRequestOptions(request))) params.set(name, value);
    const endpoint = coordinates ? "timings" : "timingsByCity";
    fetch(`https://api.aladhan.com/v1/${endpoint}/${request.date.split("-").reverse().join("-")}?${params}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("PRAYER_UNAVAILABLE");
        return response.json();
      })
      .then((payload) => {
        const data = parsePrayerResponse(payload, request);
        if (ignored) return;
        writePrayerCache(storage, request, payload);
        writeCityZone(storage, zoneKey.city, zoneKey.country, data.timezone);
        setResult({ key, data: { ...data, fetchedAt: Date.now() }, source: "live" });
      })
      .catch(() => { if (!ignored) setResult({ key, data: cached, source: cached ? "cache" : "unavailable" }); })
      .finally(() => window.clearTimeout(timeout));
    return () => { ignored = true; window.clearTimeout(timeout); controller.abort(); };
  }, [key, request, attempt, sample, rule]);

  const visible = result?.key === key ? result : null;
  const confirmed = Boolean(visible?.data);
  const timezone = visible?.data?.timezone || "";
  // Times can be scheduled whenever they are verified and their zone is real;
  // the device's own zone no longer matters.
  const timezoneCompatible = confirmed && isValidTimeZone(timezone);
  const zoneDiffers = timezoneCompatible && visible.source !== "sample" && !matchingClockZones(date, timezone);
  // Times exist only when verified for this exact date (or the demo sample);
  // never another day's or a fixed set while loading or unavailable.
  // Competitive batch C1: the person's mosque minutes on top of the provider's times.
  const offsetKey = offsets ? ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].map((name) => offsets[name] || 0).join(",") : "";
  const rawTimings = visible?.data?.timings || NO_TIMINGS;
  const timings = useMemo(() => (rawTimings === NO_TIMINGS ? NO_TIMINGS : applyOffsets(rawTimings, offsets)), [rawTimings, offsetKey]);
  const unavailable = visible?.data?.unavailable || [];
  const prayers = useMemo(() => Object.entries(prayerLabels).map(([prayerKey, label]) => ({ key: prayerKey, label, time: timings[prayerKey] })), [timings]);
  return {
    timings, prayers, confirmed, timezoneCompatible, zoneDiffers, unavailable,
    canSchedule: timezoneCompatible,
    timezone,
    latitudeAdjustment: visible?.data?.latitudeAdjustment || "",
    asrSchool: visible?.data?.asrSchool || "",
    fetchedAt: visible?.data?.fetchedAt || null,
    requestKey: key,
    hijriDate: visible?.data?.hijriDate || "",
    source: visible?.source || "loading",
    retry: () => setAttempt((value) => value + 1),
  };
}
