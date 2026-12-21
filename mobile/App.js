import { useCallback, useEffect, useRef, useState } from "react";
import "./src/fonts";
import { StatusBar } from "expo-status-bar";
import { AppState, Image, Linking, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, CloudOff, Focus, Repeat2, UserRound } from "./src/icons";
import { getLocalDate, getTomorrowDate } from "@/lib/dayPath";
import { canOpenDay } from "@/lib/weekStrip";
import { t } from "@/lib/i18n";
import { prayerRequest } from "@/lib/liveDay";
import { applyOffsets, normalizeRules } from "@/lib/prayerRules";
import { habitCount } from "@/lib/blueprint";
import { profileName } from "@/lib/profile";
import { carryCount, demoCarryOver, findInAccount, readCarryFlag, relinkBlock, writeCarryFlag } from "@/lib/demoCarry";
import { demoCarryState } from "@/lib/localRecords";
import { needsQuickStart } from "@/lib/quickStart";
import { travelledTo } from "@/lib/geolocation";
import { blueprintFromUrl, blueprintRecords, forkPreviewFor } from "@/lib/weekRoutine";
import { incomingFromShare, incomingFromUrl } from "@/lib/incomingTask";
import { useShareIntent } from "expo-share-intent";
import { eveningSetting, prayerDoneFromResponse, reminderDates } from "@/lib/reminderPlan";
import { liveSegments } from "@/lib/liveBlock";
import { widgetStates } from "@/lib/widgetDay";
import { clearDemo, createRecord, currentUser, deleteRecord, demoStore, savePreference, signInAgain, signOut, useSyncStatus } from "./src/backend";
import { storage, todayTimes } from "./src/prayerTimes";
import { quietDeviceLocation } from "./src/location";
import DemoCarrySheet from "./src/DemoCarry";
import { ForkSheet } from "./src/Blueprints";
import { feedback } from "./src/feedback";
import { notify, readInputs, rememberInputs, saveReminderSettings, stopReminders, syncReminders } from "./src/reminders";
// Defines the daily renewal of the reminders; it must run at start-up.
import { keepRenewing, stopRenewing } from "./src/reminderTask";
import { liveSetting, liveSupported, showLive, stopLive } from "./src/live";
import { clearWidget, showWidget, widgetSupported } from "./src/widget";
import { stopQuiet } from "./src/focusQuiet";
import { useDay } from "./src/useDay";
import SignIn from "./src/SignIn";
import DayScreen from "./src/DayScreen";
import NowScreen from "./src/NowScreen";
import FocusScreen from "./src/FocusScreen";
import { useFocus } from "./src/useFocus";
import WeekStrip from "./src/WeekStrip";
import HabitsScreen from "./src/HabitsScreen";
import AccountScreen from "./src/AccountScreen";
import { CrashNotice, ErrorBoundary } from "./src/CrashNotice";
import { clearCrash, lastCrash } from "./modules/bakoor-crash";
import SleepScreen from "./src/SleepScreen";
import QuickStart from "./src/QuickStart";
import FingerprintScreen from "./src/FingerprintScreen";
import { colors, isNight } from "./src/theme";
import { Row, Txt } from "./src/ui";
import { lang, styleSheet, useLang } from "./src/lang";
import { useTheme } from "./src/appearance";

// The app shell (DESIGN.md, Layout): a 56 header with the mark, the screen,
// and the floating bottom bar (the website's workspace nav). M2 so far:
// «الآن», «يومي» and «حسابي»; «العادات» joins the bar when it is built
// (docs/native-app-plan.md §4).
export default function App() {
  // A new language (letter S) or theme (letter T) redraws everything, in
  // its words and direction, or its colours.
  const language = useLang();
  const theme = useTheme();
  return (
    <SafeAreaProvider>
      <Root key={`${language}-${theme}`} />
    </SafeAreaProvider>
  );
}

// The tab open when the language changed, so the redraw stays there.
let lastTab = "now";
// How often, at most, the phone's position is checked for travel (letter V).
const TRAVEL_CHECK_MS = 30 * 60 * 1000;

function Root() {
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState(undefined);
  useEffect(() => { currentUser().then(setUser); }, []);
  // The last crash's text, shown once before anything else (modules/bakoor-crash).
  const [crash, setCrash] = useState(lastCrash);
  // A template link (letter N), opened with the app or while it runs; kept
  // through sign-in and shown once the day can be read.
  const [blueprint, setBlueprint] = useState(null);
  // A task from outside «يومي» (letter W): the icon's shortcuts
  // (bakoor://add) or text shared from another app. Kept like a template
  // link through sign-in, then it fills the add form; nothing is saved here.
  const [incoming, setIncoming] = useState(null);
  useEffect(() => {
    const open = (url) => {
      const found = blueprintFromUrl(url);
      if (found) setBlueprint(found);
      const add = incomingFromUrl(url);
      if (add) setIncoming({ ...add, at: Date.now() });
    };
    Linking.getInitialURL().then(open).catch(() => {});
    const subscription = Linking.addEventListener("url", ({ url }) => open(url));
    return () => subscription.remove();
  }, []);
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent();
  useEffect(() => {
    if (!hasShareIntent) return;
    const shared = incomingFromShare(shareIntent);
    if (shared) setIncoming({ ...shared, at: Date.now() });
    resetShareIntent();
  }, [hasShareIntent]);

  if (crash) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.canvas, paddingTop: insets.top }]}>
        <CrashNotice text={crash} onDone={() => { clearCrash(); setCrash(null); }} />
        <StatusBar style={isNight() ? "light" : "dark"} />
      </View>
    );
  }

  if (user === undefined) {
    // Launch: the icon centred on the dawn ink, like the website's first paint.
    return (
      <View style={[styles.flex, styles.launch]}>
        <Image source={require("./assets/bakoor-icon.png")} style={styles.launchIcon} accessibilityLabel={t(lang(), "appName")} />
        <StatusBar style="light" />
      </View>
    );
  }
  return (
    <View style={[styles.flex, { backgroundColor: colors.canvas, paddingTop: insets.top }]}>
      <ErrorBoundary>
      {user ? <Signed key={user.$id} user={user} insets={insets} blueprint={blueprint} incoming={incoming} onIncoming={setIncoming} onOpenBlueprint={setBlueprint} onBlueprintDone={() => setBlueprint(null)} onSignInAgain={() => signInAgain().then(() => setUser(null))} onSignOut={() => Promise.all([stopReminders(), stopRenewing(), stopLive(), clearWidget(), stopQuiet()]).finally(() => signOut().then(() => { lastTab = "now"; setUser(null); }))} /> : <SignIn onSignedIn={setUser} />}
      </ErrorBoundary>
      <StatusBar style={isNight() ? "light" : "dark"} />
    </View>
  );
}

// Device flags the website's demo carry-over reads and writes (MMKV).
const flags = { getItem: (key) => storage.getString(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.remove(key) };

// Labels are read when drawn, in the language of the moment (letter S).
const TABS = [
  { key: "now", label: "navNow", Icon: Focus },
  { key: "day", label: "navDayShort", Icon: CalendarDays },
  { key: "habits", label: "navHabitsShort", Icon: Repeat2 },
  { key: "account", label: "navAccount", Icon: UserRound },
];

// Offline, or signed out elsewhere (letter U): a quiet pill in the header,
// to «حسابي» › المزامنة. Offline is not an error, so it is not coral.
function SyncBadge({ onPress }) {
  const { state } = useSyncStatus();
  if (state !== "offline" && state !== "session") return null;
  const label = t(lang(), state === "offline" ? "syncOfflineBadge" : "syncSessionBadge");
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={[styles.syncBadge, { backgroundColor: state === "offline" ? colors.indigoSoft : colors.coralSoft }]}>
      <CloudOff size={14} color={state === "offline" ? colors.muted : colors.coral} />
      <Txt size="meta" weight={700} color={state === "offline" ? colors.muted : colors.coral}>{label}</Txt>
    </Pressable>
  );
}

function Signed({ user, insets, blueprint, incoming = null, onIncoming, onOpenBlueprint, onBlueprintDone, onSignOut, onSignInAgain }) {
  // Bakoor plans today and tomorrow; the week strip picks which one «يومي» shows.
  const today = getLocalDate();
  const tomorrow = getTomorrowDate();
  const [selected, setSelected] = useState(today);
  // Today, tomorrow, or a past day to put right (post-beta batch 1).
  const date = canOpenDay(selected, today, tomorrow) ? selected : today;
  const todayDay = useDay(user, today);
  const otherDay = useDay(user, date === today ? null : date);
  const day = date === today ? todayDay : otherDay;
  // Focus mode belongs to today, whichever tab it was started from.
  const focus = useFocus(user, todayDay);
  // Focus opens paused after a restart, so a Do Not Disturb Bakoor turned on
  // before the app was closed is put back now (letter Y).
  useEffect(() => { stopQuiet(); }, []);
  const [tab, setTab] = useState(lastTab);
  useEffect(() => { lastTab = tab; }, [tab]);
  const barHeight = 82 + Math.max(insets.bottom, 8) + 8;
  const openToday = () => { setSelected(today); setTab("day"); };
  // After «راجع يومي»: tomorrow's setup (the website's planTomorrow).
  const openTomorrow = (text) => { setSelected(tomorrow); setTab("day"); if (text) otherDay.notify(text); };

  // «مساعد النوم» (letter K), from «الآن» at the day's end, the planning
  // helper and «حسابي». Saving updates the account and rebuilds both days;
  // the nap after a short night goes into that day's path.
  const [sleepOpen, setSleepOpen] = useState(false);
  const openSleep = () => setSleepOpen(true);
  const saveSleep = async (changes) => {
    const current = todayDay.data?.preference || null;
    await savePreference(user, current, current ? changes : { ...changes, display_name: user.name || t(lang(), "appFriendName"), language: lang() });
    todayDay.reload();
    if (date !== today) otherDay.reload();
  };
  const addNap = async ({ date: napDate, start, end, title }) => {
    if (napDate === today) return todayDay.fillGap({ title, start, end });
    if (otherDay.date === napDate) return otherDay.fillGap({ title, start, end });
    const pad = (value) => String(Math.floor(value / 60) % 24).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
    return createRecord("TimeBlock", user, { title, block_type: "fixed", scheduled_date: napDate, start_time: pad(start), end_time: pad(end), duration_minutes: end - start, is_locked: true, generated_by: "user", color_key: "amber", linked_task_id: "", linked_task_title: "", relative_offset_minutes: 0 });
  };

  // The week of reminders (letter I): scheduled again when the account's
  // settings or the kept prayer times change, and when Bakoor comes back
  // to the front (a new day, a new month fetched).
  const preference = todayDay.data?.preference || null;
  const loaded = todayDay.data !== null;
  useEffect(() => {
    if (!loaded) return;
    rememberInputs({ request: prayerRequest(preference), rules: normalizeRules(preference?.prayer_rules), evening: eveningSetting(preference) });
    syncReminders().catch(() => {});
    keepRenewing();
  }, [loaded, preference, todayDay.timings]);
  // Travel (letter V, the website's rule): when the person chose the phone's
  // location and allowed it before, its position is checked quietly on
  // opening and on coming back to Bakoor, at most every 30 minutes, never
  // with a prompt. Moving more than 25 km updates the saved location, so
  // prayer times and reminders follow; an approved plan keeps its own zone.
  const travelCheckedAt = useRef(0);
  const usesDevice = preference?.location_source === "gps";
  useEffect(() => {
    if (!loaded || !usesDevice) return undefined;
    const check = async () => {
      if (Date.now() - travelCheckedAt.current < TRAVEL_CHECK_MS) return;
      travelCheckedAt.current = Date.now();
      const moved = travelledTo(preference, await quietDeviceLocation());
      if (!moved) return;
      try {
        await savePreference(user, preference, moved);
        if (!todayDay.editing) todayDay.reload();
        if (date !== today && !otherDay.editing) otherDay.reload();
        setToast({ text: t(lang(), "locationTravelUpdated") });
      } catch { /* the saved location stays in use */ }
    };
    check();
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") check(); });
    return () => subscription.remove();
  }, [loaded, usesDevice, preference]);
  const [liveTick, setLiveTick] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      syncReminders().catch(() => {});
      setLiveTick((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);

  // The live block (letter J): today's approved path, as saved (not a draft
  // being edited), handed to the phone, which counts down and moves on by
  // itself. Updated at once when a block is done or the path changes.
  const saved = todayDay.snapshot?.schedule || null;
  useEffect(() => {
    if (!liveSupported || !todayDay.ready) return;
    let cancelled = false;
    notify.permission().then((state) => {
      if (cancelled) return;
      if (!todayDay.head || todayDay.conflicts.length || !saved || !liveSetting() || state !== "granted") { stopLive(); return; }
      showLive(liveSegments({ schedule: saved, completedIds: todayDay.closedIds, planDate: today, zone: todayDay.snapshot?.timezone || null, language: lang() }));
    });
    return () => { cancelled = true; };
  }, [todayDay.ready, todayDay.head, todayDay.conflicts.length, saved, todayDay.closedIds, today, liveTick]);

  // The home-screen widget (letter X): the week's adhans (the reminders'
  // place and mosque minutes) and today's approved path, handed to the
  // phone, which moves from state to state by itself. Updated when a prayer
  // or block is done, the path or the settings change, or Bakoor comes back.
  const language = lang();
  useEffect(() => {
    if (!widgetSupported || !todayDay.ready) return;
    const inputs = readInputs();
    if (!inputs?.request) return;
    const days = reminderDates(today).map((date) => ({ date, ...(todayTimes(inputs.request, date) || {}) }));
    showWidget(widgetStates({ days, rules: inputs.rules, schedule: saved, completedIds: todayDay.closedIds, planDate: today, zone: todayDay.snapshot?.timezone || null, approved: Boolean(todayDay.head) && !todayDay.conflicts.length, language }));
  }, [todayDay.ready, todayDay.head, todayDay.conflicts.length, todayDay.timings, saved, todayDay.closedIds, today, liveTick, preference, language]);

  // A template (letter N): where each item would land in that day, by the
  // planner itself (the website's previewFork), then «أضف» saves habits or
  // that day's tasks, with «تراجع» for a few seconds.
  const author = profileName({ preference, user, isDemo: Boolean(user.demo) });
  const [forkBusy, setForkBusy] = useState(false);
  const [forkError, setForkError] = useState("");
  const [habitsVersion, setHabitsVersion] = useState(0);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), toast.undo ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  const previewFor = useCallback((items, forDate) => {
    const timings = forDate === today ? todayDay.timings : (() => {
      const kept = todayTimes(prayerRequest(preference), forDate);
      return kept ? applyOffsets(kept.timings, normalizeRules(preference?.prayer_rules).offsets) : null;
    })();
    return forkPreviewFor(items, { date: forDate, today, data: todayDay.data, timings, preference, rules: todayDay.rules, dayStart: preference?.day_start_time || "04:00", dayEnd: preference?.day_end_time || "23:00", language: lang() });
  }, [today, todayDay.data, todayDay.timings, todayDay.rules, preference]);
  const refreshAll = () => { todayDay.reload(); if (date !== today) otherDay.reload(); setHabitsVersion((value) => value + 1); };
  const addBlueprint = async (items, when) => {
    setForkBusy(true);
    setForkError("");
    try {
      const records = blueprintRecords(items, when, lang());
      const created = await Promise.all(records.map(({ entity, record }) => createRecord(entity, user, record)));
      feedback("success");
      onBlueprintDone();
      setToast({ text: t(lang(), "blueprintAdded", { items: habitCount(created.length, lang()) }), undo: { entity: records[0]?.entity, ids: created.map((record) => record?.id).filter(Boolean) } });
      refreshAll();
      // Show where it went: the habits, or that day in «يومي».
      if (when.mode === "date" && (when.date === today || when.date === tomorrow)) { setSelected(when.date); setTab("day"); }
      else if (when.mode !== "date") setTab("habits");
    } catch {
      setForkError(t(lang(), "blueprintAddError"));
    } finally {
      setForkBusy(false);
    }
  };
  const undoBlueprint = async () => {
    const pending = toast?.undo;
    setToast(null);
    if (!pending) return;
    try {
      for (const id of pending.ids) await deleteRecord(pending.entity, id);
      setToast({ text: t(lang(), "blueprintUndone") });
    } catch {
      setToast({ text: t(lang(), "blueprintAddError"), error: true });
    }
    refreshAll();
  };

  // The first run (letter O): the three-screen welcome, until it is saved or
  // put off for this time; then today's proposed path in «يومي». «بصمة يومي»
  // refines the rest from «حسابي».
  const [quickLater, setQuickLater] = useState(false);
  const showQuickStart = loaded && needsQuickStart(preference) && !quickLater;
  // Letter W: an incoming task opens «يومي» on today (or tomorrow, when
  // today had no free time left), after the first-run welcome.
  useEffect(() => {
    if (!incoming || !loaded || showQuickStart) return;
    setSelected(incoming.tomorrow ? tomorrow : today);
    setTab("day");
  }, [incoming, loaded, showQuickStart]);
  const incomingNoRoom = () => {
    if (!incoming) return;
    if (date === today && !incoming.tomorrow) { onIncoming({ ...incoming, tomorrow: true }); return; }
    onIncoming(null);
    setToast({ text: t(lang(), "incomingNoRoom") });
  };
  const finishQuickStart = async ({ profile, habits, reminders }) => {
    const first = preference ? {} : { display_name: user.name || t(lang(), "appFriendName"), evening_planning_enabled: true, evening_planning_offset_minutes: 30 };
    await savePreference(user, preference, { ...first, ...profile });
    for (const habit of habits) await createRecord("Habit", user, habit);
    if (reminders) saveReminderSettings({ prayers: true });
    feedback("success");
    setQuickLater(true);
    refreshAll();
    setSelected(today);
    setTab("day");
    todayDay.notify(t(lang(), "welcomeDone"));
  };
  // Back from the demo (letter Q): once per account on this phone, what was
  // built in it is offered (the website's demoCarry), after the welcome.
  const [carryOffer, setCarryOffer] = useState(null);
  useEffect(() => {
    if (user.demo || !loaded || showQuickStart || readCarryFlag(flags, user.$id)) return;
    const data = todayDay.data;
    const offer = demoCarryOver(demoCarryState(demoStore()), { today, account: { habits: data.habits, tasks: [...data.tasks, ...(data.doneTasks || [])], blocks: data.blocks } });
    if (carryCount(offer)) setCarryOffer(offer);
  }, [loaded, showQuickStart]);
  // Habits, then tasks (a block linked to a task follows its new id), then
  // blocks; what already reached the account is skipped, so a retry never doubles.
  const carryDemo = async (offer) => {
    const newIds = new Map();
    const account = { habits: todayDay.data.habits, tasks: todayDay.data.tasks, blocks: todayDay.data.blocks };
    for (const [type, entity, list] of [["habit", "Habit", offer.habits], ["task", "Task", offer.tasks], ["block", "TimeBlock", offer.blocks]]) {
      for (const { from, record } of list) {
        const payload = type === "block" ? relinkBlock(record, newIds) : record;
        const created = findInAccount(type, payload, account) || await createRecord(entity, user, payload);
        if (type === "task" && created?.id) newIds.set(from, created.id);
      }
    }
    writeCarryFlag(flags, user.$id, "done");
    clearDemo();
    refreshAll();
  };
  const closeCarry = () => {
    if (readCarryFlag(flags, user.$id) !== "done") writeCarryFlag(flags, user.$id, "declined");
    setCarryOffer(null);
  };
  const [fingerprintOpen, setFingerprintOpen] = useState(false);
  const saveFingerprint = async (changes) => {
    await savePreference(user, preference, preference ? changes : { ...changes, display_name: user.name || t(lang(), "appFriendName"), language: lang() });
    todayDay.reload();
    if (date !== today) otherDay.reload();
    todayDay.notify(t(lang(), "fingerprintSaved"));
  };

  // A tap on a reminder opens its screen; «تم» on an adhan marks that prayer
  // in today's path, once the day is loaded.
  const [response, setResponse] = useState(null);
  useEffect(() => notify.onResponse(setResponse), []);
  useEffect(() => {
    if (!response) return;
    const kind = response.notification?.request?.content?.data?.kind;
    const done = prayerDoneFromResponse(response);
    if (!done || done.date !== today) {
      setResponse(null);
      if (kind === "evening") openTomorrow();
      else setTab("now");
      return;
    }
    if (!todayDay.ready) return;
    setResponse(null);
    setTab("now");
    notify.dismiss(response.notification.request.identifier);
    const block = todayDay.schedule.find((item) => item.id === done.blockId);
    if (!todayDay.head || !block || todayDay.conflicts.length) todayDay.notify(t(lang(), "reminderNeedsPlan"));
    else if (todayDay.completedIds.has(block.id)) todayDay.notify(t(lang(), "reminderPrayerAlready", { prayer: block.title }));
    else todayDay.completeRoutineStep(block, {}).then((result) => { if (!result.ok && result.text) todayDay.showMessage(result.text); });
  }, [response, todayDay.ready, todayDay.schedule]);
  return (
    <View style={styles.flex}>
      <View style={styles.header}>
        <Pressable style={styles.brandRow} onPress={() => setTab("now")} accessibilityRole="button" accessibilityLabel={t(lang(), "appHomeLabel")}>
          <Image source={require("./assets/bakoor-icon.png")} style={styles.mark} />
          <Txt weight={700} color={colors.ink} style={styles.brand}>{t(lang(), "appName")}</Txt>
        </Pressable>
        {user.demo && (
          <Pressable onPress={() => setTab("account")} accessibilityRole="button" accessibilityLabel={t(lang(), "demoBanner")} hitSlop={8} style={styles.demoBadge}>
            <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), "demoBadge")}</Txt>
          </Pressable>
        )}
        {!user.demo && <SyncBadge onPress={() => setTab("account")} />}
      </View>
      <View style={styles.flex}>
        {tab === "now" && <NowScreen day={todayDay} focus={focus} bottomInset={barHeight} onPlan={openToday} onOpenDay={openToday} onPlanTomorrow={openTomorrow} onSleep={openSleep} />}
        {tab === "day" && (
          <DayScreen
            key={date}
            day={day}
            focus={date === today ? focus : null}
            bottomInset={barHeight}
            onPlanTomorrow={openTomorrow}
            onSleep={openSleep}
            author={author}
            incoming={incoming && !showQuickStart && (incoming.tomorrow ? date === tomorrow : date === today) ? incoming : null}
            onIncomingUsed={() => onIncoming(null)}
            onIncomingNoRoom={incomingNoRoom}
            header={<WeekStrip userId={user.$id} today={today} tomorrow={tomorrow} selected={date} onSelect={setSelected} />}
          />
        )}
        {tab === "habits" && <HabitsScreen user={user} today={today} todayDay={todayDay} bottomInset={barHeight} author={author} refreshKey={habitsVersion} onOpenBlueprint={onOpenBlueprint} />}
        {tab === "account" && <AccountScreen user={user} preference={todayDay.data?.preference || null} timings={todayDay.timings} today={today} schedule={todayDay.snapshot?.schedule || null} completedIds={todayDay.completedIds} onFingerprint={() => setFingerprintOpen(true)} onLiveChange={() => setLiveTick((value) => value + 1)} onSleep={openSleep} onSaved={() => { todayDay.reload(); if (date !== today) otherDay.reload(); }} onSignOut={onSignOut} onSignInAgain={onSignInAgain} bottomInset={barHeight} />}
      </View>
      <View style={[styles.bar, { bottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
        {TABS.map(({ key, label: labelKey, Icon }) => {
          const label = t(lang(), labelKey);
          const on = tab === key;
          return (
            <Pressable key={key} testID={`tab-${key}`} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} style={styles.tab}>
              <View style={[styles.capsule, on && styles.capsuleOn]}>
                <Icon size={22} color={on ? colors.ink : colors.muted} />
              </View>
              <Txt size="meta" weight={600} align="center" color={on ? colors.ink : colors.muted}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
      {toast && (
        <Row style={[styles.toast, { bottom: barHeight + 8 }]} accessibilityLiveRegion="polite">
          <Txt size="meta" weight={600} color={toast.error ? colors.toastError : colors.toastText} style={styles.flex}>{toast.text}</Txt>
          {toast.undo && (
            <Pressable onPress={undoBlueprint} accessibilityRole="button" style={styles.toastUndo}>
              <Txt weight={700} color={colors.dawnAction}>{t(lang(), "undo")}</Txt>
            </Pressable>
          )}
        </Row>
      )}
      {blueprint && todayDay.data !== null && (
        <ForkSheet
          key={JSON.stringify(blueprint)}
          blueprint={blueprint}
          previewFor={previewFor}
          today={today}
          tomorrow={tomorrow}
          busy={forkBusy}
          error={forkError}
          onAdd={addBlueprint}
          onClose={() => { setForkError(""); onBlueprintDone(); }}
        />
      )}
      {sleepOpen && <SleepScreen preference={todayDay.data?.preference || null} onSave={saveSleep} onAddNap={addNap} onOpenDay={() => { setSleepOpen(false); openToday(); }} onClose={() => setSleepOpen(false)} />}
      {carryOffer && <DemoCarrySheet offer={carryOffer} onCarry={carryDemo} onDecline={closeCarry} />}
      {fingerprintOpen && <FingerprintScreen preference={preference} onSave={saveFingerprint} onClose={() => setFingerprintOpen(false)} />}
      {showQuickStart && <QuickStart preference={preference} habits={todayDay.data?.habits || []} today={today} onFinish={finishQuickStart} onSkip={() => setQuickLater(true)} />}
      {focus.active && <FocusScreen key={focus.active.run_id} focus={focus} onFinish={todayDay.finishFocus} />}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  launch: { backgroundColor: "#0b132b", alignItems: "center", justifyContent: "center" },
  launchIcon: { width: 96, height: 96, borderRadius: 24 },
  header: { height: 56, flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  brandRow: { height: 56, flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  mark: { width: 36, height: 36, borderRadius: 9 },
  brand: { fontSize: 22, lineHeight: 32 },
  bar: { position: "absolute", left: 12, right: 12, height: 82, flexDirection: "row-reverse", backgroundColor: colors.canvas, borderRadius: 20, borderWidth: 1, borderColor: colors.hairline, paddingTop: 12, paddingBottom: 16, shadowColor: "#0f172a", shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  tab: { flex: 1, alignItems: "center", gap: 4 },
  capsule: { width: 64, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  capsuleOn: { backgroundColor: "rgba(185,129,31,0.22)" },
  toast: { position: "absolute", left: 16, right: 16, minHeight: 52, gap: 8, paddingRight: 16, paddingLeft: 4, borderRadius: 14, backgroundColor: colors.toast },
  syncBadge: { marginRight: "auto", minHeight: 32, paddingHorizontal: 12, borderRadius: 999, flexDirection: "row-reverse", alignItems: "center", gap: 6 },
  demoBadge: { marginRight: "auto", minHeight: 32, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.goldSoft, alignItems: "center", justifyContent: "center" },
  toastUndo: { minHeight: 48, minWidth: 48, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
}));
