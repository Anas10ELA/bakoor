// Turns a failed save into something a person (and support) can act on.
// Base44 SDK errors carry `status`, `code` and the server's `data`; other
// errors (offline guard, network, a bug in the app) only have a message.
export function describeSaveError(error) {
  const status = Number(error?.status ?? error?.response?.status) || null;
  const code = error?.code ? String(error.code) : null;
  const data = error?.data ?? error?.response?.data ?? null;
  const serverMessage = typeof data === "string"
    ? data
    : data?.message || data?.detail || data?.error || (Array.isArray(data?.errors) ? data.errors.map((item) => item?.message || item).join("; ") : "");
  const message = String(serverMessage || error?.message || error || "unknown error").slice(0, 300);
  const detail = [status && `HTTP ${status}`, code && code !== String(status) && code, message].filter(Boolean).join(" · ");
  return { status, code, data, message, detail, offline: code === "OFFLINE_READ_ONLY" };
}

// Logged with a fixed prefix so it can be found in the browser console or a
// remote log viewer; never includes the payload's personal values.
export function logSaveError(context, error, fields = []) {
  const info = describeSaveError(error);
  try {
    // eslint-disable-next-line no-console
    console.error(`[Bakoor] ${context} failed: ${info.detail}`, { status: info.status, code: info.code, response: info.data, fields, error });
  } catch { /* console unavailable */ }
  return info;
}
