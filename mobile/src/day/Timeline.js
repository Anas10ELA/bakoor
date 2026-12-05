import { memo, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  BedDouble, BookOpen, BriefcaseBusiness, CalendarCheck2, Car, Check, ChefHat, CircleDollarSign, ClipboardList,
  Dumbbell, Focus, GraduationCap, HeartHandshake, HeartPulse, Home, Laptop, Mail, MoonStar, NotebookPen, Paintbrush,
  Phone, Pill, Plane, Plus, RotateCcw, ShoppingCart, ShowerHead, Sparkles, Users, Utensils, WashingMachine,
} from "../icons";
import { minutesToTime } from "@/lib/dayPath";
import { freeDurationText } from "@/lib/dayGaps";
import { COMPACT_ROW_HEIGHT, ROW_GUTTER, capsuleHeight, createElasticScale, isCompactBlock } from "@/lib/timelineScale";
import { taskTone } from "@/lib/taskIcons";
import { formatDuration } from "./format";
import { offerGap, visibleHourMarkers } from "@/lib/liveDay";
import { t } from "@/lib/i18n";
import { colors, radius, shadow } from "../theme";
import { Num, Txt } from "../ui";

// The website's icons for task kinds (TaskIcon.jsx).
const icons = {
  prayer: MoonStar, quran: BookOpen, fitness: Dumbbell, meal: Utensils, shower: ShowerHead, book: BookOpen,
  study: GraduationCap, home: Home, cleaning: Sparkles, laundry: WashingMachine, cooking: ChefHat,
  work: BriefcaseBusiness, coding: Laptop, meeting: Users, email: Mail, call: Phone, shopping: ShoppingCart,
  commute: Car, travel: Plane, health: HeartPulse, medicine: Pill, sleep: BedDouble, family: HeartHandshake,
  finance: CircleDollarSign, writing: NotebookPen, creative: Paintbrush, appointment: CalendarCheck2, task: ClipboardList,
};

// Task tones (src/time-identity.css); prayers use the brand's prayer gold.
const tones = {
  prayer: [colors.prayer, colors.prayerSoft],
  devotion: ["#94651e", "#f5ecd9"],
  learning: ["#316f94", "#e5eff6"],
  work: ["#426878", "#e6eef1"],
  movement: ["#a1516b", "#f5e8ed"],
  daily: ["#31796f", "#e4f0ed"],
  rest: ["#68716d", "#e9edeb"],
};

// A block's icon and tone colours, shared with «الآن» and the setup list.
export function taskLook(icon, kind) {
  const [color, soft] = tones[taskTone(icon, kind)] || tones.rest;
  return { Icon: icons[icon] || ClipboardList, color, soft };
}

const AXIS = 48;
const compactRow = (block) => (isCompactBlock(block) ? COMPACT_ROW_HEIGHT : null);
const capsuleRow = (block) => capsuleHeight(block.end - block.start);

// The live day (or the proposal): prayers as slim rows, tasks as capsules,
// free time as pills, each in its own slot with an 8 gutter (DESIGN.md,
// Layout). `interactive` is false on the proposal: nothing to tick yet.
export default function Timeline({ schedule, gaps, dayStart, dayEnd, completedIds, nowMinute, active, interactive, onToggle, onRecover, onFocus, onOpenGap, onLayoutActive }) {
  const [measured, setMeasured] = useState({});
  const layout = useMemo(() => createElasticScale(schedule, dayStart, dayEnd, 1.22, { gaps, compact: compactRow, measured, capsule: capsuleRow }), [schedule, dayStart, dayEnd, gaps, measured]);
  const markers = visibleHourMarkers(dayStart, dayEnd, gaps);
  const grow = (id, needed) => setMeasured((current) => ((current[id] || 0) >= needed ? current : { ...current, [id]: needed }));
  const showNow = nowMinute >= dayStart && nowMinute <= dayEnd;

  return (
    <View style={{ height: layout.height }}>
      {markers.map((minute) => (
        <View key={minute} style={[styles.hour, { top: layout.yForMinute(minute) }]} pointerEvents="none">
          <Num size="meta" color={colors.muted} style={styles.hourText}>{minutesToTime(minute % 1440)}</Num>
          <View style={styles.hourLine} />
        </View>
      ))}
      {schedule.map((block) => {
        const top = layout.yForMinute(block.start) + ROW_GUTTER / 2;
        const room = Math.max(isCompactBlock(block) ? 16 : 40, layout.yForMinute(block.end) - layout.yForMinute(block.start) - ROW_GUTTER);
        const props = { block, top, room, done: completedIds.has(block.id), state: active.block?.id === block.id ? (active.current ? "الآن" : "التالي") : null, interactive, onToggle, onRecover, onFocus };
        return isCompactBlock(block)
          ? <PrayerRow key={block.id} {...props} onLayoutActive={props.state ? onLayoutActive : null} />
          : <Capsule key={block.id} {...props} onGrow={grow} onLayoutActive={props.state ? onLayoutActive : null} />;
      })}
      {gaps.map((gap) => (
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
      {interactive && <CheckButton done={done} onPress={() => onToggle(block)} label={`${done ? "إعادة فتح" : "تم"}: ${block.title}`} />}
    </View>
  );
});

// A task, habit or booked time as a capsule: icon, title (two lines at
// most), time range and length, check. Its room grows to fit its content.
const Capsule = memo(function Capsule({ block, top, room, done, state, interactive, onToggle, onRecover, onFocus, onGrow, onLayoutActive }) {
  const [color, soft] = tones[taskTone(block.icon, block.kind)] || tones.rest;
  const Icon = icons[block.icon] || ClipboardList;
  // Focus and «تعذر تنفيذها» sit under the time, so the title keeps its width.
  const canFocus = interactive && onFocus && ["task", "fixed"].includes(block.kind) && !done;
  const canRecover = interactive && onRecover && block.kind === "task" && !block.sourceHabitId && !done;
  return (
    <View
      onLayout={(event) => {
        const height = Math.ceil(event.nativeEvent.layout.height);
        if (height > room + 1) onGrow(block.id, height);
        onLayoutActive?.(top);
      }}
      style={[styles.card, { top, minHeight: room, backgroundColor: done ? colors.surface : soft }, state && { borderColor: color, borderWidth: 1.5 }, done && styles.doneCard]}
    >
      <View style={[styles.icon, { backgroundColor: colors.surface }]}>
        <Icon size={20} color={done ? colors.muted : color} />
      </View>
      <View style={styles.flex}>
        {state && <Txt size="meta" weight={600} color={color}>{state}</Txt>}
        <Txt weight={600} numberOfLines={2} color={done ? colors.muted : colors.ink} style={done && styles.struck}>{block.title}</Txt>
        <Txt size="meta" color={colors.muted}>
          <Num size="meta" color={colors.muted}>{minutesToTime(block.start % 1440)} – {minutesToTime(block.end % 1440)}</Num>{` · ${formatDuration(block.duration)}`}
        </Txt>
        {(canFocus || canRecover) && (
          <View style={styles.actions}>
            {canFocus && (
              <Pressable onPress={() => onFocus(block)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${t("ar", "focusNow")}: ${block.title}`} style={styles.action}>
                <Focus size={17} color={colors.green} />
              </Pressable>
            )}
            {canRecover && (
              <Pressable onPress={() => onRecover(block)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${t("ar", "couldNotDo")}: ${block.title}`} style={styles.action}>
                <RotateCcw size={16} color={colors.muted} />
              </Pressable>
            )}
          </View>
        )}
      </View>
      {interactive && <CheckButton done={done} onPress={() => onToggle(block)} label={`${done ? "إعادة فتح" : "تم"}: ${block.title}`} />}
    </View>
  );
});

// One free stretch at its compressed height; a past one stays as a quiet marker.
const GapPill = memo(function GapPill({ gap, usable, top, height, onOpen }) {
  const style = { top, height: Math.max(16, height - ROW_GUTTER) };
  if (!usable) {
    return (
      <View style={[styles.gap, styles.gapPast, style]} pointerEvents="none">
        <Txt size="meta" color={colors.muted} align="center">{freeDurationText(gap.minutes)}</Txt>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${freeDurationText(usable.minutes)} فراغ، ${minutesToTime(usable.start)} إلى ${minutesToTime(usable.end)}. اضغط لتملأه`}
      onPress={() => onOpen(usable)}
      style={({ pressed }) => [styles.gap, style, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.gapLine}>
        <Plus size={16} color={colors.gold} />
        <Txt weight={600} color={colors.ink}>{`${freeDurationText(usable.minutes)} فراغ`}</Txt>
      </View>
      {height >= 52 && <Num size="meta" color={colors.muted} align="center">{minutesToTime(gap.start % 1440)}–{minutesToTime(gap.end % 1440)}</Num>}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hour: { position: "absolute", right: 0, left: 0, flexDirection: "row-reverse", alignItems: "center", marginTop: -8 },
  hourText: { width: AXIS - 8, textAlign: "center", fontSize: 10, lineHeight: 16 },
  hourLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
  row: { position: "absolute", right: AXIS, left: 0, borderRadius: 6, borderRightWidth: 3, paddingRight: 12, paddingLeft: 0, flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  prayerRow: { backgroundColor: colors.surface, borderRightColor: colors.sun, borderRightWidth: 2.4 },
  adhkarRow: { backgroundColor: colors.surface, borderRightColor: "#d9c08f", borderRightWidth: 2.4 },
  rowTitle: { fontSize: 14, lineHeight: 20 },
  doneRow: { opacity: 0.75 },
  rowTime: { flex: 1 },
  actions: { flexDirection: "row-reverse", gap: 4, marginTop: 4, marginRight: -6 },
  action: { width: 36, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.7)" },
  card: { position: "absolute", right: AXIS, left: 0, borderRadius: radius.card, paddingVertical: 12, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "center", gap: 12, ...shadow },
  doneCard: { opacity: 0.7 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  checkHit: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  check: { borderRadius: 999, borderWidth: 2, borderColor: colors.indigo, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  checkDone: { backgroundColor: colors.indigo },
  struck: { textDecorationLine: "line-through" },
  gap: { position: "absolute", right: AXIS, left: 0, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.gold, backgroundColor: "#fffaf0", alignItems: "center", justifyContent: "center" },
  gapPast: { borderStyle: "dotted", borderColor: colors.hairline, backgroundColor: "transparent" },
  gapLine: { flexDirection: "row-reverse", alignItems: "center", gap: 4 },
  now: { position: "absolute", right: AXIS - 6, left: 0, flexDirection: "row-reverse", alignItems: "center", marginTop: -5 },
  nowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.coral },
  nowLine: { flex: 1, height: 2, backgroundColor: colors.coral },
});
