import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { buildSacredBlocks, getLocalDate, minutesToTime } from "@/lib/dayPath";
import { applyOffsets, normalizeRules } from "@/lib/prayerRules";
import { refreshMonths, todayTimes } from "./src/prayerTimes";

// M1 check: today's prayers from the month kept on the phone (MMKV), drawn by
// the website's own logic (src/lib). Settings and sign-in come next.
const request = { city: "Cairo", country: "Egypt", method: 5, latitudeAdjustment: null, latitude: null, longitude: null, asrSchool: 0 };
const rules = normalizeRules(null);

export default function App() {
  const today = getLocalDate();
  const [day, setDay] = useState(() => todayTimes(request, today));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    refreshMonths(request, today)
      .then((fetched) => { if (fetched) setDay(todayTimes(request, today)); })
      .catch(() => setFailed(true));
  }, [today]);
  const blocks = day ? buildSacredBlocks(applyOffsets(day.timings, rules.offsets), "ar", { date: today, rules }) : [];
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.list}>
        {!day && <Text style={styles.row}>{failed ? "تعذّر جلب المواقيت" : "…"}</Text>}
        {blocks.map((block) => (
          <Text key={block.id} style={styles.row}>{minutesToTime(block.start)} · {block.title}</Text>
        ))}
      </ScrollView>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", paddingTop: 64 },
  list: { paddingHorizontal: 16, gap: 12 },
  row: { fontSize: 18, textAlign: "right", writingDirection: "rtl" },
});
