import { memo, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, View } from "react-native";
import {
  BedDouble, BookOpen, BriefcaseBusiness, CalendarCheck2, Car, Check, ChefHat, CircleDollarSign, ClipboardList,
  ChevronDown, ChevronUp, Dumbbell, Focus, GraduationCap, GripVertical, HeartHandshake, HeartPulse, Home, Laptop, Mail, MoonStar, NotebookPen, Paintbrush,
  Phone, Pill, Plane, Plus, RotateCcw, ShoppingCart, ShowerHead, Sparkles, Trash2, Users, Utensils, WashingMachine,
} from "../icons";
import { closable } from "@/lib/taskStates";
import { minutesToTime } from "@/lib/dayPath";
import { planMove, stepMove } from "@/lib/moveTask";
import { freeDurationText } from "@/lib/dayGaps";
import { COMPACT_ROW_HEIGHT, ROW_GUTTER, capsuleHeight, createElasticScale, isCompactBlock } from "@/lib/timelineScale";
import { taskTone } from "@/lib/taskIcons";
import { formatDuration } from "./format";
import { offerGap, visibleHourMarkers } from "@/lib/liveDay";
import { t } from "@/lib/i18n";
import { colors, radius, shadow, toneColors } from "../theme";
import { Num, Txt } from "../ui";
import { feedback } from "../feedback";
import { lang, styleSheet } from "../lang";

// The website's icons for task kinds (TaskIcon.jsx).
const icons = {
  prayer: MoonStar, quran: BookOpen, fitness: Dumbbell, meal: Utensils, shower: ShowerHead, book: BookOpen,
  study: GraduationCap, home: Home, cleaning: Sparkles, laundry: WashingMachine, cooking: ChefHat,
  work: BriefcaseBusiness, coding: Laptop, meeting: Users, email: Mail, call: Phone, shopping: ShoppingCart,
  commute: Car, travel: Plane, health: HeartPulse, medicine: Pill, sleep: BedDouble, family: HeartHandshake,
  finance: CircleDollarSign, writing: NotebookPen, creative: Paintbrush, appointment: CalendarCheck2, task: ClipboardList,
};

// Task tones (src/time-identity.css, in theme.js for day and night);
// prayers use the brand's prayer gold.
const tonePair = (tone) => (tone === "prayer" ? [colors.prayer, colors.prayerSoft] : toneColors(tone) || toneColors("rest"));

// A block's icon and tone colours, shared with «الآن» and the setup list.
export function taskLook(icon, kind) {
  const [color, soft] = tonePair(taskTone(icon, kind));
  return { Icon: icons[icon] || ClipboardList, color, soft };
}

const AXIS = 48;
const compactRow = (block) => (isCompactBlock(block) ? COMPACT_ROW_HEIGHT : null);
const capsuleRow = (block) => capsuleHeight(block.end - block.start);

// The live day (or the proposal): prayers as slim rows, tasks as capsules,
// free time as pills, each in its own slot with an 8 gutter (DESIGN.md,
// Layout). `interactive` is false on the proposal: nothing to tick yet.
// `edit` ({ boundsFor, onMove, onReject, onDragging }): the path is being
// edited; a long press lifts a task and the website's move rules
// (lib/moveTask.js) place it and make room; prayers never move.
export default function Timeline({ schedule, gaps, dayStart, dayEnd, completedIds, skippedIds = new Set(), nowMinute, active, interactive, onToggle, onRecover, onFocus, onOpenGap, onLayoutActive, onSkip = null, onDelete = null, edit = null }) {
  const [measured, setMeasured] = useState({});
  // While editing, the free-time pills step aside (the website hides them).
  const shownGaps = edit ? [] : gaps;
  const layout = useMemo(() => createElasticScale(schedule, dayStart, dayEnd, 1.22, { gaps, compact: compactRow, measured, capsule: capsuleRow }), [schedule, dayStart, dayEnd, gaps, measured]);
  const markers = visibleHourMarkers(dayStart, dayEnd, gaps);
  const grow = (id, needed) => setMeasured((current) => ((current[id] || 0) >= needed ? current : { ...current, [id]: needed }));
  const showNow = nowMinute >= dayStart && nowMinute <= dayEnd;

  // The task being moved: where the finger is, and where everything would go.
  const [drag, setDrag] = useState(null);
  const preview = useMemo(() => {
    if (!drag || !edit) return null;
    const block = schedule.find((item) => item.id === drag.id);
    return block ? planMove(schedule, block.id, drag.wished, edit.boundsFor(block)) : null;
  }, [drag, schedule, edit]);
  const previewStarts = useMemo(() => new Map((preview?.schedule || []).map((item) => [item.id, item.start])), [preview]);
  const topFor = (block) => layout.yForMinute(previewStarts.get(block.id) ?? block.start) + ROW_GUTTER / 2;
  const roomFor = (block) => Math.max(isCompactBlock(block) ? 16 : 40, layout.yForMinute(block.end) - layout.yForMinute(block.start) - ROW_GUTTER);
  const wishedAt = (block, dy) => layout.minuteAtY(layout.yForMinute(block.start) + dy);
  const dragHandlers = edit ? {
    lift: (block) => { feedback("lift"); setDrag({ id: block.id, dy: 0, wished: block.start }); edit.onDragging(true); },
    move: (block, dy) => setDrag((current) => (current ? { ...current, dy, wished: Math.round(wishedAt(block, dy) / 5) * 5 } : current)),
    drop: (block, dy) => {
      setDrag(null);
      edit.onDragging(false);
      const plan = planMove(schedule, block.id, Math.round(wishedAt(block, dy) / 5) * 5, edit.boundsFor(block));
      if (!plan.fits) { edit.onReject("moveNoRoom"); return; }
      if (!plan.unchanged) edit.onMove(plan, block);
    },
    cancel: () => { setDrag(null); edit.onDragging(false); },
    // Screen readers: «أبكر» / «أخّر» by 15 minutes (the website's arrow keys).
    step: (block, step) => {
      const plan = stepMove(schedule, block.id, step, edit.boundsFor(block));
      if (plan) edit.onMove(plan, block);
      else edit.onReject("noSpace");
    },
  } : null;

  return (
    <View style={{ height: layout.height }}>
      {markers.map((minute) => (
        <View key={minute} style={[styles.hour, { top: layout.yForMinute(minute) }]} pointerEvents="none">
          <Num size="meta" color={colors.muted} style={styles.hourText}>{minutesToTime(minute % 1440)}</Num>
          <View style={styles.hourLine} />
        </View>
      ))}
      {preview && (
        <View pointerEvents="none" style={[styles.landing, { top: layout.yForMinute(preview.start) + ROW_GUTTER / 2, height: roomFor(schedule.find((item) => item.id === drag.id)) }, !preview.fits && styles.landingNoRoom]}>
          <Num size="meta" weight={700} color={preview.fits ? colors.goldText : colors.coral}>{minutesToTime(preview.start % 1440)}</Num>
        </View>
      )}
      {schedule.map((block) => {
        const dragged = drag?.id === block.id;
        const top = dragged ? layout.yForMinute(block.start) + ROW_GUTTER / 2 + drag.dy : topFor(block);
        const room = roomFor(block);
        const pushed = Boolean(preview) && !dragged && previewStarts.get(block.id) !== block.start;
        const props = { block, top, room, done: completedIds.has(block.id), state: !edit && active.block?.id === block.id ? (active.current ? t(lang(), "currentTask") : t(lang(), "nextTask")) : null, interactive: interactive && !edit, onToggle, onRecover, onFocus };
        // Skip and delete (post-beta batch 1): on the live day, never while editing.
        const closing = interactive && !edit && closable(block) ? { onSkip, onDelete } : {};
        return isCompactBlock(block)
          ? <PrayerRow key={block.id} {...props} onLayoutActive={props.state ? onLayoutActive : null} />
          : <Capsule key={block.id} {...props} {...closing} skipped={skippedIds.has(block.id)} onGrow={grow} onLayoutActive={props.state ? onLayoutActive : null} drag={dragHandlers && !block.locked ? dragHandlers : null} lifted={dragged} pushed={pushed} />;
      })}
      {shownGaps.map((gap) => (
        <GapPill key={`gap-${gap.start}`} gap={gap} usable={onOpenGap ? offerGap(gap, nowMinute) : null} top={layout.yForMinute(gap.start) + ROW_GUTTER / 2} height={layout.yForMinute(gap.end) - layout.yForMinute(gap.start)} onOpen={onOpenGap} />
      ))}
      {showNow && (
        <View style={[styles.now, { top: layout.yForMinute(nowMinute) }]} pointerEvents="none">
          <View style={styles.nowDot} />
          <View style={styles.nowLine} />
        </View>
      )}
    </View>
  );
}

function CheckButton({ done, onPress, label, size = 24 }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={label} style={styles.checkHit}>
      <View style={[styles.check, { width: size, height: size }, done && styles.checkDone]}>
        {done && <Check size={size * 0.6} color={colors.surface} strokeWidth={3} />}
      </View>
    </Pressable>
  );
}

// A prayer (or its adhkar) as one slim line: time, name, check.
const PrayerRow = memo(function PrayerRow({ block, top, room, done, state, interactive, onToggle, onLayoutActive }) {
  const prayer = block.kind === "prayer";
  return (
    <View onLayout={onLayoutActive ? () => onLayoutActive(top) : undefined} style={[styles.row, { top, height: room }, prayer ? styles.prayerRow : styles.adhkarRow, done && styles.doneRow]}>
      <Txt weight={700} color={done ? colors.muted : colors.ink} style={[styles.rowTitle, done && styles.struck]} numberOfLines={1}>{block.title}</Txt>
      <Num size="meta" color={colors.muted} style={styles.rowTime}>{minutesToTime(block.start % 1440)} – {minutesToTime(block.end % 1440)}</Num>
      {state && <Txt size="meta" weight={600} color={colors.goldText}>{state}</Txt>}
      {interactive && <CheckButton done={done} onPress={() => onToggle(block)} label={`${done ? t(lang(), "appReopen") : t(lang(), "notificationDone")}: ${block.title}`} />}
    </View>
  );
});

// Moving a card (DESIGN.md, Moving a task): a swipe scrolls; a 220ms long
// press lifts the card and it follows the finger until it is let go.
// A plain tap (no lift, no swipe) calls `onTap`: the step buttons, so a
// move never needs the gesture.
function useLongPressDrag(block, drag, onTap) {
  const latest = useRef({ block, drag, onTap });
  latest.current = { block, drag, onTap };
  const state = useRef({ lifted: false, timer: null });
  const enabled = Boolean(drag);
  return useMemo(() => {
    if (!enabled) return {};
    const reset = () => { clearTimeout(state.current.timer); state.current.lifted = false; };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => state.current.lifted,
      onPanResponderGrant: () => {
        reset();
        state.current.timer = setTimeout(() => { state.current.lifted = true; latest.current.drag?.lift(latest.current.block); }, 220);
      },
      onPanResponderMove: (_, gesture) => {
        if (state.current.lifted) latest.current.drag?.move(latest.current.block, gesture.dy);
        else if (Math.abs(gesture.dy) > 8 || Math.abs(gesture.dx) > 8) clearTimeout(state.current.timer);
      },
      onPanResponderTerminationRequest: () => !state.current.lifted,
      onPanResponderRelease: (_, gesture) => {
        const lifted = state.current.lifted;
        reset();
        if (lifted) latest.current.drag?.drop(latest.current.block, gesture.dy);
        else if (Math.abs(gesture.dy) < 8 && Math.abs(gesture.dx) < 8) latest.current.onTap?.();
      },
      onPanResponderTerminate: () => {
        const lifted = state.current.lifted;
        reset();
        if (lifted) latest.current.drag?.cancel();
      },
    }).panHandlers;
  }, [enabled]);
}

// Swipe right to delete (post-beta batch 1): the card follows the finger
// sideways only (a vertical move still scrolls the day); past 96 it asks
// why, and springs back either way: the day removes it once confirmed.
const SWIPE_DELETE = 96;
function useSwipeDelete(block, onDelete) {
  const offset = useRef(new Animated.Value(0)).current;
  const latest = useRef({ block, onDelete });
  latest.current = { block, onDelete };
  const enabled = Boolean(onDelete);
  const handlers = useMemo(() => {
    if (!enabled) return {};
    const back = () => Animated.spring(offset, { toValue: 0, useNativeDriver: false, bounciness: 4 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dx > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2,
      onPanResponderMove: (_, gesture) => offset.setValue(Math.max(0, Math.min(gesture.dx, 160))),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, gesture) => {
        back();
        if (gesture.dx >= SWIPE_DELETE) latest.current.onDelete?.(latest.current.block);
      },
      onPanResponderTerminate: back,
    }).panHandlers;
  }, [enabled]);
  return { offset, handlers };
}

// A task, habit or booked time as a capsule: icon, title (two lines at
// most), time range and length, check. Its room grows to fit its content.
const Capsule = memo(function Capsule({ block, top, room, done, skipped = false, state, interactive, onToggle, onRecover, onFocus, onGrow, onLayoutActive, onSkip = null, onDelete = null, drag = null, lifted = false, pushed = false }) {
  const [color, soft] = tonePair(taskTone(block.icon, block.kind));
  const Icon = icons[block.icon] || ClipboardList;
  const [steps, setSteps] = useState(false);
  const handlers = useLongPressDrag(block, drag, () => setSteps((value) => !value));
  // A long press skips (or brings back) a block that is not done; a swipe
  // right deletes it. Both have screen-reader actions too.
  const canSkip = Boolean(onSkip) && !drag && !done;
  const canDelete = Boolean(onDelete) && !drag && !done;
  const swipe = useSwipeDelete(block, canDelete ? onDelete : null);
  const quiet = done || skipped;
  // Focus and «تعذر تنفيذها» sit under the time, so the title keeps its width.
  const canFocus = interactive && onFocus && ["task", "fixed"].includes(block.kind) && !quiet;
  const canRecover = interactive && onRecover && block.kind === "task" && !block.sourceHabitId && !quiet;
  const closeActions = [
    ...(canSkip ? [{ name: "skip", label: t(lang(), skipped ? "taskUnskip" : "taskSkip") }] : []),
    ...(canDelete ? [{ name: "delete", label: t(lang(), "taskDelete") }] : []),
  ];
  const actions = drag ? [{ name: "decrement", label: t(lang(), "moveEarlier") }, { name: "increment", label: t(lang(), "moveLater") }] : closeActions;
  const onAction = (event) => {
    const name = event.nativeEvent.actionName;
    if (drag) drag.step(block, name === "increment" ? 15 : -15);
    else if (name === "skip") onSkip(block);
    else if (name === "delete") onDelete(block);
  };
  const revealed = swipe.offset.interpolate({ inputRange: [0, SWIPE_DELETE], outputRange: [0, 1], extrapolate: "clamp" });
  return (
    <>
      {canDelete && (
        <Animated.View pointerEvents="none" importantForAccessibility="no" accessibilityElementsHidden style={[styles.swipeBehind, { top, height: room, opacity: revealed }]}>
          <Trash2 size={20} color={colors.muted} />
        </Animated.View>
      )}
    <Animated.View
      onLayout={(event) => {
        const height = Math.ceil(event.nativeEvent.layout.height);
        if (height > room + 1) onGrow(block.id, height);
        onLayoutActive?.(top);
      }}
      {...handlers}
      {...swipe.handlers}
      accessibilityActions={actions.length ? actions : undefined}
      onAccessibilityAction={actions.length ? onAction : undefined}
      style={[styles.card, { top, minHeight: room, backgroundColor: quiet ? colors.surface : soft, transform: [{ translateX: swipe.offset }] }, state && !skipped && { borderColor: color, borderWidth: 1.5 }, done && styles.doneCard, skipped && styles.skippedCard, drag && styles.noSelect, pushed && styles.pushed, lifted && styles.lifted]}
    >
      <Pressable
        disabled={!canSkip}
        onLongPress={canSkip ? () => onSkip(block) : undefined}
        delayLongPress={450}
        accessible={false}
        style={[styles.flex, styles.cardBody]}
      >
      <View style={[styles.icon, { backgroundColor: colors.surface }]}>
        <Icon size={20} color={quiet ? colors.muted : color} />
      </View>
      <View style={styles.flex}>
        {skipped ? <Txt size="meta" weight={600} color={colors.muted}>{t(lang(), "taskSkipped")}</Txt> : state && <Txt size="meta" weight={600} color={color}>{state}</Txt>}
        <Txt weight={600} numberOfLines={2} color={quiet ? colors.muted : colors.ink} style={done && styles.struck}>{block.title}</Txt>
        <Txt size="meta" color={colors.muted}>
          <Num size="meta" color={colors.muted}>{minutesToTime(block.start % 1440)} – {minutesToTime(block.end % 1440)}</Num>{` · ${formatDuration(block.duration)}`}
        </Txt>
        {drag && steps && (
          <View style={styles.actions}>
            {[[-15, "moveEarlier", ChevronUp], [15, "moveLater", ChevronDown]].map(([step, key, StepIcon]) => (
              <Pressable key={key} onPress={() => drag.step(block, step)} accessibilityRole="button" accessibilityLabel={`${t(lang(), key)}: ${block.title}`} style={styles.stepAction}>
                <StepIcon size={18} color={colors.indigo} />
                <Txt size="meta" weight={600} color={colors.indigo}>{t(lang(), key)}</Txt>
              </Pressable>
            ))}
          </View>
        )}
        {(canFocus || canRecover) && (
          <View style={styles.actions}>
            {canFocus && (
              <Pressable onPress={() => onFocus(block)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${t(lang(), "focusNow")}: ${block.title}`} style={styles.action}>
                <Focus size={17} color={colors.green} />
              </Pressable>
            )}
            {canRecover && (
              <Pressable onPress={() => onRecover(block)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${t(lang(), "couldNotDo")}: ${block.title}`} style={styles.action}>
                <RotateCcw size={16} color={colors.muted} />
              </Pressable>
            )}
          </View>
        )}
      </View>
      </Pressable>
      {interactive && <CheckButton done={done} onPress={() => onToggle(block)} label={`${done ? t(lang(), "appReopen") : t(lang(), "notificationDone")}: ${block.title}`} />}
      {drag && <View style={styles.checkHit} accessibilityElementsHidden importantForAccessibility="no"><GripVertical size={20} color={colors.muted} /></View>}
    </Animated.View>
    </>
  );
});

// One free stretch at its compressed height; a past one stays as a quiet marker.
const GapPill = memo(function GapPill({ gap, usable, top, height, onOpen }) {
  const style = { top, height: Math.max(16, height - ROW_GUTTER) };
  if (!usable) {
    return (
      <View style={[styles.gap, styles.gapPast, style]} pointerEvents="none">
        <Txt size="meta" color={colors.muted} align="center">{freeDurationText(gap.minutes, lang())}</Txt>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(lang(), "appFreeLabel", { duration: freeDurationText(usable.minutes, lang()), from: minutesToTime(usable.start), to: minutesToTime(usable.end) })}
      onPress={() => onOpen(usable)}
      style={({ pressed }) => [styles.gap, style, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.gapLine}>
        <Plus size={16} color={colors.gold} />
        <Txt weight={600} color={colors.ink}>{t(lang(), "appFreeShort", { duration: freeDurationText(usable.minutes, lang()) })}</Txt>
      </View>
      {height >= 52 && <Num size="meta" color={colors.muted} align="center">{minutesToTime(gap.start % 1440)}–{minutesToTime(gap.end % 1440)}</Num>}
    </Pressable>
  );
});

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  hour: { position: "absolute", right: 0, left: 0, flexDirection: "row-reverse", alignItems: "center", marginTop: -8 },
  hourText: { width: AXIS - 8, textAlign: "center", fontSize: 10, lineHeight: 16 },
  hourLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
  row: { position: "absolute", right: AXIS, left: 0, borderRadius: 6, borderRightWidth: 3, paddingRight: 12, paddingLeft: 0, flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  prayerRow: { backgroundColor: colors.surface, borderRightColor: colors.sun, borderRightWidth: 2.4 },
  adhkarRow: { backgroundColor: colors.surface, borderRightColor: colors.adhkarEdge, borderRightWidth: 2.4 },
  rowTitle: { fontSize: 14, lineHeight: 20 },
  doneRow: { opacity: 0.75 },
  rowTime: { flex: 1 },
  actions: { flexDirection: "row-reverse", gap: 4, marginTop: 4, marginRight: -6 },
  action: { width: 36, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash },
  card: { position: "absolute", right: AXIS, left: 0, borderRadius: radius.card, paddingVertical: 12, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "center", gap: 12, ...shadow },
  doneCard: { opacity: 0.7 },
  skippedCard: { opacity: 0.55, borderWidth: 1, borderStyle: "dashed", borderColor: colors.hairline, shadowOpacity: 0, elevation: 0 },
  cardBody: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  swipeBehind: { position: "absolute", left: 0, width: 64, alignItems: "center", justifyContent: "center" },
  lifted: { zIndex: 10, transform: [{ scale: 1.02 }], borderWidth: 1.5, borderColor: colors.gold, shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  pushed: { borderWidth: 1, borderColor: colors.gold },
  noSelect: { userSelect: "none" },
  stepAction: { minHeight: 48, flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingHorizontal: 10, borderRadius: radius.control, backgroundColor: colors.wash },
  landing: { position: "absolute", right: AXIS, left: 0, borderRadius: radius.card, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.gold, backgroundColor: colors.gapFill, alignItems: "flex-start", justifyContent: "center", paddingHorizontal: 16 },
  landingNoRoom: { borderColor: colors.coral, backgroundColor: colors.coralSoft },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  checkHit: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  check: { borderRadius: 999, borderWidth: 2, borderColor: colors.indigo, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  checkDone: { backgroundColor: colors.indigo },
  struck: { textDecorationLine: "line-through" },
  gap: { position: "absolute", right: AXIS, left: 0, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.gold, backgroundColor: colors.gapFill, alignItems: "center", justifyContent: "center" },
  gapPast: { borderStyle: "dotted", borderColor: colors.hairline, backgroundColor: "transparent" },
  gapLine: { flexDirection: "row-reverse", alignItems: "center", gap: 4 },
  now: { position: "absolute", right: AXIS - 6, left: 0, flexDirection: "row-reverse", alignItems: "center", marginTop: -5 },
  nowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.coral },
  nowLine: { flex: 1, height: 2, backgroundColor: colors.coral },
}));
