import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { HABIT_CATEGORIES } from "@/lib/habitForm";
import { URGE_TIMES, breakHabitFields, daysFree, daysLabel, insteadIdeas, readSlipNote, usualUrgeTime } from "@/lib/habitKinds";
import { localizeTitle, t } from "@/lib/i18n";
import { Check, Ellipsis, Lightbulb, RotateCcw, ShieldCheck, Sprout } from "./icons";
import Sheet from "./Sheet";
import { feedback } from "./feedback";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// Post-beta batch 3: habits to break. No time in the day; a count of the
// days free, one tap for a slip, and «زيد» with three things to do instead.

// «أبني عادة / أترك عادة» at the top of a new habit's form.
export function KindSwitch({ kind, onChange }) {
  return (
    <Row style={styles.switch} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "habitKindLabel")}>
      {[["build", Sprout], ["break", ShieldCheck]].map(([value, Icon]) => {
        const on = kind === value;
        return (
          <Pressable key={value} onPress={() => onChange(value)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.switchItem, on && styles.switchOn]}>
            <Icon size={16} color={on ? colors.indigo : colors.muted} />
            <Txt weight={on ? 700 : 600} color={on ? colors.indigo : colors.muted}>{t(lang(), value === "build" ? "habitKindBuild" : "habitKindBreak")}</Txt>
          </Pressable>
        );
      })}
    </Row>
  );
}

// The break form: a name, a category, one line on how it works. Fewer
// fields than a build habit, on purpose.
export function BreakComposer({ habit, top = null, onSave, onClose }) {
  const editing = Boolean(habit);
  const [title, setTitle] = useState(habit?.title || "");
  const [category, setCategory] = useState(habit?.category || "personal");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    const result = breakHabitFields({ title, category }, { editing });
    if (result.error) { setError(t(lang(), result.error)); return; }
    setSaving(true);
    setError("");
    try {
      await onSave(result.fields);
      feedback("success");
      onClose();
    } catch {
      setError(t(lang(), "habitSaveError"));
      setSaving(false);
    }
  };
  return (
    <Sheet
      kicker={t(lang(), "breakHabitKicker")}
      title={t(lang(), editing ? "habitEditTitle" : "breakHabitTitle")}
      onClose={onClose}
      footer={<Button label={t(lang(), editing ? "saveHabitChanges" : "addHabit")} onPress={submit} busy={saving} icon={<Check size={18} color={colors.dawnInk} />} />}
    >
      {top}
      <View style={{ gap: 6 }}>
        <Txt size="meta" weight={600} color={colors.muted}>{t(lang(), "breakHabitName")}</Txt>
        <Field value={title} onChangeText={setTitle} placeholder={t(lang(), "breakHabitPlaceholder")} maxLength={120} autoFocus={!editing} />
      </View>
      <View style={{ gap: 6 }}>
        <Txt size="meta" weight={600} color={colors.muted}>{t(lang(), "habitCategory")}</Txt>
        <View style={styles.chips}>
          {HABIT_CATEGORIES.map((value) => (
            <Pressable key={value} onPress={() => setCategory(value)} accessibilityRole="radio" accessibilityState={{ checked: category === value }} style={[styles.chip, category === value && styles.chipOn]}>
              <Txt weight={600} color={category === value ? colors.indigo : colors.ink}>{t(lang(), `habitCategory_${value}`)}</Txt>
            </Pressable>
          ))}
        </View>
      </View>
      <Row style={styles.hint}>
        <ShieldCheck size={17} color={colors.indigo} />
        <Txt size="meta" color={colors.ink} style={styles.flex}>{t(lang(), "breakHabitHint")}</Txt>
      </Row>
      {!!error && <Txt color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
    </Sheet>
  );
}

// One habit to break: the days free large, the longest run, Zayd's line on
// the urge's usual time, and «تعثّرت اليوم» (or its undo) in one tap.
export function BreakHabitCard({ habit, logs, today, onSlip, onUndo, onMenu }) {
  const free = daysFree(habit, logs, today);
  const title = localizeTitle(habit.title, lang());
  const usual = usualUrgeTime(habit, logs);
  const todaySlip = logs.find((log) => log.habit_id === habit.id && log.log_date === today && log.actual_unit === "slip") || null;
  // The alternative chosen after a slip, or Zayd's first idea until then.
  const chosen = logs.filter((log) => log.habit_id === habit.id && log.actual_unit === "slip").map((log) => readSlipNote(log.note).instead).filter(Boolean).at(-1) || null;
  const idea = chosen || insteadIdeas(habit, logs)[0];
  const paused = habit.active === false;
  return (
    <View style={[styles.card, paused && { opacity: 0.6 }]}>
      <Row style={{ gap: 8, alignItems: "flex-start" }}>
        <View style={[styles.flex, { gap: 0 }]} accessible accessibilityLabel={t(lang(), "daysFreeAria", { count: daysLabel(free.current, lang()), title, best: daysLabel(free.best, lang()) })}>
          {free.current > 0
            ? <Txt style={styles.big} weight={700}>{daysLabel(free.current, lang())}</Txt>
            : <Txt style={styles.big} weight={700}>{t(lang(), free.slippedToday ? "slipTitle" : "daysFreeFirst")}</Txt>}
          <Txt weight={600} color={colors.muted} numberOfLines={2}>{t(lang(), "daysFreeLabel", { title })}</Txt>
          {free.best > free.current && <Txt size="meta" color={colors.muted}>{t(lang(), "daysFreeBest", { count: daysLabel(free.best, lang()) })}</Txt>}
        </View>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={t(lang(), "habitActions", { title })} style={({ pressed }) => [styles.menu, pressed && { opacity: 0.7 }]}>
          <Ellipsis size={20} color={colors.muted} />
        </Pressable>
      </Row>
      {(usual || idea) && (
        <Row style={styles.zaid}>
          <Lightbulb size={16} color={colors.indigo} />
          <Txt size="meta" color={colors.ink} style={styles.flex}>
            {[usual ? t(lang(), "urgeUsual", { when: t(lang(), `habitAnchor_${usual}`) }) : null, idea ? t(lang(), chosen ? "urgeIdeaLast" : "zaidTryLine", { idea: t(lang(), `instead_${idea}`) }) : null].filter(Boolean).join(" ")}
          </Txt>
        </Row>
      )}
      {!paused && (todaySlip
        ? <Button kind="text" label={t(lang(), "slipUndo")} onPress={() => onUndo(todaySlip)} disabled={!todaySlip.id} icon={<RotateCcw size={16} color={colors.indigo} />} />
        : <Button kind="secondary" label={t(lang(), "slipToday")} onPress={() => onSlip(habit)} />)}
    </View>
  );
}

// After the tap (the slip is already saved): when did the urge come (one
// tap), and Zayd's three ideas; the pick is kept to remind next time.
export function SlipSheet({ habit, logs, onSave, onClose }) {
  const [when, setWhen] = useState(null);
  const [instead, setInstead] = useState(null);
  const [saving, setSaving] = useState(false);
  const ideas = insteadIdeas(habit, logs, when);
  const save = async () => {
    setSaving(true);
    await onSave({ when, instead });
    setSaving(false);
    onClose();
  };
  return (
    <Sheet
      kicker={localizeTitle(habit.title, lang())}
      title={t(lang(), "slipTitle")}
      lead={t(lang(), "slipLead")}
      onClose={onClose}
      footer={<Button label={t(lang(), "slipSave")} onPress={save} busy={saving} icon={<Sprout size={18} color={colors.dawnInk} />} />}
    >
      <View style={styles.chips}>
        {[...URGE_TIMES, null].map((value) => {
          const on = when === value;
          return (
            <Pressable key={value || "unknown"} onPress={() => setWhen(value)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.chip, on && styles.chipOn]}>
              <Txt weight={600} color={on ? colors.indigo : colors.ink}>{value ? t(lang(), `habitAnchor_${value}`) : t(lang(), "slipWhenUnknown")}</Txt>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.zaidBox}>
        <Row style={{ gap: 6 }}>
          <Lightbulb size={16} color={colors.indigo} />
          <Txt size="meta" weight={700} color={colors.indigo}>{t(lang(), "zaidKicker")}</Txt>
        </Row>
        <Txt>{when ? t(lang(), "zaidInsteadWhen", { when: t(lang(), `habitAnchor_${when}`) }) : t(lang(), "zaidInsteadLine")}</Txt>
        {ideas.map((idea) => {
          const on = instead === idea;
          return (
            <Pressable key={idea} onPress={() => setInstead(on ? null : idea)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.idea, on && styles.ideaOn]}>
              <View style={[styles.box, on && styles.boxOn]}>{on && <Check size={14} color={colors.dawnInk} />}</View>
              <View style={[styles.flex, { gap: 2 }]}>
                <Txt weight={600}>{t(lang(), `instead_${idea}`)}</Txt>
                <Txt size="meta" color={colors.muted}>{t(lang(), `instead_${idea}_tip`)}</Txt>
              </View>
            </Pressable>
          );
        })}
        <Txt size="meta" color={colors.muted}>{t(lang(), "zaidPickHint")}</Txt>
        <Txt size="meta" color={colors.muted}>{t(lang(), "zaidOfflineNote")}</Txt>
      </View>
    </Sheet>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 12, ...shadow },
  big: { fontSize: 28, lineHeight: 40 },
  menu: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.control },
  zaid: { gap: 8, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  zaidBox: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  hint: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  switch: { gap: 4, padding: 4, borderRadius: radius.control + 4, backgroundColor: colors.indigoSoft },
  switchItem: { flex: 1, minHeight: 48, borderRadius: radius.control, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  switchOn: { backgroundColor: colors.surface },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chipOn: { borderColor: colors.indigo, backgroundColor: colors.surface },
  idea: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  ideaOn: { borderColor: colors.indigo },
  box: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.dawnAction, borderColor: colors.dawnAction },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
}));
