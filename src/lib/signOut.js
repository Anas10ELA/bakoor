// What signing out removes from this device (AUDIT.md A-02; privacy.html
// promises it): besides the offline copy (offlineSnapshot.js), the account's
// unsent day-plan changes, its focus session, and where it prays (the prayer
// times cache and the city's time zone). Display choices stay.
import { memoryScope } from "./planOutbox.js";

export const LOCATION_DEVICE_KEYS = ["bakoor-prayer-cache-v1", "bakoor-city-zone-v1"];
export const SESSION_KEYS = ["bakoor-zaid-chat-v1", "bakoor-error-log-v1"];

function keysOf(storage) {
  const keys = [];
  try {
    for (let index = 0; index < (storage?.length || 0); index += 1) {
      const key = storage.key(index);
      if (key !== null) keys.push(key);
    }
  } catch { /* storage unavailable */ }
  return keys;
}

function scopeOf(userId) {
  try { return encodeURIComponent(memoryScope(false, userId)); } catch { return null; }
}

// Day-plan changes saved on this device but not yet sent to the account.
export function pendingChangeKeys(storage, userId) {
  const scope = scopeOf(userId);
  if (!scope) return [];
  return keysOf(storage).filter((key) => key.startsWith(`bakoor-plan-outbox-v1:${scope}:`));
}

export function signOutKeys(storage, userId) {
  const scope = scopeOf(userId);
  const focus = scope ? [`bakoor-focus-v1:${scope}`] : [];
  const present = new Set(keysOf(storage));
  return [...pendingChangeKeys(storage, userId), ...focus, ...LOCATION_DEVICE_KEYS].filter((key) => present.has(key));
}

// Removes them; returns how many were removed.
export function clearAccountDevice(storage, userId, session = null) {
  const keys = signOutKeys(storage, userId);
  keys.forEach((key) => { try { storage.removeItem(key); } catch { /* left as is */ } });
  SESSION_KEYS.forEach((key) => { try { session?.removeItem(key); } catch { /* left as is */ } });
  return keys.length;
}

// A deleted account («احذف حسابي الآن», accountDeletion.js): everything
// signing out removes, and also what signing out keeps for the next sign-in
// with that account (the demo carry-over answer), since there is none.
export function clearDeletedAccountDevice(storage, userId, session = null) {
  const extra = userId ? [`bakoor-demo-carry-v1:${userId}`] : [];
  const present = new Set(keysOf(storage));
  extra.filter((key) => present.has(key)).forEach((key) => { try { storage.removeItem(key); } catch { /* left as is */ } });
  return clearAccountDevice(storage, userId, session) + extra.filter((key) => present.has(key)).length;
}
