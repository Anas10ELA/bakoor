import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { CheckCircle2, Plus, RotateCcw } from "./icons";
import { minuteOnPlanDate, timeToMinutes, dayEndMinutes } from "@/lib/dayPath";
import { freeDurationText } from "@/lib/dayGaps";
import { activeBlock, dayRisk, offerGap, shrinkSpentGaps, timelineGaps } from "@/lib/liveDay";
import Timeline from "./day/Timeline";
import GapSheet from "./day/GapSheet";
import { dayTitle, formatDuration } from "./day/format";
import { colors, radius, shadow } from "./theme";
import { Button, Num, Row, Txt } from "./ui";

const STATUS = {
  balanced: ["المسار مريح", colors.green, "#e4f0ea"],
  tight: ["حافظ على إيقاعك", colors.goldText, colors.goldSoft],
  overloaded: ["لا تطارد جدولًا غير واقعي", colors.coral, colors.coralSoft],
};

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
export default function DayScreen({ day, bottomInset }) {
  const now = useNow();
  const scroll = useRef(null);
  const scrolled = useRef(false);
  const [openGap, setOpenGap] = useState(null);
  const { schedule, completedIds, head, proposal } = day;
  const approved = Boolean(head);
  const startMinutes = timeToMinutes(day.dayStart);
  const endMinutes = dayEndMinutes(startMinutes, day.dayEnd);
  const nowMinute = minuteOnPlanDate(day.date, now);
  const { gaps: allGaps, capacity } = useMemo(() => timelineGaps(schedule, startMinutes, endMinutes), [schedule, startMinutes, endMinutes]);
  const gaps = useMemo(() => shrinkSpentGaps(allGaps, nowMinute), [allGaps, Math.floor(nowMinute / 5)]);
  const active = approved ? activeBlock(schedule, completedIds, nowMinute) : { block: null, current: false };
  const nextGap = gaps.map((gap) => offerGap(gap, nowMinute)).find(Boolean) || null;
  const done = schedule.filter((block) => completedIds.has(block.id)).length;

  if (!day.ready) {
    return (
      <View style={styles.center}>
        {day.loadError ? (
          <>
            <Txt align="center" color={colors.muted}>تعذّر جلب يومك. تحقق من الاتصال.</Txt>
            <Button kind="secondary" label="إعادة المحاولة" onPress={day.reload} icon={<RotateCcw size={18} color={colors.indigo} />} />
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
            <Txt align="center" color={colors.muted}>تعذّر جلب مواقيت الصلاة لهذا الشهر. بكور يحتاجها مرة واحدة كل شهر.</Txt>
            <Button kind="secondary" label="إعادة المحاولة" onPress={day.reload} icon={<RotateCcw size={18} color={colors.indigo} />} />
          </>
        ) : (
          <>
            <ActivityIndicator color={colors.indigo} />
            <Txt align="center" color={colors.muted}>نجلب مواقيت الصلاة لهذا الشهر…</Txt>
          </>
        )}
      </View>
    );
  }

  const tasksPlaced = schedule.filter((block) => block.kind === "task");
  const unscheduled = proposal?.unscheduled?.length || 0;
  const [statusText, statusColor, statusSoft] = STATUS[dayRisk(schedule, capacity)];
  const allDone = approved && !schedule.some((block) => ["task", "fixed"].includes(block.kind) && !completedIds.has(block.id));

  return (
    <View style={styles.flex}>
      <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: bottomInset + (approved ? 96 : 120) }]}>
        <View style={styles.header}>
          <Txt size="meta" weight={600} color={colors.goldText}>{dayTitle(day.date)}</Txt>
          <Txt size="title" weight={700}>{approved ? "يومك أمامك الآن" : "مسار مقترح لليوم"}</Txt>
          {!approved && (
            <Txt size="meta" color={colors.muted}>
              {tasksPlaced.length ? `${tasksPlaced.length} من مهامك وعاداتك حول الصلوات · ${formatDuration(tasksPlaced.reduce((sum, block) => sum + block.duration, 0))}` : "لا مهام لليوم بعد. اضغط على أي فراغ لتضيف ما ستفعله."}
            </Txt>
          )}
          {allDone && (
            <Row style={{ gap: 6 }}>
              <CheckCircle2 size={18} color={colors.green} />
              <Txt size="meta" weight={600} color={colors.green}>أتممت جميع بلوكات اليوم</Txt>
            </Row>
          )}
        </View>

        <View style={styles.ribbon}>
          {approved && (
            <Row style={styles.ribbonHead}>
              <Row style={{ gap: 8 }}>
                <Ring value={schedule.length ? (done / schedule.length) * 100 : 0} />
                <Txt weight={600}>{`${done} من ${schedule.length} بلوكات`}</Txt>
              </Row>
              <View style={[styles.status, { backgroundColor: statusSoft }]}>
                <Txt size="meta" weight={600} color={statusColor}>{statusText}</Txt>
              </View>
            </Row>
          )}
          <Row style={{ gap: 12, flexWrap: "wrap" }}>
            <Txt size="meta" color={colors.muted}><Txt size="meta" weight={700}>مشغول </Txt>{`${capacity.busyPercent}%`}</Txt>
            <Txt size="meta" color={colors.muted}><Txt size="meta" weight={700}>متاح </Txt>{`${capacity.freePercent}%`}</Txt>
            {capacity.gapMinutes > 0 && <Txt size="meta" color={colors.goldText}>{`${freeDurationText(capacity.gapMinutes)} فراغ يمكن استغلاله`}</Txt>}
          </Row>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${approved && schedule.length ? Math.round((done / schedule.length) * 100) : capacity.busyPercent}%` }]} />
          </View>
        </View>

        {unscheduled > 0 && (
          <Txt size="meta" color={colors.coral}>{`لم يتسع اليوم لـ ${unscheduled} من المهام؛ تبقى في قائمتك ليوم آخر.`}</Txt>
        )}

        <Timeline
          schedule={schedule}
          gaps={gaps}
          dayStart={startMinutes}
          dayEnd={endMinutes}
          completedIds={completedIds}
          nowMinute={nowMinute}
          active={active}
          interactive={approved}
          onToggle={(block) => day.toggle(block, nowMinute)}
          onOpenGap={setOpenGap}
          onLayoutActive={(top) => {
            if (scrolled.current) return;
            scrolled.current = true;
            scroll.current?.scrollTo({ y: Math.max(0, top - 160), animated: true });
          }}
        />
      </ScrollView>

      {approved ? (
        nextGap && (
          <Pressable accessibilityRole="button" accessibilityLabel="أضف إلى يومك" onPress={() => setOpenGap(nextGap)} style={[styles.fab, { bottom: bottomInset + 16 }]}>
            <Plus size={24} color={colors.dawnInk} />
          </Pressable>
        )
      ) : (
        <View style={[styles.approveBar, { paddingBottom: bottomInset + 12 }]}>
          <Button label="اعتماد المسار" onPress={day.approve} busy={day.saving} icon={<CheckCircle2 size={18} color={colors.dawnInk} />} />
        </View>
      )}

      {openGap && <GapSheet gap={openGap} onClose={() => setOpenGap(null)} onSubmit={async (entry) => { await day.fillGap(entry); setOpenGap(null); }} />}
      {day.message && <Toast message={day.message} onClose={day.clearMessage} bottom={bottomInset + (approved ? 88 : 80)} />}
    </View>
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
function Toast({ message, onClose, bottom }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <View style={[styles.toast, { bottom }]} accessibilityLiveRegion="polite">
      <Txt color={message.error ? "#ffd7dc" : colors.surface} style={styles.flex}>{message.text}</Txt>
      {message.undo && (
        <Pressable onPress={() => { message.undo(); onClose(); }} hitSlop={8} accessibilityRole="button" style={styles.undo}>
          <Txt weight={700} color={colors.dawnAction}>تراجع</Txt>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },
  header: { gap: 4 },
  ribbon: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 8, ...shadow },
  ribbonHead: { justifyContent: "space-between" },
  status: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.goldSoft, overflow: "hidden", flexDirection: "row-reverse" },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.gold },
  fab: { position: "absolute", left: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.dawnAction, alignItems: "center", justifyContent: "center", ...shadow, elevation: 6 },
  approveBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.canvas, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  toast: { position: "absolute", left: 16, right: 16, minHeight: 48, borderRadius: radius.control, backgroundColor: colors.dawnInk, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row-reverse", alignItems: "center", gap: 12, elevation: 8 },
  undo: { minHeight: 32, justifyContent: "center" },
});
