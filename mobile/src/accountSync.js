import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { createSyncedRecords } from "@/lib/offlineSync";

// When the account's copy on the phone talks to the server (letter U; the
// copy itself is src/lib/offlineSync.js). A change made here is sent a
// moment later, gathered with the next ones; the account is read again on
// opening, on coming back to the app, and every minute while something
// waits. backend.js gives it Appwrite; backend.web.js, the preview's store.
const IDLE = Object.freeze({ state: "synced", pending: 0, rejected: 0, pulledAt: null, hasCopy: true });
const SEND_AFTER_MS = 1500;
const RETRY_EVERY_MS = 60000;

export function createAccountSync({ storage, remoteFor, newId }) {
  let open = null;
  const statusListeners = new Set();
  const changeListeners = new Set();
  const tellStatus = (event) => statusListeners.forEach((listener) => listener(event));

  function sendSoon() {
    clearTimeout(open.soon);
    const engine = open.engine;
    open.soon = setTimeout(() => { engine.sync({ pullAfter: false }); }, SEND_AFTER_MS);
  }

  function close({ forget = false } = {}) {
    if (!open) return;
    if (forget) open.engine.clear();
    open.unsubscribe();
    open.appState?.remove();
    clearInterval(open.every);
    clearTimeout(open.soon);
    open = null;
    tellStatus(IDLE);
  }

  function openFor(userId) {
    if (open?.userId === userId) { syncNow(); return; }
    close();
    const engine = createSyncedRecords({ storage, scope: userId, remote: remoteFor(userId), newId });
    open = { userId, engine };
    open.unsubscribe = engine.subscribe((event) => {
      if (event.wrote) sendSoon();
      tellStatus(event);
      if (event.dataChanged) changeListeners.forEach((listener) => listener());
    });
    open.appState = AppState.addEventListener?.("change", (next) => { if (next === "active") syncNow(); });
    open.every = setInterval(() => { if (["pending", "offline"].includes(engine.status().state)) syncNow(); }, RETRY_EVERY_MS);
    syncNow();
  }

  // Send what waits and read the account again; safe to call any time.
  function syncNow() {
    return open ? open.engine.sync() : Promise.resolve(IDLE);
  }
  const status = () => (open ? open.engine.status() : IDLE);

  function records() {
    if (!open) throw Object.assign(new Error("ACCOUNT_REQUIRED"), { code: "ACCOUNT_REQUIRED" });
    return open.engine;
  }

  // The sync state for a screen: { state, pending, rejected, pulledAt }.
  function useSyncStatus() {
    const [value, setValue] = useState(status);
    useEffect(() => {
      const listener = () => setValue(status());
      statusListeners.add(listener);
      listener();
      return () => { statusListeners.delete(listener); };
    }, []);
    return value;
  }

  // The account read back brought something new (another phone's edits;
  // the website's only once it uses Appwrite): screens read their data again.
  function onAccountChange(listener) {
    changeListeners.add(listener);
    return () => { changeListeners.delete(listener); };
  }

  return {
    open: openFor,
    close,
    records,
    syncNow,
    status,
    useSyncStatus,
    onAccountChange,
    rejectedChanges: () => (open ? open.engine.rejectedChanges() : []),
    clearRejected: () => open?.engine.clearRejected(),
  };
}
