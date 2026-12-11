import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { dayEndMinutes, minuteOnPlanDate, minutesToTime, timeToMinutes } from "@/lib/dayPath";
import { buildHabitResultPayload, clearedHabitResult, habitOutcome, habitQuickAmounts, initialCheckInAmount } from "@/lib/habitOutcome";
import { localizeTitle, t } from "@/lib/i18n";
import { habitUnitLabel } from "@/lib/habitForm";
import { amountWithUnit } from "@/lib/unitCount";
import { recoverySuggestions } from "@/lib/liveDay";
import { CalendarDays, Check, CircleCheckBig, Clock3, Gauge, Lightbulb, Minimize2, Minus, MoonStar, Plus, X } from "../icons";
import { ArrowForward } from "../directionIcons";
import Sheet from "../Sheet";
import { colors, radius } from "../theme";
import { Button, Field, Num, Row, Txt } from "../ui";
import { formatDuration } from "./format";
import { taskLook } from "./Timeline";
import { lang, styleSheet } from "../lang";

// The questions a tick can open (the website's dialogs): «كم أخذت؟» after a
// task, the habit's real result, and «لم أستطع» (where the block goes now).
export default function CheckInSheets({ day }) {
  const open = day.checkIn;
  if (!open) return null;
  if (open.type === "actual") return <ActualTimeSheet key={open.block.id} day={day} block={open.block} />;
  if (open.type === "habit") return <HabitCheckInSheet key={open.block.id} habit={open.habit} existing={open.existing} defaultDuration={open.defaultDuration ?? open.block.duration} logDate={day.date} onSubmit={day.submitHabit} onClose={day.closeCheckIn} />;
  if (open.type === "recover") return <RecoverySheet key={open.block.id} day={day} block={open.block} />;
  return null;
}

function Principle({ text }) {
  return (
    <Row style={styles.principle}>
      <Lightbulb size={15} color={colors.goldText} />
      <Txt size="meta" color={colors.muted} style={styles.flex}>{text}</Txt>
    </Row>
  );
}

function Segment({ options, value, onChange }) {
  return (
    <Row style={styles.segment} accessibilityRole="radiogroup">
      {options.map(([id, label]) => {
        const on = id === value;
        return (
          <Pressable key={String(id)} onPress={() => onChange(id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.segmentItem, on && styles.segmentOn]}>
            <Txt size="meta" weight={600} align="center" color={on ? colors.indigo : colors.muted}>{label}</Txt>
          </Pressable>
        );
      })}
    </Row>
  );
}

// «كم استغرقت المهمة فعليًا؟»: a stepper by five minutes (1–720), and after a
// shortened (minimum) version, whether the whole task is finished.
function ActualTimeSheet({ day, block }) {
  const [minutes, setMinutes] = useState(Math.max(1, Number(block.duration || 30)));
  const [finished, setFinished] = useState(false);
  const { Icon, color, soft } = taskLook(block.icon, block.kind);
  const change = (amount) => setMinutes((current) => Math.max(1, Math.min(720, current + amount)));

  return (
    <Sheet
      kicker={t(lang(), "actualTimeKicker")}
      title={t(lang(), "actualTimeTitle")}
      lead={t(lang(), "actualTimeDescription")}
      onClose={day.closeCheckIn}
      footer={<Principle text={t(lang(), "actualTimePrinciple")} />}
    >
      <Row style={[styles.task, { backgroundColor: soft }]}>
        <View style={styles.taskIcon}><Icon size={18} color={color} /></View>
        <View style={styles.flex}>
          <Txt weight={600} numberOfLines={2}>{block.title}</Txt>
          <Txt size="meta" color={colors.muted}>{t(lang(), "actualTimePlanned", { value: formatDuration(block.duration) })}</Txt>
        </View>
      </Row>
      <Txt weight={600}>{t(lang(), "actualTimeMinutes")}</Txt>
      <Row style={styles.stepper}>
        <StepButton label={t(lang(), "decreaseTime")} onPress={() => change(-5)}><Minus size={20} color={colors.indigo} /></StepButton>
        <Row style={styles.stepValue}>
          <Field
            value={String(minutes)}
            onChangeText={(text) => setMinutes(Math.max(1, Math.min(720, Number(text.replace(/[^0-9]/g, "")) || 1)))}
            keyboardType="number-pad"
            maxLength={3}
            accessibilityLabel={t(lang(), "actualTimeMinutes")}
            style={styles.stepInput}
          />
          <Txt color={colors.muted}>{t(lang(), "minuteShort")}</Txt>
        </Row>
        <StepButton label={t(lang(), "increaseTime")} onPress={() => change(5)}><Plus size={20} color={colors.indigo} /></StepButton>
      </Row>
      {block.isMinimum && (
        <View style={{ gap: 8 }}>
          <Txt weight={600}>{t(lang(), "minimumDoneQuestion")}</Txt>
          <Segment options={[[false, t(lang(), "minimumDoneRest")], [true, t(lang(), "minimumDoneAll")]]} value={finished} onChange={setFinished} />
          {!finished && <Txt size="meta" color={colors.muted}>{t(lang(), "minimumDoneHint")}</Txt>}
        </View>
      )}
      <Button label={t(lang(), "saveTimeAndComplete")} onPress={() => day.completeTask(block, minutes, finished)} icon={<Check size={18} color={colors.dawnInk} />} />
      <Button kind="secondary" label={t(lang(), "completeWithoutTime")} onPress={() => day.completeTask(block, undefined, finished)} />
    </Sheet>
  );
}

function StepButton({ label, onPress, children }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.stepButton, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

// The habit's real result: one-tap full / minimum / some, the amount and the
// time as they happened, a note; a saved result can be updated or cleared.
// Also opened from «العادات» (letter M), for today or yesterday.
export function HabitCheckInSheet({ habit, existing, defaultDuration, logDate, kicker = null, onSubmit, onClose }) {
  const [amount, setAmount] = useState(() => String(initialCheckInAmount(existing)));
  const [duration, setDuration] = useState(String(existing?.actual_duration_minutes ?? defaultDuration ?? habit.duration_minutes ?? 20));
  const [note, setNote] = useState(existing?.note || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const quick = habitQuickAmounts(habit);
  const actual = Number(amount || 0);
  const status = habitOutcome({ actual_amount: actual }, habit);
  const unit = habitUnitLabel(habit.unit, lang());
  const canClear = Number(existing?.actual_amount || 0) > 0;

  const save = async (payload) => {
    setSaving(true);
    setError("");
    try {
      await onSubmit(payload, habit);
      onClose();
    } catch {
      setError(t(lang(), "habitResultSaveError"));
      setSaving(false);
    }
  };
  const submit = () => {
    if (actual <= 0) return;
    save(buildHabitResultPayload({ habit, logDate, actualAmount: actual, durationMinutes: duration, note }));
  };
  const chips = [
    ["full", t(lang(), "habitQuickFull"), amountWithUnit(quick.full, habit.unit, lang()), status === "full", () => setAmount(String(quick.full))],
    ...(quick.hasDistinctMinimum ? [["minimum", t(lang(), "habitQuickMinimum"), amountWithUnit(quick.minimum, habit.unit, lang()), status === "minimum" && actual === quick.minimum, () => setAmount(String(quick.minimum))]] : []),
    ["some", t(lang(), "habitQuickSome"), t(lang(), "habitActualAmount"), status === "partial", () => { if (actual >= quick.minimum) setAmount(""); }],
  ];
  const StatusIcon = status === "full" ? CircleCheckBig : status === "minimum" ? Minimize2 : Gauge;

  return (
    <Sheet kicker={kicker || t(lang(), "habitActualResult")} title={localizeTitle(habit.title, lang())} lead={t(lang(), "habitCheckInDescription")} onClose={onClose}>
      <Row style={{ gap: 8 }} accessibilityLabel={t(lang(), "habitChooseResult")}>
        {chips.map(([id, label, small, on, onPress]) => (
          <Pressable key={id} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.quick, on && styles.quickOn]}>
            <Txt size="meta" weight={600} align="center" color={on ? colors.indigo : colors.ink}>{label}</Txt>
            <Txt size="meta" align="center" color={colors.muted} numberOfLines={1}>{small}</Txt>
          </Pressable>
        ))}
      </Row>
      {status === "none"
        ? <Txt size="meta" color={colors.muted}>{t(lang(), "habitPickResultFirst")}</Txt>
        : (
          <Row style={[styles.status, status === "partial" && { backgroundColor: colors.indigoSoft }]}>
            <StatusIcon size={20} color={status === "partial" ? colors.indigo : colors.green} />
            <View style={styles.flex}>
              <Txt weight={600}>{t(lang(), `habitResult_${status}`)}</Txt>
              <Txt size="meta" color={colors.muted}>{t(lang(), "habitResultTargetAmount", { amount: amountWithUnit(quick.full, habit.unit, lang()) })}</Txt>
            </View>
          </Row>
        )}
      <Row style={{ gap: 12, alignItems: "flex-start" }}>
        <View style={[styles.flex, { gap: 6 }]}>
          <Txt size="meta" weight={600}>{t(lang(), "habitActualAmount")}</Txt>
          <Row style={{ gap: 8 }}>
            <Field value={amount} onChangeText={(text) => setAmount(text.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" placeholder="0" style={styles.fieldFlex} />
            <Txt size="meta" color={colors.muted}>{unit}</Txt>
          </Row>
        </View>
        <View style={[styles.flex, { gap: 6 }]}>
          <Txt size="meta" weight={600}>{t(lang(), "habitActualTime")}</Txt>
          <Row style={{ gap: 8 }}>
            <Field value={duration} onChangeText={(text) => setDuration(text.replace(/[^0-9]/g, "").slice(0, 4))} keyboardType="number-pad" style={styles.fieldFlex} />
            <Txt size="meta" color={colors.muted}>{t(lang(), "minuteShort")}</Txt>
          </Row>
        </View>
      </Row>
      <View style={{ gap: 6 }}>
        <Txt size="meta" weight={600}>{t(lang(), "habitNoteOptional")}</Txt>
        <Field value={note} onChangeText={setNote} maxLength={500} placeholder={t(lang(), "habitNotePlaceholder")} />
      </View>
      {!!error && <Txt color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
      <Button label={t(lang(), existing ? "updateHabitResult" : "saveHabitResult")} onPress={submit} busy={saving} disabled={actual <= 0} icon={<Check size={18} color={colors.dawnInk} />} />
      {canClear && <Button kind="secondary" label={t(lang(), "habitClearResult")} onPress={() => save(clearedHabitResult(habit, logDate))} disabled={saving} icon={<X size={16} color={colors.indigo} />} />}
    </Sheet>
  );
}

// «لم أستطع»: only the places that exist now (nearest, after the next
// prayer, tomorrow for a task), one quiet line when some are missing.
function RecoverySheet({ day, block }) {
  const [now] = useState(() => new Date());
  const dayEnd = dayEndMinutes(timeToMinutes(day.dayStart), day.dayEnd);
  const suggestions = recoverySuggestions(block, day.schedule, dayEnd, minuteOnPlanDate(day.date, now));
  const options = [
    { id: "nearest", Icon: Clock3, title: t(lang(), "recoverNearest"), start: suggestions.nearest, description: suggestions.nearest !== null ? t(lang(), "recoverAt", { time: minutesToTime(suggestions.nearest % 1440) }) : "", disabled: suggestions.nearest === null },
    { id: "afterPrayer", Icon: MoonStar, title: t(lang(), "recoverAfterPrayer"), start: suggestions.afterPrayer, description: suggestions.afterPrayer !== null ? t(lang(), "recoverAfterPrayerAt", { time: minutesToTime(suggestions.afterPrayer % 1440) }) : "", disabled: suggestions.afterPrayer === null },
    { id: "tomorrow", Icon: CalendarDays, title: t(lang(), "recoverTomorrow"), start: null, description: t(lang(), "recoverTomorrowDescription"), disabled: !block.sourceId },
  ];

  return (
    <Sheet
      kicker={t(lang(), "recoveryKicker")}
      title={t(lang(), "recoveryTitle")}
      lead={t(lang(), "recoveryDescription", { title: block.title })}
      onClose={day.closeCheckIn}
      footer={<Principle text={t(lang(), "recoveryPrinciple")} />}
    >
      {options.some((option) => option.disabled && option.id !== "tomorrow") && <Txt size="meta" color={colors.muted}>{t(lang(), "recoverNoSpace")}</Txt>}
      {options.filter((option) => !option.disabled).map(({ id, Icon, title, description, start }) => (
        <Pressable
          key={id}
          onPress={() => day.recover(block, id, start)}
          accessibilityRole="button"
          accessibilityLabel={`${title}${t(lang(), "listComma")}${description}`}
          style={({ pressed }) => [styles.option, pressed && { opacity: 0.7 }]}
        >
          <View style={styles.optionIcon}><Icon size={19} color={colors.indigo} /></View>
          <View style={styles.flex}>
            <Txt weight={600}>{title}</Txt>
            <Txt size="meta" color={colors.muted}>{id === "tomorrow" ? description : <Num size="meta" color={colors.muted}>{description}</Num>}</Txt>
          </View>
          <ArrowForward size={17} color={colors.muted} />
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  fieldFlex: { flex: 1, minWidth: 0 },
  principle: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  task: { gap: 12, padding: 12, borderRadius: radius.card },
  taskIcon: { width: 36, height: 36, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  stepper: { gap: 12, justifyContent: "center" },
  stepButton: { width: 48, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  stepValue: { gap: 6 },
  stepInput: { width: 88, textAlign: "center", fontSize: 20, writingDirection: "ltr" },
  segment: { padding: 4, gap: 4, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  segmentItem: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: colors.surface },
  quick: { flex: 1, minHeight: 56, paddingVertical: 8, paddingHorizontal: 6, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, justifyContent: "center", gap: 2 },
  quickOn: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
  status: { gap: 12, padding: 12, borderRadius: radius.control, backgroundColor: colors.greenSoft },
  option: { flexDirection: "row-reverse", alignItems: "center", gap: 12, minHeight: 64, padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  optionIcon: { width: 40, height: 40, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
}));
