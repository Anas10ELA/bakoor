import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Check, CheckCircle2, GripVertical, Plus, RotateCcw } from "./icons";
import { ArrowBack } from "./directionIcons";
import { t } from "@/lib/i18n";
import { minuteOnPlanDate, timeToMinutes, dayEndMinutes } from "@/lib/dayPath";
import { freeDurationText } from "@/lib/dayGaps";
import { activeBlock, dayRisk, offerGap, shrinkSpentGaps, timelineGaps } from "@/lib/liveDay";
import { moveBounds } from "@/lib/dayEdit";
import { incomingPlacement } from "@/lib/incomingTask";
import Timeline from "./day/Timeline";
import GapSheet from "./day/GapSheet";
import PlanOptions from "./day/PlanOptions";
import CheckInSheets from "./day/CheckInSheets";
import { ConflictCard, DayMenu, DayMenuButton, RescueSheet, RescueSummary, ReviewSheet } from "./day/DaySheets";
import { ShareSheet } from "./Blueprints";
import { weekdayOf } from "@/lib/blueprint";
import { routineOffer } from "@/lib/routine";
import RoutinePlayer, { RoutineStart } from "./RoutinePlayer";
import { FocusRecovery } from "./FocusScreen";
import Setup from "./day/Setup";
import DeleteSheet from "./day/DeleteSheet";
import TomorrowSheet from "./day/TomorrowSheet";
import { closable } from "@/lib/taskStates";
import { buildHabits } from "@/lib/habitKinds";
import { storage } from "./prayerTimes";
import { dayTitle, formatDuration } from "./day/format";
import { colors, radius, shadow } from "./theme";
import { Button, Num, Row, Txt } from "./ui";
import { feedback } from "./feedback";
import { lang, styleSheet } from "./lang";

// Read when drawn, so the colours are the current theme's.
const STATUS = {
  balanced: () => ["appPathBalanced", colors.green, colors.greenSoft],
  tight: () => ["appPathTight", colors.goldText, colors.goldSoft],
  overloaded: () => ["appPathOverloaded", colors.coral, colors.coralSoft],
};

// The swipe and long-press hint shows until either is used once.
const GESTURE_HINT_KEY = "bakoor-gesture-hint-v1";

// The clock, ticking every 30 seconds (the website's live day does the same).
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// «يومي»: before approval, the proposed path and «اعتماد المسار»; after,
// the live day with its checks, free-time pills and the floating «+».
export default function DayScreen({ day, focus = null, bottomInset, header = null, onPlanTomorrow = null, onSleep = null, author = "", incoming = null, onIncomingUsed = null, onIncomingNoRoom = null }) {
  const now = useNow();
  // Before approval: step 1 «الاستعداد» (Setup), then step 2 «المسار».
  const [step, setStep] = useState("setup");
  const scroll = useRef(null);
  const scrolled = useRef(false);
  const [openGap, setOpenGap] = useState(null);
  // The «…» menu and «أنقذ بقية يومي»; while a task is lifted the day does not scroll.
  const [sheet, setSheet] = useState(null);
  const [routine, setRoutine] = useState(null);
  const [dragging, setDragging] = useState(false);
  // The block whose swipe asks «لماذا تحذفها؟» (post-beta batch 1).
  const [deleting, setDeleting] = useState(null);
  const [hintSeen, setHintSeen] = useState(() => storage.getString(GESTURE_HINT_KEY) === "1");
  const gestureUsed = () => { if (!hintSeen) { storage.set(GESTURE_HINT_KEY, "1"); setHintSeen(true); } };
  const { schedule, completedIds, head, proposal, editing, past } = day;
  const approved = Boolean(head);
  const startMinutes = timeToMinutes(day.dayStart);
  const endMinutes = dayEndMinutes(startMinutes, day.dayEnd);
  const nowMinute = minuteOnPlanDate(day.date, now);
  const { gaps: allGaps, capacity } = useMemo(() => timelineGaps(schedule, startMinutes, endMinutes), [schedule, startMinutes, endMinutes]);
  const gaps = useMemo(() => shrinkSpentGaps(allGaps, nowMinute), [allGaps, Math.floor(nowMinute / 5)]);
  // A past day has no «الآن» or «التالي».
  const active = approved && !past ? activeBlock(schedule, day.closedIds, nowMinute) : { block: null, current: false };
  const nextGap = gaps.map((gap) => offerGap(gap, nowMinute)).find(Boolean) || null;
  const done = schedule.filter((block) => completedIds.has(block.id)).length;
  const locked = day.conflicts.length > 0;
  const edit = useMemo(() => (editing ? {
    // On today a task is not moved before now (the website's planFrom).
    boundsFor: (block) => moveBounds(block, { dayStart: startMinutes, dayEnd: endMinutes, planFrom: day.date === day.today ? nowMinute : null }),
    onMove: day.moveInDraft,
    onReject: (key) => { feedback("reject"); day.showMessage(t(lang(), key)); },
    onDragging: setDragging,
  } : null), [editing, startMinutes, endMinutes, day.date, day.today, Math.floor(nowMinute / 5), day.moveInDraft]);

  // Letter W: a task from the app icon's shortcuts or shared from another
  // app. Before approval it fills «إعداد يومك»'s form (Setup); after, the
  // next free time's sheet, as the floating «+» opens it; with no free time
  // left, App.js tries tomorrow once, then says so.
  const [gapInitial, setGapInitial] = useState(null);
  const canFill = Boolean(nextGap) && !locked && !editing && !past;
  useEffect(() => {
    if (!incoming || !day.ready || !day.timings) return;
    const place = incomingPlacement({ approved, hasGap: canFill, triedTomorrow: Boolean(incoming.tomorrow) });
    if (place === "compose") { setStep("setup"); return; }
    if (place === "gap") {
      setGapInitial(incoming);
      setOpenGap(nextGap);
      onIncomingUsed?.();
      return;
    }
    onIncomingNoRoom?.();
  }, [incoming, day.ready, Boolean(day.timings), approved, canFill]);
  const closeGap = () => { setOpenGap(null); setGapInitial(null); };

  if (!day.ready) {
    return (
      <View style={styles.center}>
        {day.loadError ? (
          <>
            <Txt align="center" color={colors.muted}>{t(lang(), day.loadError === "offline" ? "syncFirstOffline" : "appDayLoadFailed")}</Txt>
            <Button kind="secondary" label={t(lang(), "reload")} onPress={day.reload} icon={<RotateCcw size={18} color={colors.indigo} />} />
          </>
        ) : <ActivityIndicator color={colors.indigo} />}
      </View>
    );
  }
  if (!day.timings) {
    return (
      <View style={styles.center}>
        {day.prayerFailed ? (
          <>
            <Txt align="center" color={colors.muted}>{t(lang(), "appTimesLoadFailed")}</Txt>
            <Button kind="secondary" label={t(lang(), "reload")} onPress={day.reload} icon={<RotateCcw size={18} color={colors.indigo} />} />
          </>
        ) : (
          <>
            <ActivityIndicator color={colors.indigo} />
            <Txt align="center" color={colors.muted}>{t(lang(), "appTimesLoading")}</Txt>
          </>
        )}
      </View>
    );
  }

  // A past day never planned in Bakoor: no planning in the past, only its
  // prayers to mark (post-beta batch 1).
  if (!approved && past) {
    return (
      <View style={styles.flex}>
        <ScrollView key="past" contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]}>
          {header}
          <View style={styles.header}>
            <Txt size="meta" weight={600} color={colors.goldText}>{dayTitle(day.date)}</Txt>
            <Txt size="title" weight={700}>{t(lang(), "pastDayTitle")}</Txt>
            <Txt color={colors.muted}>{t(lang(), "pastDayEmpty")}</Txt>
          </View>
          <Button label={t(lang(), "pastDayLogPrayers")} onPress={day.logPastPrayers} busy={day.saving} icon={<CheckCircle2 size={18} color={colors.dawnInk} />} />
        </ScrollView>
        {day.message && <Toast message={day.message} onClose={day.clearMessage} bottom={bottomInset + 16} />}
      </View>
    );
  }

  if (!approved && step === "setup") {
    return (
      <View style={styles.flex}>
        <ScrollView key="setup" keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]}>
          {header}
          <Stepper step={1} />
          <Txt weight={700} style={styles.pageTitle}>{t(lang(), "prepareDayTitle")}</Txt>
          <Setup day={day} onSleep={onSleep} onBuild={() => { scrolled.current = false; setStep("path"); }} incoming={incoming} onIncomingUsed={onIncomingUsed} />
        </ScrollView>
        {day.message && <Toast message={day.message} onClose={day.clearMessage} bottom={bottomInset + 16} />}
      </View>
    );
  }

  const tasksPlaced = schedule.filter((block) => block.kind === "task");
  const unscheduled = proposal?.unscheduled?.length || 0;
  const [statusKey, statusColor, statusSoft] = STATUS[dayRisk(schedule, capacity)]();
  const statusText = t(lang(), statusKey);
  const allDone = approved && !schedule.some((block) => ["task", "fixed"].includes(block.kind) && !day.closedIds.has(block.id)) && !(past && !schedule.some(closable));
  const showGestureHint = approved && !editing && !locked && !hintSeen && schedule.some((block) => closable(block) && !day.closedIds.has(block.id));

  return (
    <View style={styles.flex}>
      <ScrollView key="path" ref={scroll} scrollEnabled={!dragging} contentContainerStyle={[styles.content, { paddingBottom: bottomInset + (approved && !editing ? 96 : 176) }]}>
        {header}
        {!approved && <Stepper step={2} />}
        {!approved ? (
          <Row style={styles.pathHead}>
            <Pressable onPress={() => setStep("setup")} accessibilityRole="button" accessibilityLabel={t(lang(), "editProposal")} style={styles.iconButton}>
              <ArrowBack size={20} color={colors.ink} />
            </Pressable>
            <View style={styles.flex}>
              <Txt size="meta" color={colors.muted}>{dayTitle(day.date)}</Txt>
              <Txt weight={700} style={styles.pathTitle}>{t(lang(), "appSuggestedPath")}</Txt>
            </View>
          </Row>
        ) : null}
        {locked && <ConflictCard day={day} />}
        <View style={styles.header}>
          {approved && (
            <Row style={{ gap: 8, alignItems: "flex-start" }}>
              <View style={styles.flex}>
                <Txt size="meta" weight={600} color={colors.goldText}>{dayTitle(day.date)}</Txt>
                <Txt size="title" weight={700}>{editing ? t(lang(), "editDayPath") : past ? t(lang(), "pastDayTitle") : day.date === day.today ? t(lang(), "appTodayAhead") : t(lang(), "appTomorrowPlan")}</Txt>
              </View>
              {!editing && !locked && !past && <DayMenuButton onPress={() => setSheet("menu")} />}
            </Row>
          )}
          {editing && (
            <Row style={styles.editHint}>
              <GripVertical size={17} color={colors.indigo} />
              <Txt size="meta" color={colors.ink} style={styles.flex}>{t(lang(), "editHint")}</Txt>
            </Row>
          )}
          {!approved && (
            <Txt size="meta" color={colors.muted}>
              {tasksPlaced.length ? t(lang(), "appPlacedSummary", { count: tasksPlaced.length, duration: formatDuration(tasksPlaced.reduce((sum, block) => sum + block.duration, 0)) }) : t(lang(), "appNothingPlaced")}
            </Txt>
          )}
          {approved && past && <Txt size="meta" color={colors.muted}>{t(lang(), "pastDayHint")}</Txt>}
          {showGestureHint && <Txt size="meta" color={colors.muted}>{t(lang(), "taskGestureHint")}</Txt>}
          {allDone && (
            <Row style={{ gap: 6 }}>
              <CheckCircle2 size={18} color={colors.green} />
              <Txt size="meta" weight={600} color={colors.green}>{t(lang(), "allDone")}</Txt>
            </Row>
          )}
        </View>

        {!approved && <PlanOptions day={day} />}
        {approved && !editing && <RescueSummary summary={day.snapshot?.rescue_summary} />}
        {approved && !editing && !locked && day.date === day.today && <RoutineStart offer={routineOffer(schedule, day.closedIds, nowMinute)} onStart={setRoutine} />}

        <View style={styles.ribbon}>
          {approved && (
            <Row style={styles.ribbonHead}>
              <Row style={{ gap: 8 }}>
                <Ring value={schedule.length ? (done / schedule.length) * 100 : 0} />
                <Txt weight={600}>{t(lang(), "appBlocksDone", { done, total: schedule.length })}</Txt>
              </Row>
              <View style={[styles.status, { backgroundColor: statusSoft }]}>
                <Txt size="meta" weight={600} color={statusColor}>{statusText}</Txt>
              </View>
            </Row>
          )}
          <Row style={{ gap: 12, flexWrap: "wrap" }}>
            <Txt size="meta" color={colors.muted}><Txt size="meta" weight={700}>{`${t(lang(), "capacityBusy")} `}</Txt>{`${capacity.busyPercent}%`}</Txt>
            <Txt size="meta" color={colors.muted}><Txt size="meta" weight={700}>{`${t(lang(), "capacityFree")} `}</Txt>{`${capacity.freePercent}%`}</Txt>
            {capacity.gapMinutes > 0 && <Txt size="meta" color={colors.goldText}>{t(lang(), "appFreeToUse", { duration: freeDurationText(capacity.gapMinutes, lang()) })}</Txt>}
          </Row>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${approved && schedule.length ? Math.round((done / schedule.length) * 100) : capacity.busyPercent}%` }]} />
          </View>
        </View>

        {approved && focus && <FocusRecovery focus={focus} />}

        {unscheduled > 0 && (
          <Txt size="meta" color={colors.coral}>{t(lang(), "appUnscheduled", { count: unscheduled })}</Txt>
        )}

        <Timeline
          schedule={schedule}
          gaps={gaps}
          dayStart={startMinutes}
          dayEnd={endMinutes}
          completedIds={completedIds}
          skippedIds={day.skippedIds}
          nowMinute={nowMinute}
          active={active}
          interactive={approved && !locked}
          edit={edit}
          onToggle={(block) => day.toggle(block, nowMinute)}
          onRecover={past ? null : day.openRecovery}
          onFocus={focus?.canStart && !past ? focus.start : null}
          onOpenGap={locked || past ? null : setOpenGap}
          onSkip={(block) => { gestureUsed(); day.skip(block); }}
          onDelete={(block) => { gestureUsed(); setDeleting(block); }}
          onLayoutActive={(top) => {
            if (scrolled.current) return;
            scrolled.current = true;
            scroll.current?.scrollTo({ y: Math.max(0, top - 160), animated: true });
          }}
        />
      </ScrollView>

      {editing ? (
        <View style={[styles.approveBar, { paddingBottom: bottomInset + 12 }]}>
          <Button label={t(lang(), "approvePath")} onPress={day.saveEdit} busy={day.saving} icon={<CheckCircle2 size={18} color={colors.dawnInk} />} />
          <Button kind="secondary" label={t(lang(), "cancelEditing")} onPress={day.cancelEdit} disabled={day.saving} />
        </View>
      ) : approved ? (
        nextGap && !locked && !past && (
          <Pressable accessibilityRole="button" accessibilityLabel={t(lang(), "appAddToDay")} onPress={() => { setGapInitial(null); setOpenGap(nextGap); }} style={[styles.fab, { bottom: bottomInset + 16 }]}>
            <Plus size={24} color={colors.dawnInk} />
          </Pressable>
        )
      ) : (
        <View style={[styles.approveBar, { paddingBottom: bottomInset + 12 }]}>
          <Button testID="approve-path" label={t(lang(), "approvePath")} onPress={day.approve} busy={day.saving} icon={<CheckCircle2 size={18} color={colors.dawnInk} />} />
          <Button kind="secondary" label={t(lang(), "editProposal")} onPress={() => setStep("setup")} />
        </View>
      )}

      {openGap && <GapSheet key={gapInitial?.at || "gap"} gap={openGap} initial={gapInitial} onClose={closeGap} onSubmit={async (entry) => { await day.fillGap(entry); closeGap(); }} />}
      <CheckInSheets day={day} />
      {deleting && <DeleteSheet block={deleting} onDelete={day.deleteFromDay} onClose={() => setDeleting(null)} />}
      {sheet === "menu" && <DayMenu day={day} onClose={() => setSheet(null)} onEdit={day.startEdit} onRescue={() => setSheet("rescue")} onReview={() => setSheet("review")} onShare={() => setSheet("share")} onPrepare={day.prep && (day.prep.carry.length || day.prep.repeat.length) ? () => setSheet("prepare") : null} />}
      {sheet === "prepare" && day.prep && <TomorrowSheet prep={day.prep} onPrepare={day.prepareTomorrow} onClose={() => setSheet(null)} />}
      {sheet === "share" && <ShareSheet schedule={day.schedule} habits={buildHabits(day.data?.habits || [])} author={author} planDay={weekdayOf(day.date)} onClose={() => setSheet(null)} />}
      {routine && <RoutinePlayer day={day} offer={routine} onClose={() => setRoutine(null)} />}
      {sheet === "rescue" && <RescueSheet day={day} onClose={() => setSheet(null)} />}
      {sheet === "review" && <ReviewSheet day={day} onClose={() => setSheet(null)} onPlanTomorrow={day.date === day.today ? onPlanTomorrow : null} />}
      {day.message && <Toast message={day.message} onClose={day.clearMessage} bottom={bottomInset + (approved && !editing ? 88 : 136)} />}
    </View>
  );
}

// «1 الاستعداد — 2 المسار»: where the person is in preparing the day.
function Stepper({ step }) {
  return (
    <Row style={styles.stepper} accessibilityLabel={`${t(lang(), "step")} ${step} ${t(lang(), "of")} 2`}>
      {["prepareStep", "planStep"].map((key, index) => {
        const done = index + 1 < step;
        const on = index + 1 === step;
        return (
          <Row key={key} style={{ gap: 8, flex: 1 }}>
            <View style={[styles.stepDot, (on || done) && styles.stepDotOn]}>
              {done ? <Check size={14} color={colors.dawnInk} /> : <Txt size="meta" weight={700} align="center" color={on ? colors.dawnInk : colors.muted}>{String(index + 1)}</Txt>}
            </View>
            <Txt size="meta" weight={on ? 700 : 600} color={on ? colors.ink : colors.muted}>{t(lang(), key)}</Txt>
          </Row>
        );
      })}
    </Row>
  );
}

// A small ring that fills as the day's blocks are done.
function Ring({ value }) {
  const circumference = 2 * Math.PI * 9;
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22">
      <Circle cx={11} cy={11} r={9} stroke={colors.goldSoft} strokeWidth={3} fill="none" />
      <Circle cx={11} cy={11} r={9} stroke={colors.gold} strokeWidth={3} fill="none" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - Math.min(100, Math.max(0, value)) / 100)} transform="rotate(-90 11 11)" />
    </Svg>
  );
}

// One line, with «تراجع» where the change can be undone (6 seconds).
export function Toast({ message, onClose, bottom }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <View style={[styles.toast, { bottom }]} accessibilityLiveRegion="polite">
      <Txt color={message.error ? colors.toastError : colors.toastText} style={styles.flex}>{message.text}</Txt>
      {message.undo && (
        <Pressable onPress={() => { onClose(); message.undo(); }} hitSlop={8} accessibilityRole="button" style={styles.undo}>
          <Txt weight={700} color={colors.dawnAction}>{t(lang(), "undo")}</Txt>
        </Pressable>
      )}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },
  header: { gap: 4 },
  pageTitle: { fontSize: 24, lineHeight: 36 },
  stepper: { gap: 0 },
  stepDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  stepDotOn: { backgroundColor: colors.dawnAction, borderColor: colors.dawnAction },
  pathHead: { gap: 12 },
  editHint: { gap: 8, padding: 12, marginTop: 8, borderRadius: radius.control, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  pathTitle: { fontSize: 22, lineHeight: 32 },
  iconButton: { width: 44, height: 44, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  ribbon: { backgroundColor: colors.surface, borderRadius: radius.card, paddingVertical: 8, paddingHorizontal: 16, gap: 6, ...shadow },
  ribbonHead: { justifyContent: "space-between" },
  status: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4 },
  bar: { height: 8, borderRadius: 4, backgroundColor: "rgba(185,129,31,0.16)", overflow: "hidden", flexDirection: "row-reverse" },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.gold },
  fab: { position: "absolute", left: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.dawnAction, alignItems: "center", justifyContent: "center", ...shadow, elevation: 6 },
  approveBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, gap: 8, backgroundColor: colors.canvas, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  toast: { position: "absolute", left: 16, right: 16, minHeight: 48, borderRadius: radius.control, backgroundColor: colors.toast, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row-reverse", alignItems: "center", gap: 12, elevation: 8 },
  undo: { minHeight: 32, justifyContent: "center" },
}));
