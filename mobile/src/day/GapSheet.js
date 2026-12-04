import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Plus, X } from "../icons";
import { minutesToTime } from "@/lib/dayPath";
import { freeDurationText, gapDurations } from "@/lib/dayGaps";
import { colors, radius } from "../theme";
import { Button, Field, Num, Txt } from "../ui";

// Bottom sheet: name what goes in the gap; it is placed at the gap's start
// for the chosen length, never past the gap's end (the website's GapSheet).
export default function GapSheet({ gap, onClose, onSubmit }) {
  const durations = gapDurations(gap.minutes);
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(durations.includes(30) ? 30 : durations[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!title.trim()) { setError("اكتب ما ستفعله في هذا الوقت."); return; }
    setSaving(true);
    setError("");
    try {
      await onSubmit({ title: title.trim(), start: gap.start, end: gap.start + minutes });
    } catch {
      setError("تعذر إضافة البلوك. تحقق من الاتصال وأعد المحاولة.");
      setSaving(false);
    }
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.layer} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="إغلاق" />
        <View style={styles.sheet}>
          <View style={styles.grip} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Txt size="primary" weight={700}>استغل هذا الفراغ</Txt>
              <Txt size="meta" color={colors.muted}>
                {`${freeDurationText(gap.minutes)} متاحة  `}
                <Num size="meta" color={colors.muted}>{minutesToTime(gap.start)}–{minutesToTime(gap.end)}</Num>
              </Txt>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="إغلاق" style={styles.close}>
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          <Txt weight={600}>ماذا ستفعل؟</Txt>
          <Field value={title} onChangeText={setTitle} placeholder="مثال: مراجعة درس، مكالمة، مشي…" autoFocus maxLength={80} returnKeyType="done" onSubmitEditing={submit} />
          <Txt weight={600}>كم من الوقت؟</Txt>
          <View style={styles.chips}>
            {durations.map((value) => {
              const on = value === minutes;
              return (
                <Pressable key={value} onPress={() => setMinutes(value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                  <Txt size="meta" weight={600} align="center" color={on ? colors.indigo : colors.ink}>{value === gap.minutes && durations.length > 1 ? "كل الفراغ" : freeDurationText(value)}</Txt>
                </Pressable>
              );
            })}
          </View>
          <Num color={colors.muted} align="center">{minutesToTime(gap.start)} – {minutesToTime(gap.start + minutes)}</Num>
          {!!error && <Txt color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
          <Button label="أضف إلى يومي" onPress={submit} busy={saving} icon={<Plus size={18} color={colors.dawnInk} />} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  layer: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(11,19,43,0.35)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.dialog, borderTopRightRadius: radius.dialog, padding: 16, paddingBottom: 32, gap: 12 },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.hairline },
  header: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 8 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginTop: -8 },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, justifyContent: "center" },
  chipOn: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
});
