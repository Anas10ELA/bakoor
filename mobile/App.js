import { useEffect, useState } from "react";
import "./src/fonts";
import { StatusBar } from "expo-status-bar";
import { AppState, Image, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, Focus, Repeat2, UserRound } from "./src/icons";
import { getLocalDate, getTomorrowDate } from "@/lib/dayPath";
import { t } from "@/lib/i18n";
import { prayerRequest } from "@/lib/liveDay";
import { normalizeRules } from "@/lib/prayerRules";
import { eveningSetting, prayerDoneFromResponse } from "@/lib/reminderPlan";
import { liveSegments } from "@/lib/liveBlock";
import { createRecord, currentUser, savePreference, signOut } from "./src/backend";
import { notify, rememberInputs, stopReminders, syncReminders } from "./src/reminders";
// Defines the daily renewal of the reminders; it must run at start-up.
import { keepRenewing, stopRenewing } from "./src/reminderTask";
import { liveSetting, liveSupported, showLive, stopLive } from "./src/live";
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
import { colors } from "./src/theme";
import { Txt } from "./src/ui";

// The app shell (DESIGN.md, Layout): a 56 header with the mark, the screen,
// and the floating bottom bar (the website's workspace nav). M2 so far:
// «الآن», «يومي» and «حسابي»; «العادات» joins the bar when it is built
// (docs/native-app-plan.md §4).
export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

function Root() {
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState(undefined);
  useEffect(() => { currentUser().then(setUser); }, []);
  // The last crash's text, shown once before anything else (modules/bakoor-crash).
  const [crash, setCrash] = useState(lastCrash);

  if (crash) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.canvas, paddingTop: insets.top }]}>
        <CrashNotice text={crash} onDone={() => { clearCrash(); setCrash(null); }} />
        <StatusBar style="dark" />
      </View>
    );
  }

  if (user === undefined) {
    // Launch: the icon centred on the dawn ink, like the website's first paint.
    return (
      <View style={[styles.flex, styles.launch]}>
        <Image source={require("./assets/bakoor-icon.png")} style={styles.launchIcon} accessibilityLabel="بكور" />
        <StatusBar style="light" />
      </View>
    );
  }
  return (
    <View style={[styles.flex, { backgroundColor: colors.canvas, paddingTop: insets.top }]}>
      <ErrorBoundary>
      {user ? <Signed key={user.$id} user={user} insets={insets} onSignOut={() => Promise.all([stopReminders(), stopRenewing(), stopLive()]).finally(() => signOut().then(() => setUser(null)))} /> : <SignIn onSignedIn={setUser} />}
      </ErrorBoundary>
      <StatusBar style="dark" />
    </View>
  );
}

const TABS = [
  { key: "now", label: t("ar", "navNow"), Icon: Focus },
  { key: "day", label: t("ar", "navDayShort"), Icon: CalendarDays },
  { key: "habits", label: t("ar", "navHabitsShort"), Icon: Repeat2 },
  { key: "account", label: t("ar", "navAccount"), Icon: UserRound },
];

function Signed({ user, insets, onSignOut }) {
  // Bakoor plans today and tomorrow; the week strip picks which one «يومي» shows.
  const today = getLocalDate();
  const tomorrow = getTomorrowDate();
  const [selected, setSelected] = useState(today);
  const date = selected === today || selected === tomorrow ? selected : today;
  const todayDay = useDay(user, today);
  const otherDay = useDay(user, date === today ? null : date);
  const day = date === today ? todayDay : otherDay;
  // Focus mode belongs to today, whichever tab it was started from.
  const focus = useFocus(user, todayDay);
  const [tab, setTab] = useState("now");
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
    await savePreference(user, current, current ? changes : { ...changes, display_name: user.name || "صديق بكور", language: "ar" });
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
      showLive(liveSegments({ schedule: saved, completedIds: todayDay.completedIds, planDate: today, zone: todayDay.snapshot?.timezone || null }));
    });
    return () => { cancelled = true; };
  }, [todayDay.ready, todayDay.head, todayDay.conflicts.length, saved, todayDay.completedIds, today, liveTick]);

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
    if (!todayDay.head || !block || todayDay.conflicts.length) todayDay.notify(t("ar", "reminderNeedsPlan"));
    else if (todayDay.completedIds.has(block.id)) todayDay.notify(t("ar", "reminderPrayerAlready", { prayer: block.title }));
    else todayDay.completeRoutineStep(block, {}).then((result) => { if (!result.ok && result.text) todayDay.showMessage(result.text); });
  }, [response, todayDay.ready, todayDay.schedule]);
  return (
    <View style={styles.flex}>
      <Pressable style={styles.header} onPress={() => setTab("now")} accessibilityRole="button" accessibilityLabel="بكور، إلى الآن">
        <Image source={require("./assets/bakoor-icon.png")} style={styles.mark} />
        <Txt weight={700} color={colors.ink} style={styles.brand}>بكور</Txt>
      </Pressable>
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
            header={<WeekStrip userId={user.$id} today={today} tomorrow={tomorrow} selected={date} onSelect={setSelected} />}
          />
        )}
        {tab === "habits" && <HabitsScreen user={user} today={today} todayDay={todayDay} bottomInset={barHeight} />}
        {tab === "account" && <AccountScreen user={user} preference={todayDay.data?.preference || null} timings={todayDay.timings} onLiveChange={() => setLiveTick((value) => value + 1)} onSleep={openSleep} onSaved={() => { todayDay.reload(); if (date !== today) otherDay.reload(); }} onSignOut={onSignOut} bottomInset={barHeight} />}
      </View>
      <View style={[styles.bar, { bottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
        {TABS.map(({ key, label, Icon }) => {
          const on = tab === key;
          return (
            <Pressable key={key} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} style={styles.tab}>
              <View style={[styles.capsule, on && styles.capsuleOn]}>
                <Icon size={22} color={on ? colors.ink : colors.muted} />
              </View>
              <Txt size="meta" weight={600} align="center" color={on ? colors.ink : colors.muted}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
      {sleepOpen && <SleepScreen preference={todayDay.data?.preference || null} onSave={saveSleep} onAddNap={addNap} onOpenDay={() => { setSleepOpen(false); openToday(); }} onClose={() => setSleepOpen(false)} />}
      {focus.active && <FocusScreen key={focus.active.run_id} focus={focus} onFinish={todayDay.finishFocus} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  launch: { backgroundColor: "#0b132b", alignItems: "center", justifyContent: "center" },
  launchIcon: { width: 96, height: 96, borderRadius: 24 },
  header: { height: 56, flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  mark: { width: 36, height: 36, borderRadius: 9 },
  brand: { fontSize: 22, lineHeight: 32 },
  bar: { position: "absolute", left: 12, right: 12, height: 82, flexDirection: "row-reverse", backgroundColor: colors.canvas, borderRadius: 20, borderWidth: 1, borderColor: colors.hairline, paddingTop: 12, paddingBottom: 16, shadowColor: "#0f172a", shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  tab: { flex: 1, alignItems: "center", gap: 4 },
  capsule: { width: 64, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  capsuleOn: { backgroundColor: "rgba(185,129,31,0.22)" },
});
