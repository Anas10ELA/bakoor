// The person's location for prayer times, from the device's location service
// with their permission, or a city they typed. Coordinates are rounded to two
// decimals (about 1 km): prayer times move by seconds over that distance, and
// the exact position never leaves the device or reaches the account.

export const LOCATION_SOURCES = ["manual", "gps"];
// Moving further than this (a trip to another city) refreshes the location.
export const TRAVEL_DISTANCE_KM = 25;

export function roundCoordinate(value) {
  return Math.round(Number(value) * 100) / 100;
}

export function validCoordinates(latitude, longitude) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  return latitude !== null && latitude !== "" && longitude !== null && longitude !== ""
    && Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

// Great-circle distance in kilometres.
export function distanceKm(a, b) {
  if (!a || !b || !validCoordinates(a.latitude, a.longitude) || !validCoordinates(b.latitude, b.longitude)) return Number.POSITIVE_INFINITY;
  const radians = (value) => (Number(value) * Math.PI) / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLng = radians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Where prayer times come from for a profile: its saved coordinates when the
// person chose the location service, else the typed city and country.
export function prayerLocation(preference) {
  const usesDevice = preference?.location_source === "gps" && validCoordinates(preference?.latitude, preference?.longitude);
  return {
    city: String(preference?.city || "").trim(),
    country: String(preference?.country || "").trim(),
    latitude: usesDevice ? roundCoordinate(preference.latitude) : null,
    longitude: usesDevice ? roundCoordinate(preference.longitude) : null,
  };
}

export const NO_LOCATION = { city: "", country: "", latitude: null, longitude: null };

export function hasLocation(location) {
  return validCoordinates(location?.latitude, location?.longitude) || Boolean(location?.city && location?.country);
}

// A stable name for a location, used to remember its time zone.
export function locationZoneKey(location) {
  if (validCoordinates(location?.latitude, location?.longitude)) return { city: `@${roundCoordinate(location.latitude)},${roundCoordinate(location.longitude)}`, country: "gps" };
  return { city: location?.city || "", country: location?.country || "" };
}

// Asks the device for its position. The browser shows its own permission
// prompt the first time; call this only after the person pressed a button.
// Rejects with an Error whose message is "unsupported", "denied",
// "unavailable" or "timeout".
export function requestDeviceLocation({ geolocation = typeof navigator !== "undefined" ? navigator.geolocation : null, timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!geolocation?.getCurrentPosition) { reject(new Error("unsupported")); return; }
    geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position?.coords || {};
        if (!validCoordinates(latitude, longitude)) { reject(new Error("unavailable")); return; }
        resolve({ latitude: roundCoordinate(latitude), longitude: roundCoordinate(longitude), accuracy: Number(accuracy) || null });
      },
      (error) => reject(new Error(error?.code === 1 ? "denied" : error?.code === 3 ? "timeout" : "unavailable")),
      { enableHighAccuracy: false, timeout, maximumAge: 10 * 60 * 1000 },
    );
  });
}

// "granted", "denied", "prompt" or "unknown", without showing any prompt.
export async function locationPermissionState(permissions = typeof navigator !== "undefined" ? navigator.permissions : null) {
  try {
    if (!permissions?.query) return "unknown";
    const status = await permissions.query({ name: "geolocation" });
    return ["granted", "denied", "prompt"].includes(status?.state) ? status.state : "unknown";
  } catch { return "unknown"; }
}

// Whether a fresh position means the person has travelled: only when they
// chose the location service and moved further than TRAVEL_DISTANCE_KM.
export function travelledTo(preference, position) {
  if (preference?.location_source !== "gps" || !validCoordinates(position?.latitude, position?.longitude)) return null;
  const saved = { latitude: preference.latitude, longitude: preference.longitude };
  if (validCoordinates(saved.latitude, saved.longitude) && distanceKm(saved, position) <= TRAVEL_DISTANCE_KM) return null;
  return { latitude: roundCoordinate(position.latitude), longitude: roundCoordinate(position.longitude) };
}
