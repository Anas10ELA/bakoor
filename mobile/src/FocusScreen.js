import { useEffect, useRef, useState } from "react";
import { AppState, Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeepAwake } from "expo-keep-awake";
import { formatCountdown, sessionElapsedSeconds, toggleSession } from "@/lib/countdown";
import { minutesToTime } from "@/lib/dayPath";
import { focusProgress, recoveredTimer } from "@/lib/focusMemory";
import { t } from "@/lib/i18n";
import { quietUntil } from "@/lib/focusQuiet";
import { BellOff, CircleCheckBig, Focus, Minimize2, Pause, Play, Square, Timer, TriangleAlert, X } from "./icons";
import { startQuiet, stopQuiet } from "./focusQuiet";
import { formatDuration } from "./day/format";
import { taskLook } from "./day/Timeline";
import Reservoir from "./Reservoir";
import { colors, radius } from "./theme";
import { Num, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// The running timer (the website's useFocusTimer): it ticks each second,
// and saves a checkpoint every five seconds and whenever the app leaves the
// screen, so a closed app loses at most a few seconds.
function useFocusTimer({ initialSession, onCheckpoint }) {
  const session = useRef(initialSession || { elapsedMs: 0, startedAt: Date.now() });
  const checkpoint = useRef(onCheckpoint);
  checkpoint.current = onCheckpoint;
  const [elapsedSeconds, setElapsedSeconds] = useState(() => sessionElapsedSeconds(session.current, Date.now()));
  const [running, setRunning] = useState(session.current.startedAt !== null);
  const readElapsed = () => sessionElapsedSeconds(session.current, Date.now());

  useEffect(() => {
    const refresh = () => setElapsedSeconds(sessionElapsedSeconds(session.current, Date.now()));
    const flush = () => checkpoint.current?.(session.current);
    const ticker = running ? setInterval(refresh, 1000) : null;
    const saver = setInterval(flush, 5000);
    const watch = AppState.addEventListener("change", (state) => (state === "active" ? refresh() : flush()));
    return () => {
      if (ticker !== null) clearInterval(ticker);
      clearInterval(saver);
      watch.remove();
    };
  }, [running]);

  const toggle = () => {
    const now = Date.now();
    const next = toggleSession(session.current, now);
    if (checkpoint.current?.(next) === false) return;
    session.current = next;
    setElapsedSeconds(sessionElapsedSeconds(session.current, now));
    setRunning(session.current.startedAt !== null);
  };
  return { elapsedSeconds, running, toggle, readElapsed, readSession: () => ({ ...session.current }) };
}

// «وضع التركيز» (the website's FocusSession): one task on the whole screen,
// its time draining, pause / resume, and «إنهاء المهمة» with the real minutes.
export default function FocusScreen({ focus, onFinish }) {
  // The screen stays on while a focus session is open.
  useKeepAwake("bakoor-focus");
  const record = focus.active;
  const block = record.block;
  const insets = useSafeAreaInsets();
  const { elapsedSeconds, running, toggle, readElapsed, readSession } = useFocusTimer({ initialSession: record.timer, onCheckpoint: focus.checkpoint });
  const [finishing, setFinishing] = useState(false);
  // «عدم الإزعاج أثناء التركيز» (letter Y): on while this screen is open,
  // when the person turned it on; the phone puts it back by itself at the
  // block's end if Bakoor is closed meanwhile.
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    setQuiet(startQuiet(quietUntil({ durationMinutes: block.duration, elapsedMs: readElapsed() * 1000 })));
    return () => stopQuiet();
  }, []);
  const progress = focusProgress(block.duration, elapsedSeconds);
  const { color } = taskLook(block.icon, block.kind);

  const close = () => { if (!finishing) focus.suspend(readSession()); };
  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await onFinish(block.id, focusProgress(block.duration, readElapsed()).minutes);
      focus.suspend(readSession());
    } finally { setFinishing(false); }
  };

  return (
    <Modal visible animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <Row style={styles.header}>
          <Row style={{ gap: 8 }}>
            <Focus size={18} color={colors.green} />
            <Txt size="meta" weight={700} color={colors.green}>{t(lang(), "focusMode")}</Txt>
          </Row>
          <Pressable onPress={close} disabled={finishing} accessibilityRole="button" accessibilityLabel={t(lang(), "exitFocus")} style={styles.close}>
            <X size={20} color={colors.muted} />
          </Pressable>
        </Row>
        <ScrollView contentContainerStyle={[styles.main, { paddingBottom: insets.bottom + 32 }]}>
          <Txt weight={700} align="center" color={colors.green} style={styles.kicker}>{t(lang(), "oneTaskNow")}</Txt>
          <Txt weight={700} align="center" style={styles.title}>{block.title}</Txt>
          {focus.error && (
            <Row style={styles.error} accessibilityLiveRegion="polite">
              <TriangleAlert size={18} color={colors.coral} />
              <Txt size="meta" color={colors.coral} style={styles.flex}>{t(lang(), "focusStorageError")}</Txt>
            </Row>
          )}
          <Txt align="center" color={colors.muted} style={styles.small}>
            <Num color={colors.muted} style={styles.small}>{minutesToTime(block.start % 1440)} - {minutesToTime(block.end % 1440)}</Num>{` · ${formatDuration(block.duration)}`}
          </Txt>
          {quiet && (
            <Row style={styles.quiet}>
              <BellOff size={15} color={colors.muted} />
              <Txt size="meta" color={colors.muted}>{t(lang(), "focusQuietOn")}</Txt>
            </Row>
          )}
          {block.isMinimum && (
            <Row style={styles.minimum}>
              <Minimize2 size={15} color={colors.goldText} />
              <Txt size="meta" weight={700} color={colors.goldText}>{`${t(lang(), "minimumTarget")}: ${block.minimumVersion}`}</Txt>
            </Row>
          )}
          <Row style={styles.display}>
            <Reservoir block={block} fraction={progress.countdown.fraction} moving={running && !progress.overtime} label={t(lang(), "focusTimeRemaining")} height={200} />
            <View style={styles.timer} accessible accessibilityLabel={t(lang(), "focusTimeRemaining")}>
              <Timer size={22} color={color} />
              <Num weight={700} style={[styles.clock, { color: progress.overtime ? colors.ink : color }]}>
                {progress.overtime ? "+" : ""}{formatCountdown(Math.abs(progress.remainingSeconds))}
              </Num>
              <Txt color={colors.muted} style={styles.small}>{t(lang(), progress.overtime ? "overtime" : "focusTimeRemaining")}</Txt>
              <Txt size="meta" color={colors.muted} style={{ minHeight: 20 }}>{running ? "" : t(lang(), "countdownPaused")}</Txt>
            </View>
          </Row>
          <Row style={styles.controls}>
            <Pressable onPress={toggle} disabled={finishing} accessibilityRole="button" accessibilityState={{ selected: !running }} style={({ pressed }) => [styles.control, styles.pause, pressed && styles.pressed]}>
              {running ? <Pause size={19} color={colors.ink} /> : <Play size={19} color={colors.ink} />}
              <Txt weight={700}>{t(lang(), running ? "pause" : "resume")}</Txt>
            </Pressable>
            <Pressable onPress={finish} disabled={finishing} accessibilityRole="button" style={({ pressed }) => [styles.control, styles.finish, (pressed || finishing) && styles.pressed]}>
              <CircleCheckBig size={19} color={colors.dawnInk} />
              <Txt weight={700} color={colors.dawnInk}>{t(lang(), "finishTask")}</Txt>
            </Pressable>
          </Row>
        </ScrollView>
      </View>
    </Modal>
  );
}

// «جلسة تركيز محفوظة» (the website's FocusRecovery): a session left by closing
// the screen or the app, with the time it had recorded; resume it, or end it
// without completing the task.
export function FocusRecovery({ focus }) {
  if (!focus.recovery && !focus.error) return null;
  const record = focus.recovery;
  return (
    <View style={styles.recovery} accessibilityLabel={t(lang(), "savedFocusTitle")}>
      {focus.error && (
        <Row style={styles.error} accessibilityLiveRegion="polite">
          <TriangleAlert size={18} color={colors.coral} />
          <Txt size="meta" color={colors.coral} style={styles.flex}>{t(lang(), focus.error.code === "FOCUS_CHANGED" ? "focusChanged" : "focusStorageError")}</Txt>
        </Row>
      )}
      {record && (
        <>
          <Row style={{ gap: 12, alignItems: "flex-start" }}>
            <Timer size={20} color={colors.green} style={{ marginTop: 2 }} />
            <View style={[styles.flex, { gap: 4 }]}>
              <Txt size="meta" color={colors.muted}>{t(lang(), "savedFocusTitle")}</Txt>
              <Txt weight={700}>{record.block.title}</Txt>
              <Txt size="meta" color={colors.muted}>
                <Num size="meta" color={colors.muted}>{formatCountdown(recoveredTimer(record).elapsedMs / 1000)}</Num>{` · ${t(lang(), "savedFocusTime")}`}
              </Txt>
            </View>
          </Row>
          {!focus.canResume && <Txt size="meta" color={colors.muted}>{t(lang(), "focusPlanChanged")}</Txt>}
          <View style={{ gap: 8 }}>
            <Pressable onPress={focus.resume} disabled={!focus.canResume} accessibilityRole="button" accessibilityState={{ disabled: !focus.canResume }} style={({ pressed }) => [styles.control, styles.finish, !focus.canResume && styles.disabled, pressed && styles.pressed]}>
              <Play size={17} color={colors.dawnInk} />
              <Txt weight={700} color={colors.dawnInk}>{t(lang(), "resumeSavedFocus")}</Txt>
            </Pressable>
            <Pressable onPress={() => focus.discard()} accessibilityRole="button" accessibilityHint={t(lang(), "endSavedFocusHint")} style={({ pressed }) => [styles.control, styles.pause, pressed && styles.pressed]}>
              <Square size={16} color={colors.ink} />
              <Txt weight={600}>{t(lang(), "endSavedFocus")}</Txt>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.canvas },
  header: { minHeight: 64, justifyContent: "space-between", paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: colors.hairline, backgroundColor: colors.surface },
  close: { width: 44, height: 44, borderRadius: 8, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  main: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 20, paddingTop: 32, gap: 8 },
  kicker: { fontSize: 13, lineHeight: 20 },
  title: { fontSize: 30, lineHeight: 40 },
  small: { fontSize: 13, lineHeight: 20 },
  quiet: { gap: 6, justifyContent: "center" },
  minimum: { gap: 6, marginTop: 4, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 6, backgroundColor: colors.goldSoft },
  display: { alignSelf: "stretch", maxWidth: 400, gap: 16, marginVertical: 24, alignItems: "center" },
  timer: { flex: 1, gap: 8, alignItems: "flex-end" },
  clock: { fontSize: 40, lineHeight: 52 },
  controls: { gap: 10, alignSelf: "stretch", maxWidth: 400 },
  control: { flex: 1, minHeight: 48, borderRadius: 8, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  pause: { borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  finish: { backgroundColor: colors.dawnAction },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
  error: { gap: 8, padding: 10, borderRadius: 8, backgroundColor: colors.coralSoft },
  recovery: { gap: 12, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.hairline },
}));
