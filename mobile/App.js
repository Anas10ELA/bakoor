import { useEffect, useState } from "react";
import "./src/fonts";
import { StatusBar } from "expo-status-bar";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, Focus, UserRound } from "./src/icons";
import { getLocalDate, getTomorrowDate } from "@/lib/dayPath";
import { t } from "@/lib/i18n";
import { currentUser, signOut } from "./src/backend";
import { useDay } from "./src/useDay";
import SignIn from "./src/SignIn";
import DayScreen from "./src/DayScreen";
import NowScreen from "./src/NowScreen";
import FocusScreen from "./src/FocusScreen";
import { useFocus } from "./src/useFocus";
import WeekStrip from "./src/WeekStrip";
import AccountScreen from "./src/AccountScreen";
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
      {user ? <Signed key={user.$id} user={user} insets={insets} onSignOut={() => signOut().then(() => setUser(null))} /> : <SignIn onSignedIn={setUser} />}
      <StatusBar style="dark" />
    </View>
  );
}

const TABS = [
  { key: "now", label: t("ar", "navNow"), Icon: Focus },
  { key: "day", label: t("ar", "navDayShort"), Icon: CalendarDays },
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
  return (
    <View style={styles.flex}>
      <Pressable style={styles.header} onPress={() => setTab("now")} accessibilityRole="button" accessibilityLabel="بكور، إلى الآن">
        <Image source={require("./assets/bakoor-icon.png")} style={styles.mark} />
        <Txt weight={700} color={colors.ink} style={styles.brand}>بكور</Txt>
      </Pressable>
      <View style={styles.flex}>
        {tab === "now" && <NowScreen day={todayDay} focus={focus} bottomInset={barHeight} onPlan={openToday} onOpenDay={openToday} onPlanTomorrow={openTomorrow} />}
        {tab === "day" && (
          <DayScreen
            key={date}
            day={day}
            focus={date === today ? focus : null}
            bottomInset={barHeight}
            onPlanTomorrow={openTomorrow}
            header={<WeekStrip userId={user.$id} today={today} tomorrow={tomorrow} selected={date} onSelect={setSelected} />}
          />
        )}
        {tab === "account" && <AccountScreen user={user} preference={todayDay.data?.preference || null} onSaved={() => { todayDay.reload(); if (date !== today) otherDay.reload(); }} onSignOut={onSignOut} bottomInset={barHeight} />}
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
