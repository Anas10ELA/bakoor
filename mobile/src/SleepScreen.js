import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getLocalDate } from "@/lib/dayPath";
import { t } from "@/lib/i18n";
import { prayerRequest } from "@/lib/liveDay";
import { applyOffsets, normalizeRules } from "@/lib/prayerRules";
import { clockTime, dayEndForBedtime, formatSleepHours, parseClock } from "@/lib/sleep";
import { SLEEP_LATENCIES, SLEEP_PRESETS, SLEEP_STEP, sleepDefaults, sleepView, stepDuration } from "@/lib/sleepView";
import { zoneDifferenceMinutes } from "@/lib/zonedTime";
import { AlarmClock, BedDouble, Check, ChevronDown, Clock3, Minus, MoonStar, Plus, Sunrise, TriangleAlert, X } from "./icons";
import { todayTimes } from "./prayerTimes";
import Sheet from "./Sheet";
import TimeField from "./TimeField";
import { colors, radius, shadow } from "./theme";
import { Button, Num, Row, Txt } from "./ui";
import { lang, styleSheet, clockText } from "./lang";

// «مساعد النوم» (the website's SleepCalculator, DESIGN.md): when to sleep
// or wake for the length you choose, Fajr inside or outside that night,
// «الاستيقاظ قبل الفجر بـ15 دقيقة», and after a short night «نم الآن حتى
// الفجر» with a nap after Dhuhr that goes into the day's path in one tap.
// The one gold action saves the usual times to the account, and the bedtime
// also ends the planned day, so the plan and the sleep helper agree.

// "22:30" → ["10:30", "م"].
const clockParts = (value) => {
  const minute = parseClock(value);
  if (minute === null) return ["--:--", ""];
  const [time, period] = clockText(minute).split(" ");
  return [time, period];
};

function Clock({ value, size = 15, weight = 700, color = colors.ink }) {
  const [time, period] = clockParts(value);
  return (
    <Txt color={color} style={{ fontSize: size, lineHeight: Math.round(size * 1.35) }}>
      <Num weight={weight} color={color} style={{ fontSize: size, lineHeight: Math.round(size * 1.35) }}>{time}</Num>
      {period ? ` ${period}` : ""}
    </Txt>
  );
}

export default function SleepScreen({ preference, onSave, onAddNap, onOpenDay, onClose }) {
  const insets = useSafeAreaInsets();
  const start = useMemo(() => sleepDefaults(preference), []);
  const [mode, setMode] = useState("wake");
  const [bedtime, setBedtime] = useState(start.bedtime);
  const [wakeTime, setWakeTime] = useState(start.wakeTime);
  const [duration, setDuration] = useState(start.duration);
  const [latency, setLatency] = useState(start.latency);
  const [latencyOpen, setLatencyOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  // «نم الآن حتى الفجر» is a plan for one night, on its own card; it never
  // changes the usual times the form saves.
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [napState, setNapState] = useState("idle");
  const [deviceNow, setDeviceNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setDeviceNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // The city's times from the phone, with the mosque's minutes.
  const request = useMemo(() => prayerRequest(preference), [preference]);
  const offsets = useMemo(() => normalizeRules(preference?.prayer_rules).offsets, [preference]);
  const timingsFor = (date) => {
    const day = todayTimes(request, date);
    return day ? applyOffsets(day.timings, offsets) : null;
  };
  const zone = useMemo(() => todayTimes(request, getLocalDate())?.timezone || null, [request]);
  const view = sleepView({ mode, bedtime, wakeTime, duration, latency, deviceNow, zone, timingsFor });
  const { result, fajr, fajrPlan } = view;
  const emergency = emergencyOpen && fajrPlan && !fajrPlan.fitsTonight ? fajrPlan : null;
  const opened = useRef(false);
  useEffect(() => {
    if (!view.afterMidnight || opened.current) return;
    opened.current = true;
    setEmergencyOpen(true);
  }, [view.afterMidnight]);

  const update = (setter, value) => { setter(value); setSaved(false); setError(""); };
  const switchMode = (next) => {
    if (next === mode) return;
    if (result) { setBedtime(result.bedtime); setWakeTime(result.wakeTime); }
    update(setMode, next);
  };
  const applyBeforeFajr = () => {
    if (!fajrPlan) return;
    if (!fajrPlan.fitsTonight) { setEmergencyOpen(true); setNapState("idle"); return; }
    setMode("bed");
    update(setWakeTime, fajrPlan.wakeTime);
  };
  const addNap = async () => {
    if (!emergency || view.napStart === null || napState === "saving") return;
    setNapState("saving");
    try {
      await onAddNap({ date: view.napDate, start: view.napStart, end: view.napStart + emergency.napMinutes, title: t(lang(), "sleepNapTitle") });
      setNapState("added");
    } catch {
      setNapState("error");
    }
  };
  const save = async () => {
    if (!result || saving) return;
    setSaving(true);
    setError("");
    try {
      const dayEnd = dayEndForBedtime(result.bedtime, view.todayIsha, preference?.day_start_time || "04:00");
      await onSave({ sleep_start_time: result.bedtime, sleep_wake_time: result.wakeTime, sleep_duration_minutes: result.duration, sleep_latency_minutes: result.latency, ...(dayEnd ? { day_end_time: dayEnd } : {}) });
      setSaved(true);
    } catch {
      setError(t(lang(), "sleepSaveError"));
    } finally {
      setSaving(false);
    }
  };

  const napDay = t(lang(), view.napDate === view.today ? "sleepDayToday" : "sleepDayTomorrow");
  const offsetKey = result ? (result.dayOffset > 0 ? "sleepNextDay" : result.dayOffset < 0 ? "sleepPreviousDay" : "sleepSameDay") : null;
  const emergencyCard = emergency && (
    <View style={[styles.card, styles.emergency]} accessibilityLiveRegion="polite">
      <Row style={{ gap: 10, alignItems: "flex-start" }}>
        <MoonStar size={18} color={colors.indigo} />
        <View style={{ flex: 1, gap: 4 }}>
          {emergency.tooLate ? (
            <Txt weight={700}>{t(lang(), "sleepTooLateForSleep")}</Txt>
          ) : (
            <Txt weight={700}>
              {`${t(lang(), "sleepNowUntilFajr")}: `}<Clock value={emergency.bedtime} />{" – "}<Clock value={emergency.wakeTime} />
              {` (${formatSleepHours(emergency.sleepMinutes)} ${t(lang(), "sleepHours")})`}
            </Txt>
          )}
          <Txt size="meta" color={colors.muted}>{t(lang(), "sleepNapAfterDhuhr", { value: emergency.napMinutes })}</Txt>
          <Txt size="meta" color={colors.muted}>{t(lang(), "sleepEmergencyNotSaved")}</Txt>
          {napState === "error" && <Txt size="meta" weight={600} color={colors.coral}>{t(lang(), "sleepNapError")}</Txt>}
        </View>
      </Row>
      {view.napStart !== null && (
        <Button
          kind="secondary"
          label={t(lang(), napState === "added" ? "sleepNapAdded" : "sleepAddNap", { day: napDay })}
          onPress={addNap}
          busy={napState === "saving"}
          disabled={napState === "added"}
          icon={<Check size={17} color={colors.indigo} />}
        />
      )}
    </View>
  );

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
        <Row style={styles.top}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t(lang(), "close")} style={styles.close}>
            <X size={20} color={colors.ink} />
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), "sleepKicker")}</Txt>
            <Txt weight={700} style={styles.title} accessibilityRole="header">{t(lang(), "sleepTitle")}</Txt>
          </View>
        </Row>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
          <Txt color={colors.muted} style={styles.small14}>{t(lang(), "sleepSubtitle")}</Txt>
          {view.afterMidnight && emergencyCard}

          <Row style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "sleepMode")}>
            {[["wake", "sleepFindWake", Sunrise], ["bed", "sleepFindBed", MoonStar]].map(([key, label, Icon]) => {
              const on = mode === key;
              return (
                <Pressable key={key} onPress={() => switchMode(key)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.segmentItem, on && styles.segmentOn]}>
                  <Icon size={18} color={on ? colors.ink : colors.muted} />
                  <Txt weight={600} color={on ? colors.ink : colors.muted}>{t(lang(), label)}</Txt>
                </Pressable>
              );
            })}
          </Row>

          {result ? (
            <View style={[styles.card, styles.answer]} accessibilityLiveRegion="polite">
              <View style={styles.answerIcon}>{mode === "wake" ? <AlarmClock size={26} color={colors.goldText} /> : <BedDouble size={26} color={colors.goldText} />}</View>
              <Txt weight={700}>{t(lang(), mode === "wake" ? "sleepWakeResult" : "sleepBedResult")}</Txt>
              <Clock value={result.resultTime} size={44} />
              <Txt size="meta" color={colors.muted}>{t(lang(), offsetKey)}</Txt>
            </View>
          ) : (
            <Txt weight={600} color={colors.coral} accessibilityLiveRegion="polite">{t(lang(), "sleepInvalid")}</Txt>
          )}

          <View style={[styles.card, { gap: 16 }]} accessibilityLabel={t(lang(), "sleepInputs")}>
            <View style={{ gap: 6 }}>
              <Txt weight={700} style={styles.small14}>{t(lang(), mode === "wake" ? "sleepBedInput" : "sleepWakeInput")}</Txt>
              <TimeField
                value={mode === "wake" ? bedtime : wakeTime}
                label={t(lang(), mode === "wake" ? "sleepBedInput" : "sleepWakeInput")}
                onChange={(value) => update(mode === "wake" ? setBedtime : setWakeTime, value)}
              />
            </View>
            <View style={{ gap: 8 }}>
              <Txt weight={700} style={styles.small14}>{t(lang(), "sleepDuration")}</Txt>
              <Row style={styles.stepper}>
                <StepButton label={t(lang(), "appSleepLess")} disabled={duration <= 60} onPress={() => update(setDuration, stepDuration(duration, -SLEEP_STEP))} icon={<Minus size={18} color={colors.ink} />} />
                <Txt align="center" style={styles.flex} accessibilityLiveRegion="polite">
                  <Num weight={700} style={styles.durationValue}>{formatSleepHours(duration)}</Num>{` ${t(lang(), "sleepHours")}`}
                </Txt>
                <StepButton label={t(lang(), "appSleepMore")} disabled={duration >= 720} onPress={() => update(setDuration, stepDuration(duration, SLEEP_STEP))} icon={<Plus size={18} color={colors.ink} />} />
              </Row>
              <Row style={{ gap: 8 }}>
                {SLEEP_PRESETS.map((minutes) => {
                  const on = Number(duration) === minutes;
                  return (
                    <Pressable key={minutes} onPress={() => update(setDuration, minutes)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                      <Txt weight={600} color={on ? colors.indigo : colors.ink}><Num weight={600} color={on ? colors.indigo : colors.ink}>{minutes / 60}</Num>{` ${t(lang(), "sleepHours")}`}</Txt>
                    </Pressable>
                  );
                })}
              </Row>
            </View>
            <View style={{ gap: 6 }}>
              <Txt weight={700} style={styles.small14}>{t(lang(), "sleepLatency")}</Txt>
              <Pressable onPress={() => setLatencyOpen(true)} accessibilityRole="button" accessibilityLabel={`${t(lang(), "sleepLatency")}: ${t(lang(), "minutes", { value: latency })}`} style={styles.select}>
                <Txt style={styles.flex}>{t(lang(), "minutes", { value: latency })}</Txt>
                <ChevronDown size={18} color={colors.muted} />
              </Pressable>
            </View>
            <Row style={{ gap: 8, alignItems: "flex-start" }}>
              <Clock3 size={15} color={colors.muted} />
              <Txt size="meta" color={colors.muted} style={styles.flex}>{t(lang(), "sleepAssumption")}</Txt>
            </Row>
          </View>

          {result && (
            <View style={[styles.card, { gap: 4 }]} accessibilityLabel={t(lang(), "sleepResult")}>
              {[[BedDouble, "sleepBedInput", result.bedtime], [MoonStar, "sleepAsleep", clockTime(result.asleep)], [Sunrise, "sleepWakeInput", result.wakeTime]].map(([Icon, label, value]) => (
                <Row key={label} style={styles.sequenceRow}>
                  <Icon size={18} color={colors.muted} />
                  <Txt style={styles.flex}>{t(lang(), label)}</Txt>
                  <Clock value={value} />
                </Row>
              ))}
              <Txt size="meta" color={colors.muted} style={{ paddingTop: 6 }}>{t(lang(), "sleepTotal", { hours: formatSleepHours(result.duration), minutes: result.latency })}</Txt>
              {result.clockShift !== 0 && <Txt size="meta" color={colors.muted}>{t(lang(), "sleepClockShift", { hours: formatSleepHours(result.duration) })}</Txt>}
              {zoneDifferenceMinutes(deviceNow, view.zone) !== 0 && <Txt size="meta" color={colors.muted}>{t(lang(), "sleepZoneNote", { zone: view.zone })}</Txt>}
            </View>
          )}

          {result && (
            <View style={[styles.card, styles.fajr, view.overlapsFajr && styles.fajrConflict]}>
              <Row style={{ gap: 10, alignItems: "flex-start" }}>
                {view.overlapsFajr ? <TriangleAlert size={18} color={colors.goldText} /> : <MoonStar size={18} color={colors.indigo} />}
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt weight={700}>
                    {t(lang(), view.fajrToday ? "sleepFajrToday" : "sleepFajr")}
                    {fajr ? " · " : ""}
                    {fajr ? <Clock value={fajr} /> : null}
                  </Txt>
                  <Txt size="meta" color={colors.muted}>{t(lang(), !fajr ? "sleepFajrUnavailable" : view.overlapsFajr ? "sleepFajrConflict" : "sleepFajrClear")}</Txt>
                </View>
              </Row>
              {fajr && <Button kind="secondary" label={t(lang(), fajrPlan && !fajrPlan.fitsTonight ? "sleepNowUntilFajr" : "sleepBeforeFajr")} onPress={applyBeforeFajr} icon={<Sunrise size={17} color={colors.indigo} />} />}
              {fajrPlan && !fajrPlan.fitsTonight && !emergency && (
                <Txt size="meta" color={colors.muted}>
                  {fajrPlan.tooLate ? t(lang(), "sleepTooLateForSleep") : <>{`${t(lang(), "sleepNowUntilFajr")} (`}<Clock value={fajrPlan.bedtime} size={13} weight={600} color={colors.muted} />{" – "}<Clock value={fajrPlan.wakeTime} size={13} weight={600} color={colors.muted} />{")"}</>}
                  {` · ${t(lang(), "sleepNapAfterDhuhr", { value: fajrPlan.napMinutes })}`}
                </Txt>
              )}
            </View>
          )}

          {!view.afterMidnight && emergencyCard}
          {error ? <Txt size="meta" weight={600} color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
          {result && <Button label={t(lang(), saved ? "sleepSaved" : "sleepSave")} onPress={save} busy={saving} disabled={saved} icon={<Check size={19} color={colors.dawnInk} />} />}
          <Button kind="text" label={t(lang(), "openDayPath")} onPress={onOpenDay} />
        </ScrollView>
      </View>
      {latencyOpen && (
        <Sheet title={t(lang(), "sleepLatency")} onClose={() => setLatencyOpen(false)}>
          <View>
            {SLEEP_LATENCIES.map((minutes) => {
              const on = minutes === latency;
              return (
                <Pressable key={minutes} onPress={() => { setLatencyOpen(false); update(setLatency, minutes); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, on && styles.optionOn]}>
                  <Txt style={styles.flex} weight={on ? 700 : 400} color={on ? colors.indigo : colors.ink}>{t(lang(), "minutes", { value: minutes })}</Txt>
                  {on && <Check size={18} color={colors.indigo} />}
                </Pressable>
              );
            })}
          </View>
        </Sheet>
      )}
    </Modal>
  );
}

function StepButton({ icon, label, disabled, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} style={[styles.stepButton, disabled && { opacity: 0.4 }]}>
      {icon}
    </Pressable>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.canvas },
  top: { gap: 12, alignItems: "center", paddingHorizontal: 16, paddingBottom: 8 },
  close: { width: 48, height: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
  title: { fontSize: 20, lineHeight: 28 },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 14 },
  small14: { fontSize: 14, lineHeight: 22 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 12, ...shadow },
  segment: { gap: 8, padding: 4, borderRadius: 999, backgroundColor: colors.indigoSoft },
  segmentItem: { flex: 1, minHeight: 48, borderRadius: 999, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  segmentOn: { backgroundColor: colors.surface },
  answer: { alignItems: "center", gap: 6 },
  answerIcon: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: colors.goldSoft },
  stepper: { gap: 12, alignItems: "center" },
  stepButton: { width: 48, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  durationValue: { fontSize: 22, lineHeight: 30 },
  chip: { flex: 1, minHeight: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  chipOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  select: { minHeight: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  sequenceRow: { gap: 10, minHeight: 40, alignItems: "center" },
  fajr: { gap: 12 },
  fajrConflict: { backgroundColor: colors.goldSoft },
  emergency: { borderWidth: 1, borderColor: colors.hairline },
  option: { minHeight: 52, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 12, borderRadius: radius.control, gap: 8 },
  optionOn: { backgroundColor: colors.indigoSoft },
}));
