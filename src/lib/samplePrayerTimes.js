// Approximate prayer times for the demo/showcase only (Cairo, Egyptian
// General Authority angles), so sample days change with the date like real
// ones do. Real accounts never use these: they use verified provider times.
// Standard solar-position formulas; within about two minutes of AlAdhan.
import { zoneOffsetMinutes, zonedInstant } from "./zonedTime.js";

const CAIRO = { latitude: 30.0444, longitude: 31.2357, zone: "Africa/Cairo", fajrAngle: 19.5, ishaAngle: 17.5 };
const rad = (degrees) => (degrees * Math.PI) / 180;
const deg = (radians) => (radians * 180) / Math.PI;
const fix = (value, range) => ((value % range) + range) % range;

function sun(julianDay) {
  const d = julianDay - 2451545.0;
  const g = fix(357.529 + 0.98560028 * d, 360);
  const q = fix(280.459 + 0.98564736 * d, 360);
  const l = fix(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * d;
  const ra = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(l)), Math.cos(rad(l)))) / 15, 24);
  return { declination: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(l)))), equation: q / 15 - ra };
}

function clock(hours) {
  const minutes = Math.round(fix(hours, 24) * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function samplePrayerTimes(date, place = CAIRO) {
  const [year, month, day] = String(date).split("-").map(Number);
  const julian = Date.UTC(year, month - 1, day) / 86400000 + 2440587.5;
  const offset = zoneOffsetMinutes(zonedInstant(date, 720, place.zone), place.zone) / 60;
  const at = (hour) => sun(julian + (hour - offset) / 24);
  const noon = (hour) => fix(12 - at(hour).equation, 24);
  const hourAngle = (angle, hour) => {
    const { declination } = at(hour);
    const cos = (-Math.sin(rad(angle)) - Math.sin(rad(declination)) * Math.sin(rad(place.latitude))) / (Math.cos(rad(declination)) * Math.cos(rad(place.latitude)));
    return deg(Math.acos(Math.max(-1, Math.min(1, cos)))) / 15;
  };
  const local = (utcSolar) => utcSolar + offset - place.longitude / 15;
  const dhuhr = noon(12);
  const asrAngle = (hour) => -deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(place.latitude - at(hour).declination))))));
  return {
    Fajr: clock(local(noon(5) - hourAngle(place.fajrAngle, 5))),
    Sunrise: clock(local(noon(6) - hourAngle(0.833, 6))),
    Dhuhr: clock(local(dhuhr)),
    Asr: clock(local(noon(15) + hourAngle(asrAngle(15), 15))),
    Maghrib: clock(local(noon(18) + hourAngle(0.833, 18))),
    Isha: clock(local(noon(19) + hourAngle(place.ishaAngle, 19))),
  };
}
