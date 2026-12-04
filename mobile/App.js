import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { buildSacredBlocks, getLocalDate, minutesToTime } from "@/lib/dayPath";
import { applyOffsets, normalizeRules } from "@/lib/prayerRules";
import { refreshMonths, todayTimes } from "./src/prayerTimes";
import { currentUser, signOut } from "./src/backend";
import SignIn from "./src/SignIn";
import TodayTasks from "./src/TodayTasks";
import { colors } from "./src/theme";

// M1 checks (docs/native-app-plan.md §4): today's prayers from the month kept
// on the phone (MMKV), drawn by the website's own logic (src/lib); sign-in and
// today's tasks in Appwrite. Settings come next.
const request = { city: "Cairo", country: "Egypt", method: 5, latitudeAdjustment: null, latitude: null, longitude: null, asrSchool: 0 };
const rules = normalizeRules(null);

export default function App() {
  const today = getLocalDate();
  const [day, setDay] = useState(() => todayTimes(request, today));
  const [failed, setFailed] = useState(false);
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    refreshMonths(request, today)
      .then((fetched) => { if (fetched) setDay(todayTimes(request, today)); })
      .catch(() => setFailed(true));
  }, [today]);
  useEffect(() => { currentUser().then(setUser); }, []);
  const blocks = day ? buildSacredBlocks(applyOffsets(day.timings, rules.offsets), "ar", { date: today, rules }) : [];

  if (user === undefined) return <View style={[styles.container, styles.center]}><ActivityIndicator /></View>;
  if (!user) return <View style={styles.container}><SignIn onSignedIn={setUser} /><StatusBar style="dark" /></View>;
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.muted}>{user.name || user.email}</Text>
          <Pressable accessibilityRole="button" onPress={() => signOut().then(() => setUser(null))} hitSlop={8}>
            <Text style={styles.link}>خروج</Text>
          </Pressable>
        </View>
        {!day && <Text style={styles.row}>{failed ? "تعذّر جلب المواقيت" : "…"}</Text>}
        {blocks.map((block) => (
          <Text key={block.id} style={styles.row}>{minutesToTime(block.start)} · {block.title}</Text>
        ))}
        <TodayTasks user={user} today={today} />
      </ScrollView>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas, paddingTop: 64 },
  center: { alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: 16, paddingBottom: 48, gap: 12 },
  header: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  muted: { color: colors.muted },
  link: { color: colors.indigo, fontWeight: "600" },
  row: { fontSize: 18, color: colors.prayer, textAlign: "right", writingDirection: "rtl" },
});
