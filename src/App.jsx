import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, LogOut, RotateCcw, WifiOff } from "lucide-react";
// The account platform: Appwrite (accountClient.js).
import { client as account, forgetSession, hasSavedSession } from "@/api/accountClient";
import Dashboard from "@/components/Dashboard";
import { BakoorMark } from "@/components/BakoorLogo";
import { initialDemoState } from "@/data/demoData";
import { t } from "@/lib/i18n";
import { taskProgress } from "@/lib/dayMemory";
import { isExpiredSession, listAllRecords } from "@/lib/reliability";
import { collectAccountExport, downloadJson, exportFileName, exportRecordCount } from "@/lib/accountExport";
import { OfflineError, clearOfflineSnapshot, looksOffline, readOfflineSnapshot, saveOfflineSnapshot } from "@/lib/offlineSnapshot";
import { ZAID_SCHEMA } from "@/lib/zaid";
import { clearPending, readBlueprintHash, readPending, savePending, starterBlueprint } from "@/lib/blueprint";
import { clearAccountDevice, clearDeletedAccountDevice, pendingChangeKeys } from "@/lib/signOut";
import { getLocalDate } from "@/lib/dayPath";
import { carryCount, demoCarryOver, findInAccount, readCarryFlag, readDemoState, relinkBlock, writeCarryFlag } from "@/lib/demoCarry";

function deviceStorage() {
  try { return window.localStorage; } catch { return null; }
}

const DEMO_STORAGE_KEY = "bakoor-demo-state-v5";
const AuthScreen = lazy(() => import("@/components/AuthScreen"));
const DEMO_SESSION_KEY = "bakoor-demo-session";
const SHOWCASE_PLAN_KEY = "bakoor-day-plans-demo-v1:showcase";
const SHOWCASE_OUTBOX_PREFIX = "bakoor-plan-outbox-v1:6a578ee7ef5ff0c842e34f57%3Ademo%3Ashowcase:";
const THEME_STORAGE_KEY = "bakoor-theme";
const LANGUAGE_STORAGE_KEY = "bakoor-language";
const EMPTY_DATA = { tasks: [], blocks: [], habits: [], habitLogs: [], goals: [], reviews: [], preferences: [] };

function getStoredDemoState() {
  try {
    const stored = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!stored) return initialDemoState;
    const parsed = JSON.parse(stored);
    return {
      ...initialDemoState,
      ...parsed,
      tasks: parsed.tasks || initialDemoState.tasks,
      blocks: parsed.blocks || initialDemoState.blocks,
      habits: parsed.habits || [],
      habitLogs: parsed.habitLogs || [],
      goals: parsed.goals || [],
      reviews: parsed.reviews || [],
      preferences: parsed.preferences || initialDemoState.preferences,
    };
  } catch {
    return initialDemoState;
  }
}

function resolveTheme(preference) {
  if (preference === "day") return "day";
  if (preference === "night") return "night";
  if (preference === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day";
  }
  const hour = new Date().getHours();
  return hour >= 18 || hour < 5 ? "night" : "day";
}

function localRecord(data) {
  return {
    ...data,
    id: data.id || (window.crypto?.randomUUID?.() ?? `local-${Date.now()}`),
    created_date: data.created_date || new Date().toISOString(),
  };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState("");
  const [user, setUser] = useState(null);
  const [isDemo, setIsDemo] = useState(false);
  const [isShowcase, setIsShowcase] = useState(false);
  // A shared routine (#bp=… link): kept for this visit until it is added or
  // closed, also across sign-in. The hash leaves the address bar at once.
  const [pendingBlueprint, setPendingBlueprint] = useState(() => {
    const store = (() => { try { return window.sessionStorage; } catch { return null; } })();
    // index.html keeps the link's hash before anything tidies the address.
    const kept = (() => { try { const value = store?.getItem("bakoor-blueprint-link"); store?.removeItem("bakoor-blueprint-link"); return value; } catch { return null; } })();
    const fromLink = readBlueprintHash(window.location.hash) || readBlueprintHash(kept);
    if (fromLink) {
      savePending(store, fromLink);
      try { window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`); } catch { /* the hash stays */ }
      return fromLink;
    }
    return readPending(store);
  });
  // A link opened while Bakoor is already open (only the "#" part changes).
  useEffect(() => {
    const onHash = () => {
      const fromLink = readBlueprintHash(window.location.hash);
      if (!fromLink) return;
      try { savePending(window.sessionStorage, fromLink); } catch { /* shown this visit */ }
      try { window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`); } catch { /* the hash stays */ }
      setPendingBlueprint(fromLink);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // Launch L2: one of Bakoor's own templates, opened like a shared link.
  const openStarter = (template) => {
    const blueprint = starterBlueprint(template);
    if (!blueprint) return;
    try { savePending(window.sessionStorage, blueprint); } catch { /* shown this visit */ }
    setPendingBlueprint(blueprint);
  };
  const finishBlueprint = () => {
    try { clearPending(window.sessionStorage); } catch { /* nothing kept */ }
    setPendingBlueprint(null);
  };
  const [dataState, setDataState] = useState(EMPTY_DATA);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState("");
  const [dataReady, setDataReady] = useState(false);
  // When set, the app shows the copy saved on this device (read only) and
  // this is when that copy was saved.
  const [offlineSince, setOfflineSince] = useState(null);
  const dataRef = useRef(dataState);
  const syncQueue = useRef(Promise.resolve());
  const loadVersion = useRef(0);
  dataRef.current = dataState;
  const [theme, setTheme] = useState(() => window.localStorage.getItem(THEME_STORAGE_KEY) || "auto");
  const [language, setLanguage] = useState(() => window.localStorage.getItem(LANGUAGE_STORAGE_KEY) || "ar");

  const restoreSession = useCallback(async () => {
    setBooting(true);
    setBootError("");
    try {
      const restored = await account.auth.me();
      if (!restored?.id) throw new Error("INVALID_SESSION_RESPONSE");
      setUser(restored);
    } catch (error) {
      if (isExpiredSession(error)) {
        forgetSession();
        clearOfflineSnapshot(deviceStorage());
        setUser(null);
        return;
      }
      // No connection: open the copy saved on this device, read only.
      const saved = Number(error?.status) === 403 ? null : readOfflineSnapshot(deviceStorage());
      if (saved && looksOffline(error)) {
        setUser(saved.user);
        setDataState(saved.data);
        setDataReady(true);
        setOfflineSince(saved.savedAt);
        return;
      }
      setBootError(Number(error?.status) === 403 ? "sessionAccessError" : "sessionNetworkError");
    } finally { setBooting(false); }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryShowcase = params.get("showcase") === "1";
    const queryDemo = params.get("demo") === "1";
    const storedDemo = window.sessionStorage.getItem(DEMO_SESSION_KEY) === "true";

    if (queryShowcase || queryDemo || storedDemo) {
      // AUDIT.md A-26: a demo opened by its link stays a demo for this tab, so a
      // template link opened next (without ?demo=1) lands in the demo, not on sign-in.
      if (queryDemo) { try { window.sessionStorage.setItem(DEMO_SESSION_KEY, "true"); } catch { /* this visit only */ } }
      setIsDemo(true);
      setIsShowcase(queryShowcase);
      setDataState(queryShowcase ? initialDemoState : getStoredDemoState());
      setBooting(false);
      return;
    }

    if (!hasSavedSession()) {
      setBooting(false);
      return;
    }

    restoreSession();

    return () => account.cleanup();
  }, [restoreSession]);

  useEffect(() => {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    document.documentElement.dataset.theme = resolveTheme(theme);
    document.documentElement.style.colorScheme = resolveTheme(theme) === "night" ? "dark" : "light";

    if (theme !== "auto" && theme !== "system") return undefined;
    const timer = window.setInterval(() => {
      document.documentElement.dataset.theme = resolveTheme(theme);
    }, 60000);
    return () => window.clearInterval(timer);
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  useEffect(() => {
    if (!isDemo || isShowcase) return;
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(dataState));
  }, [dataState, isDemo, isShowcase]);

  const loadRemoteData = useCallback(async () => {
    if (!user || isDemo) return;
    const version = ++loadVersion.current;
    setDataLoading(true);
    setDataError("");
    try {
      const [tasks, blocks, habits, habitLogs, goals, reviews, preferences] = await Promise.all([
        listAllRecords(account.entities.Task),
        listAllRecords(account.entities.TimeBlock),
        listAllRecords(account.entities.Habit),
        listAllRecords(account.entities.HabitLog),
        listAllRecords(account.entities.Goal),
        listAllRecords(account.entities.DailyReview),
        listAllRecords(account.entities.UserPreference, { sort: "-created_date" }),
      ]);
      if (version !== loadVersion.current) return;
      setDataState({ tasks, blocks, habits, habitLogs, goals, reviews, preferences });
      setDataReady(true);
      setOfflineSince(null);
    } catch (error) {
      if (version !== loadVersion.current) return;
      // Offline with a saved copy for this user: show it instead of an error.
      const saved = looksOffline(error) ? readOfflineSnapshot(deviceStorage(), { userId: user.id }) : null;
      if (saved) {
        setDataState(saved.data);
        setDataReady(true);
        setOfflineSince(saved.savedAt);
      } else setDataError(t(language, "remoteDataError"));
    } finally {
      if (version === loadVersion.current) setDataLoading(false);
    }
  }, [user, language, isDemo]);

  useEffect(() => {
    loadRemoteData();
    return () => { loadVersion.current++; };
  }, [loadRemoteData]);

  // Back online: retry what failed while offline, without a tap. A session
  // opened from the saved copy is confirmed with the server first.
  useEffect(() => {
    const retry = () => {
      if (bootError === "sessionNetworkError") restoreSession();
      else if (offlineSince) {
        // Quietly, so the open screen is not replaced by the loading screen.
        account.auth.me()
          .then((restored) => { if (restored?.id) setUser(restored); else throw new Error("INVALID_SESSION_RESPONSE"); })
          .catch((error) => {
            if (!isExpiredSession(error)) return;
            forgetSession();
            clearOfflineSnapshot(deviceStorage());
            setOfflineSince(null);
            setUser(null);
          });
      }
      else if (dataError) loadRemoteData();
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [bootError, dataError, offlineSince, restoreSession, loadRemoteData]);

  // Keep the on-device copy current with what the account shows (only real
  // data loaded from the server, never the demo, never while offline).
  // Once sign-out has started, a save still waiting here must not write the
  // account's copy back after it was cleared (AUDIT.md A-02).
  const signingOut = useRef(false);
  useEffect(() => {
    if (isDemo || !user?.id || !dataReady || offlineSince) return undefined;
    const timer = window.setTimeout(() => { if (!signingOut.current) saveOfflineSnapshot(deviceStorage(), user, dataState); }, 800);
    return () => window.clearTimeout(timer);
  }, [dataState, dataReady, isDemo, offlineSince, user]);

  // Launch batch 1: what the visitor built in the demo on this device is
  // offered once to the account (src/lib/demoCarry.js).
  const [carryOffer, setCarryOffer] = useState(null);
  useEffect(() => {
    if (isDemo || !user?.id || !dataReady || offlineSince) return;
    const store = deviceStorage();
    if (readCarryFlag(store, user.id)) return;
    const offer = demoCarryOver(readDemoState(store), { today: getLocalDate(), account: dataRef.current });
    if (carryCount(offer)) setCarryOffer(offer);
  }, [isDemo, user?.id, dataReady, offlineSince]);

  const collectionConfig = useMemo(
    () => ({
      task: { key: "tasks", entity: "Task" },
      block: { key: "blocks", entity: "TimeBlock" },
      habit: { key: "habits", entity: "Habit" },
      habitLog: { key: "habitLogs", entity: "HabitLog" },
      goal: { key: "goals", entity: "Goal" },
      review: { key: "reviews", entity: "DailyReview" },
      preference: { key: "preferences", entity: "UserPreference" },
    }),
    []
  );

  // The saved copy is read only: a change made offline would be lost, so it
  // is refused with a clear reason instead.
  const addRecord = async (type, payload) => {
    const config = collectionConfig[type];
    if (!config) return null;
    if (offlineSince && !isDemo) throw new OfflineError(t(language, "offlineWriteBlocked"));
    const created = isDemo
      ? localRecord(payload)
      : await account.entities[config.entity].create(payload);
    setDataState((current) => ({ ...current, [config.key]: [...(current[config.key] || []), created] }));
    return created;
  };

  const updateRecord = async (type, id, changes) => {
    const config = collectionConfig[type];
    if (!config) return null;
    if (offlineSince && !isDemo) throw new OfflineError(t(language, "offlineWriteBlocked"));
    const updated = isDemo
      ? { ...(dataState[config.key] || []).find((item) => item.id === id), ...changes }
      : await account.entities[config.entity].update(id, changes);
    setDataState((current) => ({
      ...current,
      [config.key]: (current[config.key] || []).map((item) => (item.id === id ? { ...item, ...updated } : item)),
    }));
    return updated;
  };

  // Undo of something just created (Zaid's booking): the record goes away.
  const deleteRecord = async (type, id) => {
    const config = collectionConfig[type];
    if (!config) return;
    if (offlineSince && !isDemo) throw new OfflineError(t(language, "offlineWriteBlocked"));
    if (!isDemo) await account.entities[config.entity].delete(id);
    setDataState((current) => ({ ...current, [config.key]: (current[config.key] || []).filter((item) => item.id !== id) }));
  };

  // «زيد»: one answer from the AI (no key in the app; switched off: on Appwrite it needs a function of its own). The
  // prompt carries prayer windows and habit titles only, never the e-mail.
  const askZaid = async (prompt) => {
    const fail = (code) => Object.assign(new Error(code), { code });
    if (isDemo) throw fail("DEMO");
    if (offlineSince || (typeof navigator !== "undefined" && navigator.onLine === false)) throw fail("OFFLINE");
    try {
      const result = await account.integrations.Core.InvokeLLM({ prompt, model: "gemini_3_flash", response_json_schema: ZAID_SCHEMA });
      return result && typeof result === "object" && !("reply" in result) && (result.response || result.data) ? (result.response || result.data) : result;
    } catch (error) {
      console.warn("[bakoor] Zaid did not answer", error?.status || "", error?.message || error);
      throw looksOffline(error) ? fail("OFFLINE") : error;
    }
  };

  // Habits, then tasks (a block linked to a task follows its new id), then
  // blocks. What already reached the account is skipped, so a retry after a
  // failure never doubles anything.
  const carryDemo = async (offer) => {
    const newIds = new Map();
    for (const [type, list] of [["habit", offer.habits], ["task", offer.tasks], ["block", offer.blocks]]) {
      for (const { from, record } of list) {
        const payload = type === "block" ? relinkBlock(record, newIds) : record;
        const created = findInAccount(type, payload, dataRef.current) || await addRecord(type, payload);
        if (type === "task" && created?.id) newIds.set(from, created.id);
      }
    }
    writeCarryFlag(deviceStorage(), user.id, "done");
  };
  const closeCarry = () => {
    if (carryOffer && readCarryFlag(deviceStorage(), user?.id) !== "done") writeCarryFlag(deviceStorage(), user?.id, "declined");
    setCarryOffer(null);
  };

  const enterDemo = () => {
    window.sessionStorage.setItem(DEMO_SESSION_KEY, "true");
    setDataState(getStoredDemoState());
    setIsShowcase(false);
    setIsDemo(true);
  };

  const syncDayPlan = (snapshot, date) => {
    const sync = async () => {
      const updates = taskProgress(snapshot, dataRef.current.tasks, date);
      for (const update of updates) {
        const task = dataRef.current.tasks.find((item) => item.id === update.id);
        if (Object.entries(update.changes).every(([key, value]) => (key === "actual_minutes" ? Number(task?.[key] || 0) : task?.[key]) === value)) continue;
        await updateRecord("task", update.id, update.changes);
      }
      for (const payload of Object.values(snapshot.habit_results || {})) {
        const records = isDemo ? dataRef.current.habitLogs : await account.entities.HabitLog.filter({ habit_id: payload.habit_id, log_date: payload.log_date });
        const existing = records.find((item) => item.habit_id === payload.habit_id && item.log_date === payload.log_date);
        if (existing && Object.entries(payload).every(([key, value]) => existing[key] === value)) continue;
        if (existing) await updateRecord("habitLog", existing.id, payload);
        else await addRecord("habitLog", payload);
      }
    };
    const result = syncQueue.current.catch(() => {}).then(sync);
    syncQueue.current = result;
    return result;
  };

  // Downloads a complete copy of the account's data (fresh from the server,
  // all pages, DayPlan history included). The demo exports its local data.
  const exportData = async () => {
    const offline = () => Object.assign(new Error("OFFLINE"), { code: "OFFLINE" });
    let payload;
    if (isDemo) {
      const current = dataRef.current;
      const local = { UserPreference: current.preferences, Task: current.tasks, TimeBlock: current.blocks, Habit: current.habits, HabitLog: current.habitLogs, Goal: current.goals, DailyReview: current.reviews, DayPlan: [] };
      const entities = Object.fromEntries(Object.keys(local).map((name) => [name, name]));
      payload = await collectAccountExport({ entities, list: (name) => local[name] || [], user: null, demo: true });
    } else {
      if (offlineSince || (typeof navigator !== "undefined" && navigator.onLine === false)) throw offline();
      try {
        payload = await collectAccountExport({ entities: account.entities, list: (entity) => listAllRecords(entity), user });
      } catch (error) {
        throw looksOffline(error) ? offline() : error;
      }
    }
    downloadJson(payload, exportFileName(new Date(), isDemo), window);
    return { count: exportRecordCount(payload) };
  };

  // «أرسل ملاحظة»: saved to the Feedback entity (only the admin reads all).
  // A demo has no account to send from; the sheet offers to create one.
  const sendFeedback = async (record) => {
    const fail = (code) => Object.assign(new Error(code), { code });
    if (isDemo) throw fail("DEMO");
    if (offlineSince || (typeof navigator !== "undefined" && navigator.onLine === false)) throw fail("OFFLINE");
    try {
      return await account.entities.Feedback.create({ ...record, app_version: typeof __BAKOOR_BUILD__ === "string" ? __BAKOOR_BUILD__ : "" });
    } catch (error) {
      console.warn("[bakoor] feedback not sent", error?.status || "", error?.message || error);
      throw looksOffline(error) ? fail("OFFLINE") : error;
    }
  };

  // «احذف حسابي الآن» (accountDeletion.js): the function deletes the account
  // and its rows; then this device forgets it, as signing out does, without
  // asking about unsent changes (they belonged to the deleted account).
  const deleteAccount = async () => {
    const fail = (code) => Object.assign(new Error(code), { code });
    if (isDemo) throw fail("DEMO");
    if (offlineSince || (typeof navigator !== "undefined" && navigator.onLine === false)) throw fail("OFFLINE");
    return account.deleteAccount();
  };
  const leaveDeletedAccount = () => {
    const store = deviceStorage();
    signingOut.current = true;
    clearOfflineSnapshot(store);
    clearDeletedAccountDevice(store, user?.id, (() => { try { return window.sessionStorage; } catch { return null; } })());
    account.auth.logout(window.location.origin);
  };

  // From a demo or the showcase to the sign-up form.
  const startSignUp = () => {
    window.sessionStorage.removeItem(DEMO_SESSION_KEY);
    window.location.assign("/?signup=1");
  };

  const exitApp = () => {
    if (isShowcase) {
      window.sessionStorage.removeItem(SHOWCASE_PLAN_KEY);
      Object.keys(window.sessionStorage).filter((key) => key.startsWith(SHOWCASE_OUTBOX_PREFIX)).forEach((key) => window.sessionStorage.removeItem(key));
      window.location.reload();
      return;
    }
    if (isDemo) {
      window.sessionStorage.removeItem(DEMO_SESSION_KEY);
      setIsDemo(false);
      setIsShowcase(false);
      setDataState(EMPTY_DATA);
      setDataReady(false);
      return;
    }
    // Signing out removes the account's data kept on this device (privacy.html):
    // the offline copy, unsent changes, the focus session and the city. Unsent
    // changes would be lost, so the person decides first.
    const store = deviceStorage();
    const pending = pendingChangeKeys(store, user?.id).length;
    if (pending && !window.confirm(t(language, "signOutPendingConfirm"))) return;
    signingOut.current = true;
    clearOfflineSnapshot(store);
    clearAccountDevice(store, user?.id, (() => { try { return window.sessionStorage; } catch { return null; } })());
    account.auth.logout(window.location.origin);
  };

  if (booting) {
    return (
      <div className="app-boot is-launch" dir={language === "ar" ? "rtl" : "ltr"} role="status">
        <img className="boot-icon" src="/brand/bakoor-icon-192.webp" width="96" height="96" alt="" />
        <span className="boot-progress"><Loader2 className="spin" size={18} aria-hidden="true" />{t(language, "loading")}</span>
      </div>
    );
  }

  if (bootError) return <main className="app-boot session-recovery" dir={language === "ar" ? "rtl" : "ltr"}>
    <BakoorMark className="boot-mark" /><WifiOff size={26} />
    <h1>{t(language, "sessionRecoveryTitle")}</h1><p role="alert">{t(language, bootError)}</p>
    <button type="button" className="primary-button" onClick={restoreSession}><RotateCcw size={18} />{t(language, "memoryRetry")}</button>
    <button type="button" className="secondary-button" onClick={() => { clearOfflineSnapshot(deviceStorage()); account.auth.logout(window.location.origin); }}><LogOut size={18} />{t(language, "logout")}</button>
  </main>;

  if (!user && !isDemo) {
    return <Suspense fallback={<div className="app-boot"><Loader2 className="spin" size={22} /><span>{t(language, "loading")}</span></div>}><AuthScreen language={language} onLanguageChange={setLanguage} onAuthenticated={setUser} onDemo={enterDemo} blueprint={pendingBlueprint} /></Suspense>;
  }

  return (
    <Dashboard
      key={isShowcase ? "showcase" : isDemo ? "demo" : user.id}
      user={user}
      isDemo={isDemo}
      isShowcase={isShowcase}
      tasks={dataState.tasks}
      blocks={dataState.blocks}
      habits={dataState.habits}
      habitLogs={dataState.habitLogs || []}
      goals={dataState.goals}
      reviews={dataState.reviews || []}
      preferences={dataState.preferences || []}
      dataLoading={dataLoading}
      dataReady={isDemo || dataReady}
      dataError={dataError}
      offlineSince={isDemo ? null : offlineSince}
      theme={theme}
      language={language}
      onLanguageChange={setLanguage}
      onThemeChange={setTheme}
      onExit={exitApp}
      onAddTask={(payload) => addRecord("task", payload)}
      onUpdateTask={(id, changes) => updateRecord("task", id, changes)}
      onAddBlock={(payload) => addRecord("block", payload)}
      onAddHabit={(payload) => addRecord("habit", payload)}
      onUpdateHabit={(id, changes) => updateRecord("habit", id, changes)}
      onAddHabitLog={(payload) => addRecord("habitLog", payload)}
      onUpdateHabitLog={(id, changes) => updateRecord("habitLog", id, changes)}
      onAddReview={(payload) => addRecord("review", payload)}
      onUpdateReview={(id, changes) => updateRecord("review", id, changes)}
      onAddPreference={(payload) => addRecord("preference", payload)}
      onUpdatePreference={(id, changes) => updateRecord("preference", id, changes)}
      onReload={loadRemoteData}
      onSyncDayPlan={syncDayPlan}
      onExportData={exportData}
      onSendFeedback={sendFeedback}
      onDeleteAccount={isDemo ? null : deleteAccount}
      onAccountDeleted={leaveDeletedAccount}
      onAskZaid={askZaid}
      blueprint={pendingBlueprint}
      onBlueprintDone={finishBlueprint}
      onDeleteHabit={(id) => deleteRecord("habit", id)}
      onDeleteTask={(id) => deleteRecord("task", id)}
      onCreateAccount={isDemo ? startSignUp : null}
      carryOffer={carryOffer}
      onOpenStarter={openStarter}
      onCarry={carryDemo}
      onCloseCarry={closeCarry}
    />
  );
}
