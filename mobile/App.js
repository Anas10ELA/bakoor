import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, UserRound } from "./src/icons";
import { currentUser, signOut } from "./src/backend";
import { useDay } from "./src/useDay";
import SignIn from "./src/SignIn";
import DayScreen from "./src/DayScreen";
import AccountScreen from "./src/AccountScreen";
import { colors } from "./src/theme";
import { Txt } from "./src/ui";

// The app shell (DESIGN.md, Layout): a 56 header with the mark, the screen,
// and the bottom bar. M2 so far: «يومي» and «حسابي»; «الآن» and «العادات»
// join the bar as they are built (docs/native-app-plan.md §4).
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
  { key: "day", label: "يومي", Icon: CalendarDays },
  { key: "account", label: "حسابي", Icon: UserRound },
];

function Signed({ user, insets, onSignOut }) {
  const day = useDay(user);
  const [tab, setTab] = useState("day");
  const barHeight = 80 + insets.bottom;
  return (
    <View style={styles.flex}>
      <Pressable style={styles.header} onPress={() => setTab("day")} accessibilityRole="button" accessibilityLabel="بكور، إلى يومي">
        <Image source={require("./assets/bakoor-icon.png")} style={styles.mark} />
        <Txt size="primary" weight={700} color={colors.indigo}>بكور</Txt>
      </Pressable>
      <View style={styles.flex}>
        {tab === "day"
          ? <DayScreen day={day} bottomInset={barHeight} />
          : <AccountScreen user={user} preference={day.data?.preference || null} onSaved={() => day.reload()} onSignOut={onSignOut} bottomInset={barHeight} />}
      </View>
      <View style={[styles.bar, { height: barHeight, paddingBottom: insets.bottom }]} accessibilityRole="tablist">
        {TABS.map(({ key, label, Icon }) => {
          const on = tab === key;
          return (
            <Pressable key={key} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} style={styles.tab}>
              <View style={[styles.capsule, on && styles.capsuleOn]}>
                <Icon size={24} color={on ? colors.dawnInk : colors.muted} />
              </View>
              <Txt size="meta" weight={on ? 700 : 400} align="center" color={on ? colors.ink : colors.muted}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  launch: { backgroundColor: "#0b132b", alignItems: "center", justifyContent: "center" },
  launchIcon: { width: 96, height: 96, borderRadius: 24 },
  header: { height: 56, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  mark: { width: 32, height: 32, borderRadius: 8 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row-reverse", backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline, paddingTop: 12 },
  tab: { flex: 1, alignItems: "center", gap: 4 },
  capsule: { width: 64, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  capsuleOn: { backgroundColor: colors.dawnAction },
});
