import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { useKeepAwake } from "expo-keep-awake";
import { habitQuickAmounts } from "@/lib/habitOutcome";
import { t } from "@/lib/i18n";
import { formatClock, routineStepKind, stepSecondsLeft } from "@/lib/routine";
import { Check, Minimize2, Pause, Play, SkipForward, X } from "./icons";
import { taskLook } from "./day/Timeline";
import { feedback } from "./feedback";
import { colors, radius } from "./theme";
import { Button, Num, Row, Txt } from "./ui";
import { isEnglish, lang, styleSheet } from "./lang";

// «ابدأ روتين الصباح · 3 خطوات · 35 د» (the website's RoutineStartButton):
// shown when two or more open blocks follow each other and start soon.
export function routineTitle(offer) {
  return t(lang(), `routine_${offer?.station || "any"}`);
}

export function RoutineStart({ offer, onStart }) {
  if (!offer) return null;
  return (
    <Pressable onPress={() => onStart(offer)} accessibilityRole="button" style={({ pressed }) => [styles.start, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={styles.startIcon}><Play size={18} color={colors.onGreen} fill={colors.onGreen} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt weight={700} color={colors.onGreen} style={{ fontSize: 15, lineHeight: 22 }}>{t(lang(), "routineStart", { title: routineTitle(offer) })}</Txt>
        <Txt size="meta" color={colors.onGreen} style={{ opacity: 0.85 }}>{t(lang(), "routineMeta", { count: offer.steps.length, minutes: offer.minutes })}</Txt>
      </View>
    </Pressable>
  );
}

const RING = 54;
const CIRCUMFERENCE = 2 * Math.PI * RING;

// Routine mode (Routinery, the website's RoutinePlayer): one step at a time,
// full screen, with a timer for the step's planned length. «تم» saves the
// step the normal way and moves straight on; a habit offers «أتممته» or
// «الحد الأدنى». Time running out never marks anything done.
export default function RoutinePlayer({ day, offer, onClose }) {
  const insets = useSafeAreaInsets();
  const steps = offer.steps;
  const title = routineTitle(offer);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState([]);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [pausedAt, setPausedAt] = useState(null);
  const [pausedMs, setPausedMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const done = index >= steps.length;
  const step = steps[index];
  // The screen stays on while the routine runs (DESIGN.md, Routine mode).
  useKeepAwake("bakoor-routine");
  const warned = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  // Each «تم» left an undo message on the day; none shows after the routine.
  const close = () => { day.clearMessage(); onClose(); };
  const effectiveNow = pausedAt ?? now;
  const secondsLeft = step ? stepSecondsLeft(step, startedAt, effectiveNow, pausedMs) : 0;
  const totalSeconds = step ? Math.max(1, (step.end - step.start) * 60) : 1;
  const fraction = Math.min(1, Math.max(0, 1 - secondsLeft / totalSeconds));
  const timeUp = secondsLeft <= 0;
  // Time running out taps once per step; it never marks anything done.
  useEffect(() => {
    if (timeUp && step && warned.current !== step.id) { warned.current = step.id; feedback("tap"); }
  }, [timeUp, step?.id]);
  const elapsedMinutes = () => Math.max(1, Math.round((effectiveNow - startedAt - pausedMs) / 60000));

  const next = (wasDone) => {
    if (wasDone) setFinished((list) => [...list, { id: step.id, minutes: elapsedMinutes(), prayer: step.kind === "prayer" }]);
    setIndex((value) => value + 1);
    setStartedAt(Date.now());
    setPausedAt(null);
    setPausedMs(0);
    setNote("");
  };
  const complete = async (how = "full") => {
    if (busy || !step) return;
    setBusy(true);
    setNote("");
    const result = await day.completeRoutineStep(step, { minutes: elapsedMinutes(), how });
    setBusy(false);
    if (result.ok) next(true);
    else setNote(result.text || "");
  };
  const togglePause = () => {
    if (pausedAt) { setPausedMs((value) => value + (Date.now() - pausedAt)); setPausedAt(null); }
    else setPausedAt(Date.now());
  };

  const kind = step ? routineStepKind(step) : "simple";
  const habit = kind === "habit" ? day.data?.habits?.find((item) => item.id === step.sourceHabitId) : null;
  const quick = habit ? habitQuickAmounts(habit) : null;
  const look = step ? taskLook(step.icon, step.kind) : null;
  const finishedMinutes = finished.reduce((sum, item) => sum + item.minutes, 0);

  return (
    <Modal visible animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
        <Row style={styles.top}>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t(lang(), "routineClose")} style={styles.close}>
            <X size={20} color={colors.ink} />
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt weight={700} style={{ fontSize: 17, lineHeight: 24 }} accessibilityRole="header">{title}</Txt>
            {!done && <Txt size="meta" color={colors.muted}>{t(lang(), "routineStepOf", { current: index + 1, total: steps.length })}</Txt>}
          </View>
        </Row>
        <Row style={styles.progress} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {steps.map((item, position) => (
            <View key={item.id} style={styles.bar}>
              <View style={[styles.barFill, { width: `${position < index ? 100 : position === index ? fraction * 100 : 0}%` }]} />
            </View>
          ))}
        </Row>

        {done ? (
          <View style={styles.middle} accessibilityLiveRegion="polite">
            <View style={styles.finishedMark}><Check size={40} color={colors.onGreen} /></View>
            <Txt weight={700} align="center" style={styles.stepTitle}>{t(lang(), "routineFinishedTitle", { title })}</Txt>
            <Txt align="center" color={colors.muted}>{t(lang(), "routineFinishedStats", { done: finished.length, total: steps.length, minutes: finishedMinutes })}</Txt>
            {finished.some((item) => item.prayer) && <Txt weight={600} align="center" color={colors.green} style={{ fontSize: 17, lineHeight: 26 }}>{t(lang(), "routineAccepted")}</Txt>}
            <Button label={t(lang(), "routineBack")} onPress={close} style={{ minWidth: 220, marginTop: 12 }} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={[styles.stepWrap, { paddingBottom: insets.bottom + 20 }]}>
            <View key={step.id} style={styles.middle} accessibilityLiveRegion="polite">
              <View style={[styles.icon, { backgroundColor: look.soft }]}><look.Icon size={26} color={look.color} /></View>
              <Txt weight={700} align="center" style={styles.stepTitle}>{step.title}</Txt>
              {(step.minimumVersion || habit) && (
                <Txt align="center" color={colors.muted} style={{ fontSize: 14, lineHeight: 22 }}>
                  {habit ? t(lang(), "routineHabitTarget", { full: quick.full, minimum: quick.minimum }) : step.minimumVersion}
                </Txt>
              )}
              <View style={styles.timer} accessible accessibilityRole="timer" accessibilityLabel={timeUp ? t(lang(), "routineTimeUp") : t(lang(), "routineTimeLeft", { time: formatClock(secondsLeft) })}>
                <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: "-90deg" }, { scaleY: -1 }] }]}>
                  <Svg width="100%" height="100%" viewBox="0 0 120 120">
                    <Circle cx="60" cy="60" r={RING} stroke={colors.goldSoft} strokeWidth={6} fill="none" />
                    <Circle cx="60" cy="60" r={RING} stroke={colors.gold} strokeWidth={6} fill="none" strokeLinecap="round" strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * fraction} />
                  </Svg>
                </View>
                <Num weight={700} color={timeUp ? colors.muted : colors.ink} style={[styles.clock, pausedAt && { opacity: 0.55 }]}>
                  {timeUp ? `+${formatClock(secondsLeft)}` : formatClock(secondsLeft)}
                </Num>
                {(timeUp || pausedAt) && <Txt size="meta" color={colors.muted} style={styles.timerNote}>{t(lang(), timeUp ? "routineTimeUp" : "routinePaused")}</Txt>}
              </View>
            </View>
            <View style={styles.actions}>
              {note ? <Txt size="meta" weight={600} align="center" color={colors.coral} accessibilityLiveRegion="polite">{note}</Txt> : null}
              <Button label={t(lang(), habit ? "routineDoneFull" : "routineDone")} onPress={() => complete("full")} busy={busy} icon={<Check size={20} color={colors.dawnInk} />} style={{ minHeight: 56 }} />
              {habit && quick.hasDistinctMinimum && (
                <Button kind="secondary" label={t(lang(), "routineMinimum", { value: quick.minimum })} onPress={() => complete("minimum")} disabled={busy} icon={<Minimize2 size={17} color={colors.indigo} />} />
              )}
              <Row style={{ gap: 10 }}>
                <Button kind="secondary" label={t(lang(), pausedAt ? "routineResume" : "routinePause")} onPress={togglePause} icon={pausedAt ? <Play size={17} color={colors.indigo} /> : <Pause size={17} color={colors.indigo} />} style={{ flex: 1 }} />
                <Button kind="secondary" label={t(lang(), "routineSkip")} onPress={() => next(false)} disabled={busy} icon={<View style={{ transform: isEnglish() ? [] : [{ scaleX: -1 }] }}><SkipForward size={17} color={colors.indigo} /></View>} style={{ flex: 1 }} />
              </Row>
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = styleSheet(() => ({
  start: { flexDirection: "row-reverse", alignItems: "center", gap: 12, minHeight: 72, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16, borderRadius: 16, backgroundColor: colors.green },
  startIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" },
  screen: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 16, gap: 18 },
  top: { gap: 12, alignItems: "center" },
  close: { width: 48, height: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
  progress: { gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 99, overflow: "hidden", backgroundColor: colors.hairline, flexDirection: "row-reverse" },
  barFill: { height: 4, backgroundColor: colors.gold },
  stepWrap: { flexGrow: 1, gap: 24 },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  stepTitle: { fontSize: 28, lineHeight: 38 },
  timer: { width: 240, maxWidth: "64%", aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  clock: { fontSize: 56, lineHeight: 68 },
  timerNote: { position: "absolute", bottom: "24%" },
  actions: { gap: 10 },
  finishedMark: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", backgroundColor: colors.gold },
}));
