// Launch L3, idea 8: «أضف بكور إلى شاشتك الرئيسية».
// Chrome/Edge on Android (and desktop) send `beforeinstallprompt` once the
// page qualifies (manifest + service worker; checked on the live site with
// Page.getInstallabilityErrors, 2026-12-02); it is kept here and shown from
// the card. iPhone Safari has no such event: the card shows the two steps.
// Offered from the second day the app is opened, never when it already runs
// installed or inside another app's browser, and «ليس الآن» rests it 30 days.
import { inAppBrowser } from "./googleSignIn.js";

export const INSTALL_KEY = "bakoor-install-v1";
const REST_DAYS = 30;
let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => { try { listener(); } catch { /* a closed card */ } });

export function captureInstallPrompt(target = typeof window === "undefined" ? null : window) {
  if (!target?.addEventListener) return;
  target.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); deferred = event; notify(); });
  target.addEventListener("appinstalled", () => { deferred = null; notify(); });
}
export const installPromptReady = () => Boolean(deferred);
export function onInstallChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }

// The browser's own dialog; "accepted", "dismissed" or "unavailable".
export async function promptInstall() {
  const event = deferred;
  if (!event) return "unavailable";
  deferred = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice?.outcome === "accepted" ? "accepted" : "dismissed";
  } catch { return "dismissed"; } finally { notify(); }
}

export function isStandalone(win = typeof window === "undefined" ? null : window) {
  try { return Boolean(win?.matchMedia?.("(display-mode: standalone)")?.matches || win?.navigator?.standalone === true); } catch { return false; }
}

// Safari on an iPhone or iPad (not Chrome, Firefox or Edge for iOS, which cannot add to the home screen the same way).
export function iosSafari(userAgent = "") {
  const ua = String(userAgent);
  return /iPhone|iPad|iPod/.test(ua) && /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua) && !inAppBrowser(ua);
}

function readState(storage) {
  try {
    const value = JSON.parse(storage?.getItem(INSTALL_KEY) || "{}");
    return { days: Array.isArray(value.days) ? value.days.slice(-10) : [], restUntil: typeof value.restUntil === "string" ? value.restUntil : "" };
  } catch { return { days: [], restUntil: "" }; }
}
function writeState(storage, state) {
  try { storage?.setItem(INSTALL_KEY, JSON.stringify(state)); } catch { /* asked again later */ }
}

// One entry per day the app is opened (the last ten).
export function recordVisit(storage, today) {
  if (!today) return;
  const state = readState(storage);
  if (!state.days.includes(today)) writeState(storage, { ...state, days: [...state.days, today].slice(-10) });
}

// "prompt" (the browser's dialog), "ios" (the two steps) or null.
export function installOffer({ storage, today, standalone = false, userAgent = "", promptReady = false } = {}) {
  if (standalone || !today || inAppBrowser(userAgent)) return null;
  const state = readState(storage);
  if (state.days.filter((day) => day <= today).length < 2) return null;
  if (state.restUntil && state.restUntil > today) return null;
  if (promptReady) return "prompt";
  if (iosSafari(userAgent)) return "ios";
  return null;
}

export function restInstall(storage, today) {
  const until = new Date(`${today}T12:00:00Z`);
  until.setUTCDate(until.getUTCDate() + REST_DAYS);
  writeState(storage, { ...readState(storage), restUntil: until.toISOString().slice(0, 10) });
}
