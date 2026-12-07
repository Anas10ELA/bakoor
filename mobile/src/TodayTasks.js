import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { createRecord, onAccountChange, tasksFor, updateRecord } from "./backend";
import { colors } from "./theme";
import { styleSheet } from "./lang";

// M1 check: today's tasks read from and written to Appwrite, in the website's
// record shape (Task: title, status, scheduled_date, duration_minutes...).
export default function TodayTasks({ user, today }) {
  const [tasks, setTasks] = useState(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    tasksFor(today).then(setTasks).catch(() => { setTasks([]); setError("تعذّر جلب المهام."); });
  }, [today]);
  useEffect(load, [load]);
  useEffect(() => onAccountChange(load), [load]);

  async function add() {
    const name = title.trim();
    if (!name) return;
    setError("");
    try {
      const task = await createRecord("Task", user, { title: name, status: "planned", scheduled_date: today, duration_minutes: 30, period_anchor: "morning" });
      setTasks((list) => [...(list || []), task]);
      setTitle("");
    } catch {
      setError("لم تُحفظ المهمة. أعد المحاولة.");
    }
  }

  async function toggle(task) {
    const status = task.status === "completed" ? "planned" : "completed";
    setTasks((list) => list.map((item) => (item.id === task.id ? { ...item, status } : item)));
    try {
      await updateRecord("Task", task.id, { status });
    } catch {
      setTasks((list) => list.map((item) => (item.id === task.id ? task : item)));
      setError("لم يُحفظ التغيير.");
    }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.heading}>مهام اليوم</Text>
      {tasks === null && <Text style={styles.muted}>…</Text>}
      {tasks?.length === 0 && !error && <Text style={styles.muted}>لا مهام لليوم بعد.</Text>}
      {tasks?.map((task) => (
        <Pressable key={task.id} onPress={() => toggle(task)} accessibilityRole="checkbox" accessibilityState={{ checked: task.status === "completed" }} style={styles.row}>
          <Text style={[styles.task, task.status === "completed" && styles.done]}>{task.status === "completed" ? "✓ " : "○ "}{task.title}</Text>
        </Pressable>
      ))}
      <View style={styles.add}>
        <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="ماذا ستفعل؟" onSubmitEditing={add} returnKeyType="done" />
        <Pressable accessibilityRole="button" onPress={add} disabled={!title.trim()} style={[styles.button, !title.trim() && styles.disabled]}>
          <Text style={styles.buttonText}>أضف</Text>
        </Pressable>
      </View>
      {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

const styles = styleSheet(() => ({
  box: { gap: 10, marginTop: 24 },
  heading: { fontSize: 20, fontWeight: "700", color: colors.indigo, textAlign: "right", writingDirection: "rtl" },
  muted: { color: colors.muted, textAlign: "right", writingDirection: "rtl" },
  row: { minHeight: 44, justifyContent: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  task: { fontSize: 16, color: colors.ink, textAlign: "right", writingDirection: "rtl" },
  done: { color: colors.muted, textDecorationLine: "line-through" },
  add: { flexDirection: "row-reverse", gap: 8 },
  input: { flex: 1, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, color: colors.ink, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 16, textAlign: "right", writingDirection: "rtl" },
  button: { minHeight: 48, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.dawnAction, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.45 },
  buttonText: { color: colors.dawnInk, fontSize: 16, fontWeight: "600" },
  error: { color: colors.coral, textAlign: "right", writingDirection: "rtl" },
}));
