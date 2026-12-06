import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { minutesToTime } from "@/lib/dayPath";
import { t } from "@/lib/i18n";
import { PLAN_VARIANTS, decisionSummary, variantSummary } from "@/lib/planOptions";
import { BrainCircuit, Check, ChevronDown, Clock3, Gauge, ShieldCheck, SlidersHorizontal, TriangleAlert } from "../icons";
import { colors, radius } from "../theme";
import { Num, Row, Txt } from "../ui";
import { formatDuration } from "./format";
import { taskLook } from "./Timeline";
import { lang, styleSheet } from "../lang";

const RISK = {
  balanced: { Icon: ShieldCheck, title: "capacityBalanced", description: "capacityBalancedDescription", color: "green" },
  tight: { Icon: Gauge, title: "capacityTight", description: "capacityTightDescription", color: "goldText" },
  overloaded: { Icon: TriangleAlert, title: "capacityOverloaded", description: "capacityOverloadedDescription", color: "coral" },
};

// «اختر مستوى خطة اليوم» (the website's plan options, folded): the three
// plans with Bakoor's pick, why it picked it, how feasible the day is, and
// how each task's place was decided.
export default function PlanOptions({ day }) {
  const [open, setOpen] = useState(false);
  if (!day.variants) return null;
  const current = PLAN_VARIANTS.find((plan) => plan.id === day.variant) || PLAN_VARIANTS[1];
  return (
    <View style={styles.fold}>
      <Pressable onPress={() => setOpen((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.summary}>
        <SlidersHorizontal size={18} color={colors.ink} />
        <Txt weight={700} style={[styles.small14, styles.flex]}>{t(lang(), "choosePlanVariant")}</Txt>
        <Txt size="meta" weight={600} color={colors.goldText}>{t(lang(), current.title)}</Txt>
        <ChevronDown size={16} color={colors.muted} style={open && { transform: [{ rotate: "180deg" }] }} />
      </Pressable>
      {open && (
        <View style={styles.body}>
          <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "choosePlanVariant")}>
            {PLAN_VARIANTS.map((plan) => {
              const on = plan.id === day.variant;
              const line = variantSummary(day.variants[plan.id]);
              return (
                <Pressable key={plan.id} onPress={() => day.chooseVariant(plan.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.plan, on && styles.planOn]}>
                  <Row style={{ gap: 8 }}>
                    <Txt weight={700} style={[styles.small14, styles.flex]}>{t(lang(), plan.title)}</Txt>
                    {day.recommendation?.id === plan.id && <Txt size="meta" weight={700} color={colors.goldText} style={styles.badge}>{t(lang(), "recommended")}</Txt>}
                    {on && <Check size={16} color={colors.indigo} />}
                  </Row>
                  <Txt size="meta" color={colors.muted}>{t(lang(), plan.description)}</Txt>
                  <Txt size="meta" weight={700}>{`${formatDuration(line.taskMinutes)} · ${line.outside} ${t(lang(), "outsideTodayShort")}`}</Txt>
                  {line.shortenedMinutes > 0 && <Txt size="meta" color={colors.goldText}>{t(lang(), "shortenedTotal", { value: formatDuration(line.shortenedMinutes) })}</Txt>}
                </Pressable>
              );
            })}
          </View>
          {day.recommendation && (
            <Row style={styles.strip}>
              <BrainCircuit size={19} color={colors.indigo} />
              <View style={styles.flex}>
                <Txt weight={700} style={styles.small14}>{t(lang(), "recommendationTitle")}</Txt>
                <Txt size="meta" color={colors.muted}>{t(lang(), day.recommendation.reasonKey)}</Txt>
              </View>
            </Row>
          )}
          <Capacity proposal={day.variants[day.variant] || day.variants.balanced} />
          <Decisions schedule={(day.variants[day.variant] || day.variants.balanced).schedule} />
        </View>
      )}
    </View>
  );
}

// «اختبار واقعية اليوم»: the load against the flexible time, and the margin left.
function Capacity({ proposal }) {
  const capacity = proposal.capacity || {};
  const load = Math.round((capacity.loadRatio || 0) * 100);
  const risk = RISK[capacity.risk] || RISK.balanced;
  const riskColor = colors[risk.color];
  return (
    <View style={styles.card}>
      <Row style={{ gap: 12, alignItems: "flex-start" }}>
        <risk.Icon size={20} color={riskColor} />
        <View style={[styles.flex, { gap: 2 }]}>
          <Txt size="meta" color={colors.muted}>{t(lang(), "dayFeasibility")}</Txt>
          <Txt weight={700} style={styles.small14}>{t(lang(), risk.title)}</Txt>
          <Txt size="meta" color={colors.muted}>{t(lang(), risk.description)}</Txt>
        </View>
        <Num weight={700} color={riskColor}>{`${load}%`}</Num>
      </Row>
      <View style={styles.meter} accessible accessibilityLabel={t(lang(), "dayLoadPercent", { value: load })}>
        <View style={[styles.meterFill, { width: `${Math.min(100, load)}%`, backgroundColor: riskColor }]} />
      </View>
      <Row style={{ gap: 8 }}>
        {[["requestedWork", capacity.requestedMinutes], ["flexibleCapacity", capacity.availableMinutes], ["breathingRoom", capacity.bufferMinutes]].map(([key, value]) => (
          <View key={key} style={[styles.flex, styles.stat]}>
            <Txt size="meta" color={colors.muted}>{t(lang(), key)}</Txt>
            <Txt size="meta" weight={700}>{formatDuration(Math.round(value || 0))}</Txt>
          </View>
        ))}
      </Row>
    </View>
  );
}

// «كيف اتُخذت قرارات اليوم؟»: each task's fit, its estimate (learned from
// past results when there are some) and the nearest alternative.
function Decisions({ schedule }) {
  const [open, setOpen] = useState(false);
  const summary = decisionSummary(schedule);
  const [openId, setOpenId] = useState(summary.decisions[0]?.id || "");
  if (!summary.decisions.length) return null;
  return (
    <View style={styles.card}>
      <Pressable onPress={() => setOpen((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.decisionsHead}>
        <BrainCircuit size={18} color={colors.ink} />
        <Txt weight={700} style={[styles.small14, styles.flex]}>{t(lang(), "decisionTitle")}</Txt>
        <ChevronDown size={16} color={colors.muted} style={open && { transform: [{ rotate: "180deg" }] }} />
      </Pressable>
      {open && (
        <View style={{ gap: 10 }}>
          <Txt size="meta" color={colors.muted}>{t(lang(), "decisionDescription")}</Txt>
          <Row style={{ gap: 8 }}>
            {[["decisionAverageFit", `${summary.averageFit}%`], ["decisionEnergyAligned", `${summary.energyAligned}/${summary.decisions.length}`], ["decisionLearnedTasks", String(summary.learnedTasks)]].map(([key, value]) => (
              <View key={key} style={[styles.flex, styles.stat]}>
                <Txt size="meta" color={colors.muted}>{t(lang(), key)}</Txt>
                <Num size="meta" weight={700}>{value}</Num>
              </View>
            ))}
          </Row>
          {summary.decisions.map((block) => {
            const decision = block.decision;
            const expanded = openId === block.id;
            const { Icon, color } = taskLook(block.icon, block.kind);
            const scoreColor = decision.fitScore >= 80 ? colors.green : decision.fitScore >= 65 ? colors.goldText : colors.coral;
            return (
              <View key={block.id} style={styles.decision}>
                <Pressable onPress={() => setOpenId(expanded ? "" : block.id)} accessibilityRole="button" accessibilityState={{ expanded }} style={styles.decisionRow}>
                  <Icon size={17} color={color} />
                  <View style={styles.flex}>
                    <Txt weight={600} style={styles.small14} numberOfLines={2}>{block.title}</Txt>
                    <Txt size="meta" color={colors.muted} numberOfLines={2}><Num size="meta" color={colors.muted}>{minutesToTime(block.start % 1440)}</Num>{` · ${block.placementReason || ""}`}</Txt>
                  </View>
                  <View style={{ alignItems: "center" }}>
                    <Num weight={700} color={scoreColor}>{`${decision.fitScore}%`}</Num>
                    <Txt size="meta" color={colors.muted}>{t(lang(), `decisionConfidence_${decision.confidence}`)}</Txt>
                  </View>
                </Pressable>
                {expanded && (
                  <View style={styles.decisionBody}>
                    <Txt size="meta" weight={700}>{t(lang(), "decisionFactors")}</Txt>
                    {(decision.factors || []).map((factor, index) => (
                      <Row key={`${block.id}-${index}`} style={{ gap: 6, alignItems: "flex-start" }}>
                        <Check size={13} color={colors.green} style={{ marginTop: 2 }} />
                        <Txt size="meta" style={styles.flex}>{factor}</Txt>
                      </Row>
                    ))}
                    <Txt size="meta" weight={700}>{t(lang(), "decisionEstimate")}</Txt>
                    <Row style={{ gap: 6 }}>
                      <Clock3 size={14} color={colors.muted} />
                      <Txt size="meta" style={styles.flex}>{decision.learningSamples > 0 ? t(lang(), "decisionLearnedEstimate", { value: decision.learnedEstimate, count: decision.learningSamples }) : t(lang(), "decisionUserEstimate", { value: decision.userEstimate })}</Txt>
                    </Row>
                    <Txt size="meta" color={colors.muted}>{decision.learningSamples > 0 ? t(lang(), "decisionUserEstimate", { value: decision.userEstimate }) : t(lang(), "decisionLearningPending")}</Txt>
                    <Txt size="meta" weight={700}>{decision.alternativeStart !== null ? t(lang(), "decisionAlternative", { time: minutesToTime(decision.alternativeStart % 1440) }) : t(lang(), "decisionNoAlternative")}</Txt>
                    {decision.alternativeDelta !== null && <Txt size="meta" color={colors.muted}>{t(lang(), "decisionAlternativeDifference", { value: decision.alternativeDelta })}</Txt>}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  small14: { fontSize: 14, lineHeight: 22 },
  fold: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline },
  summary: { minHeight: 52, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  body: { paddingHorizontal: 12, paddingBottom: 12, gap: 12 },
  plan: { gap: 4, padding: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  planOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.goldSoft, overflow: "hidden" },
  strip: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  card: { gap: 10, padding: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  meter: { height: 6, borderRadius: 3, backgroundColor: colors.indigoSoft, overflow: "hidden" },
  meterFill: { height: "100%", borderRadius: 3 },
  stat: { gap: 2, padding: 8, borderRadius: 8, backgroundColor: colors.canvas },
  decisionsHead: { minHeight: 40, flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  decision: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline, paddingTop: 8 },
  decisionRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, minHeight: 44 },
  decisionBody: { gap: 6, paddingTop: 8, paddingRight: 27 },
}));
