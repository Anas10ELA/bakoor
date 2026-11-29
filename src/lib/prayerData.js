import { isValidTimeZone } from "./zonedTime.js";
import { roundCoordinate, validCoordinates } from "./geolocation.js";

export const PRAYER_CACHE_KEY = "bakoor-prayer-cache-v1";
export const CITY_ZONE_KEY = "bakoor-city-zone-v1";
const KEYS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
// Times that a high-latitude day may not have. Dhuhr and Asr always exist.
const MAY_BE_UNAVAILABLE = new Set(["Fajr", "Sunrise", "Maghrib", "Isha"]);
const MAX_CACHE_AGE = 7 * 24 * 60 * 60 * 1000;

// AlAdhan's `latitudeAdjustmentMethod`: how Fajr and Isha are found where
// twilight never ends (summer above ~48°). 3 (angle based) is the provider's
// default; 0 means no adjustment, so such days have no Fajr or Isha.
export const LATITUDE_ADJUSTMENTS = {
  3: "ANGLE_BASED",
  1: "MIDDLE_OF_THE_NIGHT",
  2: "ONE_SEVENTH",
  0: "NONE",
};

export function validLatitudeAdjustment(value) {
  return value !== "" && value !== null && value !== undefined && Object.hasOwn(LATITUDE_ADJUSTMENTS, Number(value));
}

// AlAdhan's `school` for Asr: 0 the majority (Shafi'i, Maliki, Hanbali; shadow
// equal to the object, the provider default), 1 Hanafi (shadow twice the
// object, so Asr is later). The response reports it in `meta.school`.
export const ASR_SCHOOLS = {
  0: "STANDARD",
  1: "HANAFI",
};

export function validAsrSchool(value) {
  return value !== "" && value !== null && value !== undefined && Object.hasOwn(ASR_SCHOOLS, Number(value));
}

// Only Hanafi changes the request: the standard school is the provider's
// default, so earlier cache rows (made without a school) still match.
const hanafi = (request) => validAsrSchool(request?.asrSchool) && Number(request.asrSchool) === 1;

// A request is for coordinates (the device's location service) when they are
// valid, else for the typed city and country.
export function usesCoordinates(request) {
  return validCoordinates(request?.latitude, request?.longitude);
}

export function prayerRequestKey({ city = "", country = "", method, date, latitudeAdjustment = null, latitude = null, longitude = null, asrSchool = null }) {
  const key = validCoordinates(latitude, longitude)
    ? ["@", roundCoordinate(latitude), roundCoordinate(longitude), Number(method), date]
    : [city.trim().toLowerCase(), country.trim().toLowerCase(), Number(method), date];
  // Without a chosen rule the key is unchanged, so earlier cache rows still match.
  const withRule = validLatitudeAdjustment(latitudeAdjustment) ? [...key, Number(latitudeAdjustment)] : key;
  return JSON.stringify(hanafi({ asrSchool }) ? [...withRule, "hanafi"] : withRule);
}

// Query parameters for AlAdhan beyond location, method and date.
export function prayerRequestOptions(request) {
  const options = {};
  if (validLatitudeAdjustment(request?.latitudeAdjustment)) options.latitudeAdjustmentMethod = String(Number(request.latitudeAdjustment));
  if (hanafi(request)) options.school = "1";
  return options;
}

function clockValue(value) {
  const match = /^(\d{1,2}):(\d{2})(?:\s+\([^)]*\))?$/.exec(String(value ?? ""));
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return { minutes: Number(match[1]) * 60 + Number(match[2]), text: `${match[1].padStart(2, "0")}:${match[2]}` };
}

// A provider placeholder for a time that cannot be calculated ("-----").
const isPlaceholder = (value) => /^\s*-{2,}(?::-{2,})?\s*$/.test(String(value ?? ""));

export function parsePrayerResponse(payload, request) {
  const data = payload?.data;
  if (payload?.code !== 200 || data?.date?.gregorian?.date !== request.date.split("-").reverse().join("-") || Number(data?.meta?.method?.id) !== Number(request.method)) throw new Error("PRAYER_REQUEST_MISMATCH");
  // A coordinate request must be answered for those coordinates.
  if (usesCoordinates(request) && !(Math.abs(Number(data?.meta?.latitude) - Number(request.latitude)) <= 0.011 && Math.abs(Number(data?.meta?.longitude) - Number(request.longitude)) <= 0.011)) throw new Error("PRAYER_REQUEST_MISMATCH");
  const reportedRule = data?.meta?.latitudeAdjustmentMethod;
  if (validLatitudeAdjustment(request.latitudeAdjustment) && typeof reportedRule === "string" && reportedRule !== LATITUDE_ADJUSTMENTS[Number(request.latitudeAdjustment)]) throw new Error("PRAYER_REQUEST_MISMATCH");
  // Asr must be for the school asked for (a standard-school Asr shown to a
  // Hanafi user is up to about an hour early).
  const reportedSchool = data?.meta?.school;
  if (typeof reportedSchool === "string" && reportedSchool !== ASR_SCHOOLS[hanafi(request) ? 1 : 0]) throw new Error("PRAYER_REQUEST_MISMATCH");
  if (hanafi(request) && typeof reportedSchool !== "string") throw new Error("PRAYER_REQUEST_MISMATCH");
  const timezone = data.meta.timezone;
  if (typeof timezone !== "string" || !timezone) throw new Error("PRAYER_TIMEZONE_MISSING");
  if (!isValidTimeZone(timezone)) throw new Error("PRAYER_TIMEZONE_INVALID");

  const raw = {};
  const unavailable = new Set();
  for (const key of KEYS) {
    const value = data.timings?.[key];
    if (MAY_BE_UNAVAILABLE.has(key) && isPlaceholder(value)) { unavailable.add(key); continue; }
    raw[key] = clockValue(value);
    if (!raw[key]) throw new Error("PRAYER_TIME_INVALID");
  }
  const sunset = clockValue(data.timings?.Sunset) || raw.Maghrib;
  // Polar day or night: the provider gives sunrise and sunset the same time
  // (and, in midnight sun, Fajr and Isha too). Those times do not exist.
  if (raw.Sunrise && sunset && raw.Sunrise.minutes === sunset.minutes) {
    const degenerate = raw.Sunrise.minutes;
    unavailable.add("Sunrise");
    unavailable.add("Maghrib");
    if (raw.Fajr?.minutes === degenerate) unavailable.add("Fajr");
    if (raw.Isha?.minutes === degenerate) unavailable.add("Isha");
  }
  // Twilight that never ends with no adjustment rule: the provider returns
  // Fajr and Isha at the same minute (Oslo in June: both 01:19).
  if (raw.Fajr && raw.Isha && raw.Fajr.minutes === raw.Isha.minutes) {
    unavailable.add("Fajr");
    unavailable.add("Isha");
  }

  let previous = -1;
  const timings = {};
  for (const key of KEYS) {
    if (unavailable.has(key)) { timings[key] = null; continue; }
    let minutes = raw[key].minutes;
    // In high-latitude summers Isha (rarely Maghrib) falls after midnight:
    // read it as the next morning, up to 06:00. Any other disorder is invalid.
    if (minutes <= previous && ["Maghrib", "Isha"].includes(key) && minutes <= 360) minutes += 1440;
    if (minutes <= previous) throw new Error("PRAYER_ORDER_UNSUPPORTED");
    previous = minutes;
    timings[key] = raw[key].text;
  }
  const hijri = data.date.hijri;
  return {
    timings,
    timezone,
    unavailable: KEYS.filter((key) => unavailable.has(key)),
    latitudeAdjustment: typeof reportedRule === "string" ? reportedRule : "",
    asrSchool: typeof reportedSchool === "string" ? reportedSchool : "",
    hijriDate: hijri?.day && hijri?.month && hijri?.year ? `${hijri.day} ${hijri.month.ar || hijri.month.en || ""} ${hijri.year}` : "",
  };
}

// True when the two zones show the same wall clock all through the date.
// Planning no longer requires it (times are read in the city's zone); it
// decides whether to tell the person that the device shows another time.
export function matchingClockZones(date, zone, deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  try {
    const options = { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
    const city = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: zone });
    const device = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: deviceZone });
    return ["00", "12", "23"].every((hour) => {
      const instant = new Date(`${date}T${hour}:00:00Z`);
      return city.format(instant) === device.format(instant);
    });
  } catch { return false; }
}

export function readPrayerCache(storage, request, now = Date.now()) {
  try {
    const rows = JSON.parse(storage.getItem(PRAYER_CACHE_KEY) || "[]");
    const row = rows.find((item) => item.key === prayerRequestKey(request));
    if (!row || !Number.isFinite(row.fetchedAt) || now < row.fetchedAt || now - row.fetchedAt > MAX_CACHE_AGE) return null;
    return { ...parsePrayerResponse(row.payload, request), fetchedAt: row.fetchedAt };
  } catch { return null; }
}

export function writePrayerCache(storage, request, payload, now = Date.now()) {
  parsePrayerResponse(payload, request);
  try {
    const parsed = JSON.parse(storage.getItem(PRAYER_CACHE_KEY) || "[]");
    const key = prayerRequestKey(request);
    const rows = (Array.isArray(parsed) ? parsed : []).filter((row) => row?.key !== key && Number.isFinite(row?.fetchedAt) && now >= row.fetchedAt && now - row.fetchedAt <= MAX_CACHE_AGE);
    storage.setItem(PRAYER_CACHE_KEY, JSON.stringify([{ key, payload, fetchedAt: now }, ...rows].slice(0, 20)));
  } catch { /* A cache failure must not discard verified network data. */ }
}

// The zone the provider reported for a city, remembered on this device so
// the next visit knows the city's "today" before the request returns.
const cityKey = (city, country) => `${String(city || "").trim().toLowerCase()}|${String(country || "").trim().toLowerCase()}`;

export function readCityZone(storage, city, country) {
  try {
    if (!String(city || "").trim() || !String(country || "").trim()) return "";
    const parsed = JSON.parse(storage?.getItem(CITY_ZONE_KEY) || "{}");
    const zone = parsed && typeof parsed === "object" ? parsed[cityKey(city, country)] : "";
    return isValidTimeZone(zone) ? zone : "";
  } catch { return ""; }
}

export function writeCityZone(storage, city, country, zone) {
  try {
    if (!isValidTimeZone(zone) || !String(city || "").trim() || !String(country || "").trim()) return;
    const parsed = JSON.parse(storage?.getItem(CITY_ZONE_KEY) || "{}");
    const rows = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    const key = cityKey(city, country);
    if (rows[key] === zone) return;
    const kept = Object.entries(rows).filter(([name]) => name !== key).slice(-19);
    storage?.setItem(CITY_ZONE_KEY, JSON.stringify(Object.fromEntries([...kept, [key, zone]])));
  } catch { /* remembered for this visit only */ }
}

// The high-latitude rule lives on the account (UserPreference
// latitude_adjustment_method) so every device asks for the same times. This
// device keeps a copy as a fallback: before the account has a value, while
// offline, or when saving it to the account failed.
export const LATITUDE_RULE_KEY = "bakoor-latitude-rule-v1";

export function effectiveLatitudeRule(preference, localRule = null) {
  const account = preference?.latitude_adjustment_method;
  if (validLatitudeAdjustment(account)) return Number(account);
  return validLatitudeAdjustment(localRule) ? Number(localRule) : null;
}

export function readLatitudeRule(storage) {
  try {
    const value = storage?.getItem(LATITUDE_RULE_KEY);
    return validLatitudeAdjustment(value) ? Number(value) : null;
  } catch { return null; }
}

export function writeLatitudeRule(storage, value) {
  try {
    if (validLatitudeAdjustment(value)) storage?.setItem(LATITUDE_RULE_KEY, String(Number(value)));
    else storage?.removeItem(LATITUDE_RULE_KEY);
  } catch { /* kept for this visit */ }
}

// The Asr school follows the same pattern as the high-latitude rule: the
// account's value (UserPreference.asr_school) wins, this device keeps a copy.
export const ASR_SCHOOL_KEY = "bakoor-asr-school-v1";

export function effectiveAsrSchool(preference, localSchool = null) {
  const account = preference?.asr_school;
  if (validAsrSchool(account)) return Number(account);
  return validAsrSchool(localSchool) ? Number(localSchool) : 0;
}

export function readAsrSchool(storage) {
  try {
    const value = storage?.getItem(ASR_SCHOOL_KEY);
    return validAsrSchool(value) ? Number(value) : null;
  } catch { return null; }
}

export function writeAsrSchool(storage, value) {
  try {
    if (validAsrSchool(value)) storage?.setItem(ASR_SCHOOL_KEY, String(Number(value)));
    else storage?.removeItem(ASR_SCHOOL_KEY);
  } catch { /* kept for this visit */ }
}
