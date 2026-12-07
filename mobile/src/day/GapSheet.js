import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Plus, X } from "../icons";
import { minutesToTime } from "@/lib/dayPath";
import { freeDurationText, gapDurations } from "@/lib/dayGaps";
import { colors, radius } from "../theme";
import { Button, Field, Num, Row, Txt } from "../ui";
import VoiceButton from "../Voice";
import { t } from "@/lib/i18n";
import { lang, styleSheet } from "../lang";

// Bottom sheet: name what goes in the gap; it is placed at the gap's start
// for the chosen length, never past the gap's end (the website's GapSheet).
// `initial` (letter W): a task from the app icon's shortcuts or shared from
// another app, its text in the field, listening at once for «مهمة بالصوت».
export default function GapSheet({ gap, onClose, onSubmit, initial = null }) {
  const durations = gapDurations(gap.minutes);
  const [title, setTitle] = useState(initial?.text || "");
  const [listening, setListening] = useState(false);
  const [minutes, setMinutes] = useState(durations.includes(30) ? 30 : durations[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!title.trim()) { setError(t(lang(), "appGapTitleMissing")); return; }
    setSaving(true);
    setError("");
    try {
      await onSubmit({ title: title.trim(), start: gap.start, end: gap.start + minutes });
    } catch {
      setError(t(lang(), "appGapAddFailed"));
      setSaving(false);
    }
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.layer} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t(lang(), "close")} />
        <View style={styles.sheet}>
          <View style={styles.grip} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Txt size="primary" weight={700}>{t(lang(), "gapSheetTitle")}</Txt>
              <Txt size="meta" color={colors.muted}>
                {`${t(lang(), "appGapAvailable", { duration: freeDurationText(gap.minutes, lang()) })}  `}
                <Num size="meta" color={colors.muted}>{minutesToTime(gap.start)}–{minutesToTime(gap.end)}</Num>
              </Txt>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(lang(), "close")} style={styles.close}>
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          <Txt weight={600}>{t(lang(), "gapSheetWhat")}</Txt>
          <Row style={styles.titleRow}>
            <Field value={title} onChangeText={(value) => { setTitle(value); setError(""); }} placeholder={t(lang(), "gapSheetPlaceholder")} autoFocus={!initial?.voice} maxLength={80} returnKeyType="done" onSubmitEditing={submit} style={styles.flex} />
            <VoiceButton autoStart={Boolean(initial?.voice)} value={title} onText={(value) => { setTitle(value); setError(""); }} onError={setError} onListening={setListening} style={styles.voice} />
          </Row>
          {listening && <Txt size="meta" color={colors.indigo} accessibilityLiveRegion="polite">{t(lang(), "voiceListening")}</Txt>}
          <Txt weight={600}>{t(lang(), "gapSheetHowLong")}</Txt>
          <View style={styles.chips}>
            {durations.map((value) => {
              const on = value === minutes;
              return (
                <Pressable key={value} onPress={() => setMinutes(value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                  <Txt size="meta" weight={600} align="center" color={on ? colors.indigo : colors.ink}>{value === gap.minutes && durations.length > 1 ? t(lang(), "gapWhole") : freeDurationText(value, lang())}</Txt>
                </Pressable>
              );
            })}
          </View>
          <Num color={colors.muted} align="center">{minutesToTime(gap.start)} – {minutesToTime(gap.start + minutes)}</Num>
          {!!error && <Txt color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
          <Button label={t(lang(), "gapSheetAdd")} onPress={submit} busy={saving} icon={<Plus size={18} color={colors.dawnInk} />} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = styleSheet(() => ({
  layer: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.dialog, borderTopRightRadius: radius.dialog, padding: 16, paddingBottom: 32, gap: 12 },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.hairline },
  header: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 8 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginTop: -8 },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  titleRow: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  voice: { width: 48, height: 48 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, justifyContent: "center" },
  chipOn: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
}));
