// «اتجاه القبلة» (letter Y, phone app): the great-circle direction from the
// person's approximate location to the Kaaba, and how far to turn the phone.
// A location rounded to about 1 km moves the direction by far less than a
// degree, so the rounded location (geolocation.js) is enough. No browser APIs.
export const KAABA = { latitude: 21.4225, longitude: 39.8262 };
export const FACING_TOLERANCE = 5;

const radians = (degrees) => (degrees * Math.PI) / 180;
const degrees = (value) => (value * 180) / Math.PI;
const normalize = (angle) => ((angle % 360) + 360) % 360;

// Degrees clockwise from true north, 0–360.
export function qiblaBearing(latitude, longitude) {
  const φ1 = radians(latitude);
  const φ2 = radians(KAABA.latitude);
  const Δλ = radians(KAABA.longitude - longitude);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return normalize(degrees(Math.atan2(y, x)));
}

// Kilometres to the Kaaba along the earth's surface.
export function distanceToKaaba(latitude, longitude) {
  const φ1 = radians(latitude);
  const φ2 = radians(KAABA.latitude);
  const a = Math.sin(radians(KAABA.latitude - latitude) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(radians(KAABA.longitude - longitude) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// How far to turn from where the phone points: −180…180, positive to the
// right (clockwise).
export function qiblaTurn(bearing, heading) {
  return normalize(bearing - heading + 180) - 180;
}

export function facingQibla(turn, tolerance = FACING_TOLERANCE) {
  return Math.abs(turn) <= tolerance;
}

// A steadier compass: each reading moves the shown heading part of the way,
// the short way round (359° → 1° is 2°, not 358°).
export function smoothHeading(previous, next, weight = 0.25) {
  if (!Number.isFinite(previous)) return normalize(next);
  return normalize(previous + qiblaTurn(next, previous) * weight);
}
