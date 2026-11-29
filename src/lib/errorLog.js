// AUDIT.md A-07: the last few errors this tab hit, kept on this device only
// (sessionStorage), so a person can choose to attach them to «أرسل ملاحظة».
// Nothing is sent by itself. Messages are scrubbed of emails, tokens, long
// ids and query strings before they are kept; sign-out clears them
// (signOut.js SESSION_KEYS).

export const ERROR_LOG_KEY = "bakoor-error-log-v1";
export const ERROR_LOG_MAX = 5;
export const ERROR_TEXT_MAX = 200;

export function scrubError(text) {
  return String(text ?? "")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/\beyJ[\w-]+\.[\w-]+(\.[\w-]+)?/g, "[token]")
    .replace(/\bbearer\s+\S+/gi, "Bearer [hidden]")
    .replace(/\b([\w-]*(?:token|key|secret|password|auth)[\w-]*)\s*[:=]\s*\S+/gi, "$1=[hidden]")
    .replace(/([a-z][\w+.-]*:\/\/[^\s?#"')]*)[?#][^\s"')]*/gi, "$1")
    .replace(/\b[a-f0-9]{24,}\b/gi, "[id]")
    .replace(/\b[\w-]{32,}\b/g, "[id]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, ERROR_TEXT_MAX);
}

// Where it came from: a file name and line, without the site or query.
function sourceOf({ filename, lineno, stack } = {}) {
  const fromStack = String(stack || "").match(/\/([\w.-]+\.(?:m?js|jsx))(?:\?[^:\s)]*)?:(\d+)/);
  if (fromStack) return `${fromStack[1]}:${fromStack[2]}`;
  const file = String(filename || "").split(/[?#]/)[0].split("/").pop();
  return file ? `${file}${lineno ? `:${lineno}` : ""}` : "";
}

export function readErrors(storage) {
  try {
    const list = JSON.parse(storage?.getItem(ERROR_LOG_KEY) || "[]");
    return Array.isArray(list) ? list.filter((item) => item && typeof item.message === "string").slice(-ERROR_LOG_MAX) : [];
  } catch { return []; }
}

export function recordError(storage, { kind = "error", message, filename, lineno, stack } = {}, now = new Date()) {
  const text = scrubError(message);
  if (!text) return readErrors(storage);
  const entry = { at: now.toISOString().slice(0, 19) + "Z", kind: String(kind).slice(0, 20), message: text, source: sourceOf({ filename, lineno, stack }) };
  const list = [...readErrors(storage), entry].slice(-ERROR_LOG_MAX);
  try { storage?.setItem(ERROR_LOG_KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
  return list;
}

// What is appended to a note when the person chooses to attach it.
export function formatErrors(list) {
  return (list || []).map((item) => `${item.at} ${item.kind}: ${item.message}${item.source ? ` (${item.source})` : ""}`).join("\n");
}

function messageOf(value) {
  if (value instanceof Error) return { message: `${value.name}: ${value.message}`, stack: value.stack };
  if (typeof value === "string") return { message: value };
  try { return { message: JSON.stringify(value) }; } catch { return { message: String(value) }; }
}

export function installErrorCapture(target = typeof window === "undefined" ? null : window, storage = target?.sessionStorage) {
  if (!target?.addEventListener) return () => {};
  const onError = (event) => {
    const { message, stack } = event.error ? messageOf(event.error) : { message: event.message };
    recordError(storage, { kind: "error", message, stack, filename: event.filename, lineno: event.lineno });
  };
  const onRejection = (event) => recordError(storage, { kind: "rejection", ...messageOf(event.reason) });
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => { target.removeEventListener("error", onError); target.removeEventListener("unhandledrejection", onRejection); };
}

export function recordCaughtError(error, kind = "screen") {
  try { recordError(window.sessionStorage, { kind, ...messageOf(error) }); } catch { /* no window */ }
}
