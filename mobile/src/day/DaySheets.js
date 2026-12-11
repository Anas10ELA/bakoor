import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { minutesToTime } from "@/lib/dayPath";
import { conflictVersions, estimateAccuracy, rescueStats } from "@/lib/dayEdit";
import { DEFERRED_REASONS, reviewAnswers, reviewSummary } from "@/lib/dayReview";
import { t } from "@/lib/i18n";
import { BriefcaseBusiness, CalendarClock, Check, CheckCircle2, ChevronDown, ClipboardCheck, Ellipsis, Gauge, GripVertical, Lightbulb, LifeBuoy, Minimize2, Share2, ShieldCheck, Star, Sunrise, TriangleAlert } from "../icons";
import Sheet from "../Sheet";
import { colors, radius } from "../theme";
import { Button, Field, Num, Row, Txt } from "../ui";
import { formatDuration } from "./format";
import { Bolts } from "./Setup";
import { lang, styleSheet } from "../lang";

const ENERGY = ["low", "medium", "high"];

// The live day's one «…» button (DESIGN.md, Live day screen).
export function DayMenuButton({ onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t(lang(), "dayActions")} style={styles.menuButton}>
      <Ellipsis size={22} color={colors.ink} />
    </Pressable>
  );
}

// «خيارات اليوم» (the website's DayActionsMenu): edit the path, rescue the
// rest of the day, review it, and how close the recorded times came to the plan.
export function DayMenu({ day, onClose, onEdit, onRescue, onReview, onShare = null, onPrepare = null }) {
  const estimate = estimateAccuracy(day.schedule, day.snapshot?.actual_by_block || {});
  const items = [
    { key: "edit", Icon: GripVertical, label: t(lang(), "editDayPath"), onPress: onEdit },
    { key: "rescue", Icon: LifeBuoy, label: t(lang(), "rescueDay"), onPress: onRescue },
    { key: "review", Icon: day.review ? CheckCircle2 : ClipboardCheck, label: t(lang(), day.review ? "reviewCompleted" : "reviewMyDay"), onPress: onReview },
    // «شارك روتيني» (letter N): the day's habits and tasks as a template link.
    ...(onShare ? [{ key: "share", Icon: Share2, label: t(lang(), "blueprintShareMenu"), onPress: onShare }] : []),
    // «جهّز الغد» (post-beta batch 2): today only, when there is something to carry or repeat.
    ...(onPrepare ? [{ key: "prepare", Icon: Sunrise, label: t(lang(), "prepOpen"), onPress: onPrepare }] : []),
  ];
  return (
    <Sheet title={t(lang(), "dayActions")} onClose={onClose}>
      {items.map(({ key, Icon, label, onPress }) => (
        <Pressable key={key} onPress={() => { onClose(); onPress(); }} accessibilityRole="button" style={({ pressed }) => [styles.menuItem, pressed && { opacity: 0.7 }]}>
          <Icon size={20} color={colors.indigo} />
          <Txt weight={600} style={styles.flex}>{label}</Txt>
        </Pressable>
      ))}
      {estimate && (
        <Row style={styles.note}>
          <Gauge size={15} color={colors.muted} />
          <Txt size="meta" color={colors.muted} style={styles.flex}>{t(lang(), "estimateAccuracyDescription", { value: estimate.value, count: estimate.count })}</Txt>
        </Row>
      )}
    </Sheet>
  );
}

// «أنقذ بقية يومي» (the website's RescueDayDialog): the energy now, the
// minimum version, what moves and what stays, then one primary button.
export function RescueSheet({ day, onClose }) {
  const [energy, setEnergy] = useState(day.snapshot?.energy || "medium");
  const [useMinimum, setUseMinimum] = useState(energy === "low");
  const [busy, setBusy] = useState(false);
  const stats = rescueStats(day.schedule, day.completedIds);
  const apply = async () => {
    setBusy(true);
    const record = await day.rescue({ energy, useMinimum });
    setBusy(false);
    if (record) onClose();
  };
  return (
    <Sheet
      kicker={t(lang(), "rescueDayKicker")}
      title={t(lang(), "rescueDayTitle")}
      lead={t(lang(), "rescueDayDescription")}
      onClose={onClose}
      footer={(
        <Row style={styles.principle}>
          <Lightbulb size={15} color={colors.goldText} />
          <Txt size="meta" color={colors.muted} style={styles.flex}>{t(lang(), "rescueDayPrinciple")}</Txt>
        </Row>
      )}
    >
      <Txt weight={600} style={styles.small14}>{t(lang(), "currentEnergyNow")}</Txt>
      <Row style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "currentEnergyNow")}>
        {ENERGY.map((value) => {
          const on = energy === value;
          return (
            <Pressable
              key={value}
              onPress={() => { setEnergy(value); if (value === "low") setUseMinimum(true); }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.segmentItem, on && styles.segmentOn]}
            >
              <Bolts value={value} />
              <Txt size="meta" weight={600} color={on ? colors.ink : colors.muted}>{t(lang(), value)}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <Pressable onPress={() => setUseMinimum((value) => !value)} accessibilityRole="switch" accessibilityState={{ checked: useMinimum }} style={[styles.toggleRow, useMinimum && styles.toggleRowOn]}>
        <View style={[styles.flex, { gap: 2 }]}>
          <Row style={{ gap: 6 }}>
            <Minimize2 size={16} color={colors.indigo} />
            <Txt weight={600} style={styles.small14}>{t(lang(), "useMinimumPlan")}</Txt>
          </Row>
          <Txt size="meta" color={colors.muted}>{t(lang(), "useMinimumPlanDescription")}</Txt>
        </View>
        <View style={[styles.track, useMinimum && styles.trackOn]}>
          <View style={[styles.knob, useMinimum && styles.knobOn]} />
        </View>
      </Pressable>

      <Row style={{ gap: 8 }}>
        <Row style={[styles.stat, styles.flex]}>
          <BriefcaseBusiness size={15} color={colors.muted} />
          <Txt size="meta" weight={600}>{t(lang(), "remainingTasks", { value: stats.remainingTasks })}</Txt>
        </Row>
        <Row style={[styles.stat, styles.flex]}>
          <ShieldCheck size={15} color={colors.green} />
          <Txt size="meta" weight={600}>{t(lang(), "protectedAnchors", { value: stats.protectedAnchors })}</Txt>
        </Row>
      </Row>

      <Button label={t(lang(), "rebuildRemainingDay")} onPress={apply} busy={busy} disabled={!stats.remainingTasks} icon={<LifeBuoy size={18} color={colors.dawnInk} />} />
    </Sheet>
  );
}

// «راجع يومي» (the website's DailyReviewDialog): the day's numbers, then a
// few short answers Bakoor plans from; saving may open tomorrow's setup.
export function ReviewSheet({ day, onClose, onPlanTomorrow }) {
  const summary = reviewSummary(day.schedule, day.completedIds, day.snapshot?.actual_by_block || {});
  const [answers, setAnswers] = useState(() => reviewAnswers(day.review));
  const [planTomorrow, setPlanTomorrow] = useState(true);
  const [busy, setBusy] = useState(false);
  const set = (field) => (value) => setAnswers((current) => ({ ...current, [field]: value }));
  const save = async () => {
    setBusy(true);
    // Going on to tomorrow: the «saved» line shows there, not later here.
    const next = planTomorrow && onPlanTomorrow;
    const saved = await day.saveReview(summary, answers, Boolean(next));
    setBusy(false);
    if (!saved) return;
    onClose();
    if (next) onPlanTomorrow(t(lang(), "reviewSaved"));
  };
  const stats = [
    [`${summary.completionRate}%`, "completionRate"],
    [`${summary.completedTasks}/${summary.plannedTasks}`, "completedTasks"],
    [formatDuration(summary.deepWorkMinutes), "deepWorkDone"],
  ];
  return (
    <Sheet kicker={t(lang(), "dayReviewKicker")} title={t(lang(), "dayReviewTitle")} lead={t(lang(), "dayReviewDescription")} onClose={onClose}>
      <Row style={{ gap: 8 }}>
        {stats.map(([value, key]) => (
          <View key={key} style={[styles.result, styles.flex]} accessible accessibilityLabel={`${t(lang(), key)}: ${value}`}>
            {key === "deepWorkDone" ? <Txt weight={700}>{value}</Txt> : <Num weight={700}>{value}</Num>}
            <Txt size="meta" color={colors.muted} align="center">{t(lang(), key)}</Txt>
          </View>
        ))}
      </Row>

      <Txt weight={600} style={styles.small14}>{t(lang(), "dayEnergyQuestion")}</Txt>
      <Row style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "dayEnergyQuestion")}>
        {ENERGY.map((value) => {
          const on = answers.energy === value;
          return (
            <Pressable key={value} onPress={() => set("energy")(value)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.segmentItem, on && styles.segmentOn]}>
              <Bolts value={value} />
              <Txt size="meta" weight={600} color={on ? colors.ink : colors.muted}>{t(lang(), value)}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <Txt weight={600} style={styles.small14}>{t(lang(), "focusQuality")}</Txt>
      <Row style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "focusQuality")}>
        {[1, 2, 3, 4, 5].map((value) => {
          const on = value <= answers.focusQuality;
          return (
            <Pressable key={value} onPress={() => set("focusQuality")(value)} accessibilityRole="radio" accessibilityState={{ selected: answers.focusQuality === value }} accessibilityLabel={`${value}/5`} style={styles.star}>
              <Star size={24} color={on ? colors.gold : colors.hairline} fill={on ? colors.gold : "transparent"} />
            </Pressable>
          );
        })}
      </Row>

      {summary.completedTasks < summary.plannedTasks && (
        <>
          <Txt weight={600} style={styles.small14}>{t(lang(), "mainDeferredReason")}</Txt>
          <Row style={styles.reasons} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "mainDeferredReason")}>
            {DEFERRED_REASONS.map((key) => {
              const on = answers.deferredReason === key;
              return (
                <Pressable key={key} onPress={() => set("deferredReason")(key)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.reason, on && styles.reasonOn]}>
                  <Txt size="meta" weight={on ? 700 : 500} color={on ? colors.ink : colors.muted}>{t(lang(), `deferred_${key}`)}</Txt>
                </Pressable>
              );
            })}
          </Row>
        </>
      )}

      <Txt weight={600} style={styles.small14}>{t(lang(), "tomorrowAdjustment")}</Txt>
      <Field value={answers.tomorrowAdjustment} onChangeText={set("tomorrowAdjustment")} placeholder={t(lang(), "tomorrowAdjustmentPlaceholder")} accessibilityLabel={t(lang(), "tomorrowAdjustment")} maxLength={200} />

      <Pressable onPress={() => setPlanTomorrow((value) => !value)} accessibilityRole="switch" accessibilityState={{ checked: planTomorrow }} style={[styles.toggleRow, planTomorrow && styles.toggleRowOn]}>
        <View style={[styles.flex, { gap: 2 }]}>
          <Row style={{ gap: 6 }}>
            <CalendarClock size={16} color={colors.indigo} />
            <Txt weight={600} style={styles.small14}>{t(lang(), "planTomorrowAfterReview")}</Txt>
          </Row>
          <Txt size="meta" color={colors.muted}>{t(lang(), "planTomorrowAfterReviewHint")}</Txt>
        </View>
        <View style={[styles.track, planTomorrow && styles.trackOn]}>
          <View style={styles.knob} />
        </View>
      </Pressable>

      <Button label={t(lang(), day.review ? "updateReview" : "saveReview")} onPress={save} busy={busy} icon={<ClipboardCheck size={18} color={colors.dawnInk} />} />
    </Sheet>
  );
}

// «تم تحديث المسار» after a rescue: the time it saved, and what did not fit.
export function RescueSummary({ summary }) {
  if (!summary) return null;
  const left = summary.unscheduled?.length || 0;
  return (
    <Row style={styles.summary} accessibilityLabel={t(lang(), "rescueSummaryTitle")}>
      <LifeBuoy size={19} color={colors.indigo} />
      <View style={[styles.flex, { gap: 2 }]}>
        <Txt weight={700} style={styles.small14}>{t(lang(), "rescueSummaryTitle")}</Txt>
        <Txt size="meta" color={colors.muted}>{t(lang(), "rescueSummaryDescription", { saved: formatDuration(summary.savedMinutes || 0) })}</Txt>
        {left > 0 && <Txt size="meta" weight={600} color={colors.coral}>{t(lang(), "rescueUnscheduled", { value: left })}</Txt>}
      </View>
    </Row>
  );
}

// Two versions of the same day (DayMemoryStatus): nothing was overwritten;
// each version shows its progress and path, and the person picks one.
export function ConflictCard({ day }) {
  const versions = conflictVersions(day.conflicts);
  const [open, setOpen] = useState("");
  return (
    <View style={styles.conflict} accessibilityRole="alert">
      <Row style={{ gap: 12, alignItems: "flex-start" }}>
        <TriangleAlert size={20} color={colors.coral} />
        <View style={[styles.flex, { gap: 4 }]}>
          <Txt weight={700}>{t(lang(), "memoryConflict")}</Txt>
          <Txt size="meta" color={colors.muted}>{t(lang(), "memoryConflictBody")}</Txt>
        </View>
      </Row>
      {versions.map((version) => {
        const expanded = open === version.id;
        return (
          <View key={version.id} style={styles.version}>
            <Txt weight={700} style={styles.small14}>{t(lang(), "memoryVersion", { value: version.revision })}</Txt>
            <Txt size="meta" color={colors.muted}>{t(lang(), "memoryProgress", { done: version.done, total: version.total })}</Txt>
            <Pressable onPress={() => setOpen(expanded ? "" : version.id)} accessibilityRole="button" accessibilityState={{ expanded }} style={styles.previewHead}>
              <Txt size="meta" weight={600} color={colors.indigo} style={styles.flex}>{t(lang(), "memoryPreview")}</Txt>
              <ChevronDown size={16} color={colors.muted} style={expanded && { transform: [{ rotate: "180deg" }] }} />
            </Pressable>
            {expanded && (
              <View style={{ gap: 4 }}>
                {version.rows.map((row) => (
                  <Row key={row.id} style={{ gap: 8 }}>
                    <Num size="meta" color={colors.muted} style={styles.rowTime}>{minutesToTime(row.start % 1440)}</Num>
                    <Txt size="meta" style={styles.flex} numberOfLines={1}>{row.title}</Txt>
                    {row.done && <Check size={14} color={colors.green} />}
                  </Row>
                ))}
              </View>
            )}
            <Button kind="secondary" label={t(lang(), "memoryUseVersion")} onPress={() => day.resolve(version.record)} disabled={day.saving} icon={<Check size={16} color={colors.indigo} />} />
          </View>
        );
      })}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  small14: { fontSize: 14, lineHeight: 22 },
  menuButton: { width: 48, height: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center" },
  menuItem: { flexDirection: "row-reverse", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 12, borderRadius: radius.control, backgroundColor: colors.canvas },
  note: { gap: 8, paddingTop: 4, alignItems: "flex-start" },
  principle: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  segment: { padding: 4, gap: 4, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  segmentItem: { flex: 1, minHeight: 56, borderRadius: 9, alignItems: "center", justifyContent: "center", gap: 2 },
  segmentOn: { backgroundColor: colors.surface },
  toggleRow: { flexDirection: "row-reverse", alignItems: "center", gap: 12, minHeight: 64, padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline },
  toggleRowOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  track: { width: 44, height: 24, borderRadius: 12, backgroundColor: colors.hairline, padding: 2, flexDirection: "row-reverse" },
  trackOn: { backgroundColor: colors.indigo, flexDirection: "row" },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface },
  knobOn: {},
  result: { minHeight: 64, gap: 2, paddingVertical: 8, paddingHorizontal: 4, borderRadius: radius.control, backgroundColor: colors.canvas, alignItems: "center", justifyContent: "center" },
  stars: { gap: 4, justifyContent: "flex-start" },
  star: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  reasons: { gap: 8, flexWrap: "wrap" },
  reason: { minHeight: 48, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  reasonOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  stat: { gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: radius.control, backgroundColor: colors.canvas },
  summary: { gap: 12, padding: 12, borderRadius: radius.card, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  conflict: { gap: 12, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.coral },
  version: { gap: 6, padding: 12, borderRadius: radius.control, backgroundColor: colors.canvas },
  previewHead: { flexDirection: "row-reverse", alignItems: "center", gap: 8, minHeight: 48 },
  rowTime: { width: 44 },
}));
