import * as Location from "expo-location";
import { roundCoordinate, validCoordinates } from "@/lib/geolocation";

// The phone's location for prayer times (letter V), the website's rules
// (src/lib/geolocation.js): asked for only after the person taps «استخدم
// موقعي», approximate only (app.json blocks precise and background
// location), rounded to about 1 km before it is used or saved. Errors carry
// "denied", "off", "timeout" or "unavailable" as their message.
const issue = (code) => new Error(code);

async function readPosition(timeout) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(issue("timeout")), timeout); });
  try {
    const found = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }), late]);
    const { latitude, longitude } = found?.coords || {};
    if (!validCoordinates(latitude, longitude)) throw issue("unavailable");
    return { latitude: roundCoordinate(latitude), longitude: roundCoordinate(longitude) };
  } catch (error) {
    throw error?.message === "timeout" ? error : issue("unavailable");
  } finally {
    clearTimeout(timer);
  }
}

// After a tap: the phone shows its own permission dialog the first time.
export async function askDeviceLocation() {
  let permission;
  try { permission = await Location.requestForegroundPermissionsAsync(); } catch { throw issue("unavailable"); }
  if (permission?.status !== "granted") throw issue("denied");
  const enabled = await Location.hasServicesEnabledAsync().catch(() => true);
  if (!enabled) throw issue("off");
  return readPosition(15000);
}

// Never asks: only when the person allowed it before. null otherwise.
export async function quietDeviceLocation() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission?.status !== "granted") return null;
    return await readPosition(10000);
  } catch {
    return null;
  }
}

// Whether the person allowed the location before. Never asks.
export async function locationAllowed() {
  try {
    return (await Location.getForegroundPermissionsAsync())?.status === "granted";
  } catch {
    return false;
  }
}

// The qibla compass (letter Y): degrees from north as the phone turns, with
// the compass's own accuracy (0–3). Android gives it only once the location
// is allowed. Returns a stop function, or null when no compass is reachable.
export async function watchHeading(onHeading) {
  try {
    const subscription = await Location.watchHeadingAsync((reading) => {
      const value = reading?.trueHeading >= 0 ? reading.trueHeading : reading?.magHeading;
      if (Number.isFinite(value) && value >= 0) onHeading(value, reading.accuracy);
    });
    return () => subscription.remove();
  } catch {
    return null;
  }
}
