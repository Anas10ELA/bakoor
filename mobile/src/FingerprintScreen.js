import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "@/lib/i18n";
import {
  BUFFERS, COMMITMENTS, COMMUTE_OPTIONS, DEEP_SESSIONS, LOW_ANCHORS, MINUTE_OPTIONS, PEAK_ANCHORS, PLAN_STYLES, RESERVATIONS,
  fingerprintCapacity, fingerprintChanges, fingerprintForm, fingerprintIssue, halfHours, reservationKeys,
} from "@/lib/fingerprint";
import { timeToMinutes } from "@/lib/dayPath";
import {
  BriefcaseBusiness, CalendarClock, Check, Coffee, GraduationCap, Home, ShieldCheck, Sparkles, Sunrise, Utensils, X, Zap,
} from "./icons";
import { ArrowForward, ArrowBack } from "./directionIcons";
import { Switch } from "./AccountScreen";
import TimeField from "./TimeField";
import { feedback } from "./feedback";
import { colors, radius, shadow } from "./theme";
import { Button, Num, Row, Txt } from "./ui";
import { lang, styleSheet, clockText } from "./lang";

// «بصمة يومي» (the website's DayFingerprint, letter O): four short steps,
// the day's rhythm, what Bakoor cannot move, energy and style, with the
// day's real space under each step. The place and prayer settings stay in
// «حسابي». Saving rebuilds the day from it.
const STEP_ICONS = [Sunrise, CalendarClock, Zap, Sparkles];
const COMMITMENT_ICONS = { none: Home, work: BriefcaseBusiness, study: GraduationCap, mixed: CalendarClock };
const RESERVATION_ICONS = { breakfast: Coffee, lunch: Utensils, dinner: Utensils, family: Home };
const RESERVATION_TITLES = { breakfast: "fingerprintBreakfast", lunch: "fingerprintLunch", dinner: "fingerprintDinner", family: "fingerprintFamily" };

export default function FingerprintScreen({ preference, onSave, onClose }) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState(() => fingerprintForm(preference));
  const [step, setStep] = useState(1);
  // Each step opens at its top.
  const scroller = useRef(null);
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [step]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const update = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setError(""); };
  const capacity = fingerprintCapacity(form);
  const updating = Boolean(preference?.onboarding_complete && preference?.planning_style);

  const next = () => {
    const issue = fingerprintIssue(form, step);
    if (issue) { setError(t(lang(), issue)); return; }
    setError("");
    setStep((current) => Math.min(4, current + 1));
  };
  // A step further on opens only past the checks of the steps before it.
  const goTo = (number) => {
    for (let at = step; at < number; at += 1) {
      const issue = fingerprintIssue(form, at);
      if (issue) { setStep(at); setError(t(lang(), issue)); return; }
    }
    setError("");
    setStep(number);
  };
  const save = async () => {
    for (const number of [1, 2]) {
      const issue = fingerprintIssue(form, number);
      if (issue) { setStep(number); setError(t(lang(), issue)); return; }
    }
    setSaving(true);
    setError("");
    try {
      await onSave(fingerprintChanges(form));
      feedback("success");
      onClose();
    } catch {
      setError(t(lang(), "fingerprintSaveError"));
      setSaving(false);
    }
  };
  const time = (value) => clockText(timeToMinutes(value));

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
        <Row style={styles.top}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t(lang(), "close")} style={styles.close}>
            <X size={20} color={colors.ink} />
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), "fingerprintKicker")}</Txt>
            <Txt weight={700} style={styles.title} accessibilityRole="header">{t(lang(), "fingerprintTitle")}</Txt>
          </View>
        </Row>

        <Row style={styles.track} accessibilityRole="tablist" accessibilityLabel={t(lang(), "fingerprintTitle")}>
          {[1, 2, 3, 4].map((number) => {
            const on = number === step;
            const Icon = STEP_ICONS[number - 1];
            return (
              <Pressable
                key={number}
                onPress={() => goTo(number)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.trackItem, on && styles.trackOn]}
              >
                <Icon size={16} color={on ? colors.dawnInk : number < step ? colors.goldText : colors.muted} />
                <Txt size="meta" weight={on ? 700 : 600} color={on ? colors.dawnInk : colors.muted}>{t(lang(), `fingerprintStep_${number}`)}</Txt>
              </Pressable>
            );
          })}
        </Row>

        <ScrollView ref={scroller} contentContainerStyle={[styles.content, { paddingBottom: 24 }]} keyboardShouldPersistTaps="handled">
          {step === 1 && (
            <View style={styles.card}>
              <StepHead title="fingerprintRhythmTitle" description="fingerprintRhythmDescription" />
              <Row style={{ gap: 12 }}>
                <View style={[styles.flex, { gap: 6 }]}>
                  <Txt weight={700} style={styles.label}>{t(lang(), "fingerprintDayStart")}</Txt>
                  <TimeField value={form.day_start_time} label={t(lang(), "fingerprintDayStart")} onChange={(value) => update("day_start_time", value)} />
                </View>
                <View style={[styles.flex, { gap: 6 }]}>
                  <Txt weight={700} style={styles.label}>{t(lang(), "fingerprintDayEnd")}</Txt>
                  <TimeField value={form.day_end_time} label={t(lang(), "fingerprintDayEnd")} onChange={(value) => update("day_end_time", value)} />
                </View>
              </Row>
              <Row style={styles.note}>
                <ShieldCheck size={16} color={colors.green} />
                <Txt size="meta" color={colors.muted} style={styles.flex}>{`${t(lang(), "fingerprintPrayerAnchor")}. ${t(lang(), "fingerprintPlaceInAccount")}`}</Txt>
              </Row>
            </View>
          )}

          {step === 2 && (
            <View style={styles.card}>
              <StepHead title="fingerprintCommitmentsTitle" description="fingerprintCommitmentsDescription" />
              <Choices label={t(lang(), "fingerprintMainCommitment")} options={COMMITMENTS} value={form.commitment_type} text={(value) => t(lang(), `commitment_${value}`)} icons={COMMITMENT_ICONS} onChange={(value) => update("commitment_type", value)} />
              {form.commitment_type !== "none" && (
                <View style={{ gap: 12 }}>
                  <Row style={{ gap: 12 }}>
                    <View style={[styles.flex, { gap: 6 }]}>
                      <Txt weight={700} style={styles.label}>{t(lang(), "from")}</Txt>
                      <TimeField value={form.commitment_start_time} label={t(lang(), "from")} invalid={error === t(lang(), "fingerprintCommitmentError")} onChange={(value) => update("commitment_start_time", value)} />
                    </View>
                    <View style={[styles.flex, { gap: 6 }]}>
                      <Txt weight={700} style={styles.label}>{t(lang(), "to")}</Txt>
                      <TimeField value={form.commitment_end_time} label={t(lang(), "to")} invalid={error === t(lang(), "fingerprintCommitmentError")} onChange={(value) => update("commitment_end_time", value)} />
                    </View>
                  </Row>
                  <Choices label={t(lang(), "fingerprintCommute")} options={COMMUTE_OPTIONS} value={Number(form.commute_minutes || 0)} text={(value) => (value ? t(lang(), "minutes", { value }) : t(lang(), "fingerprintNoCommute"))} onChange={(value) => update("commute_minutes", value)} compact />
                </View>
              )}
              <View style={styles.reservations}>
                {RESERVATIONS.map((kind, index) => {
                  const keys = reservationKeys(kind);
                  const on = Boolean(form[keys.enabled]);
                  const Icon = RESERVATION_ICONS[kind];
                  const title = t(lang(), RESERVATION_TITLES[kind]);
                  return (
                    <View key={kind} style={[styles.reservation, index > 0 && styles.line]}>
                      <Row style={{ gap: 10, minHeight: 48 }}>
                        <Icon size={18} color={on ? colors.goldText : colors.muted} />
                        <Txt weight={700} style={styles.flex}>{title}</Txt>
                        {on && <Txt size="meta" color={colors.muted}>{`${time(form[keys.time])} · ${t(lang(), "minutes", { value: form[keys.duration] })}`}</Txt>}
                        <Switch checked={on} label={title} onChange={() => update(keys.enabled, !on)} />
                      </Row>
                      {on && (
                        <View style={{ gap: 10, paddingBottom: 4 }}>
                          <View style={{ gap: 6 }}>
                            <Txt size="meta" weight={700} color={colors.muted}>{t(lang(), "fingerprintTime")}</Txt>
                            <TimeField value={form[keys.time]} label={`${title}${t(lang(), "listComma")}${t(lang(), "fingerprintTime")}`} onChange={(value) => update(keys.time, value)} />
                          </View>
                          <Choices label={t(lang(), "fingerprintDuration")} options={MINUTE_OPTIONS} value={Number(form[keys.duration])} text={(value) => t(lang(), "minutes", { value })} onChange={(value) => update(keys.duration, value)} compact small />
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {step === 3 && (
            <View style={styles.card}>
              <StepHead title="fingerprintEnergyTitle" description="fingerprintEnergyDescription" />
              <Choices label={t(lang(), "fingerprintPeakQuestion")} options={PEAK_ANCHORS} value={form.peak_energy_anchor} text={(value) => t(lang(), `energyAnchor_${value}`)} onChange={(value) => update("peak_energy_anchor", value)} />
              <Choices label={t(lang(), "fingerprintLowQuestion")} options={LOW_ANCHORS} value={form.low_energy_anchor} text={(value) => t(lang(), `energyAnchor_${value}`)} onChange={(value) => update("low_energy_anchor", value)} />
              <Choices label={t(lang(), "fingerprintDeepSession")} options={DEEP_SESSIONS} value={Number(form.deep_work_session_minutes)} text={(value) => t(lang(), "minutes", { value })} onChange={(value) => update("deep_work_session_minutes", value)} compact />
            </View>
          )}

          {step === 4 && (
            <View style={styles.card}>
              <StepHead title="fingerprintStyleTitle" description="fingerprintStyleDescription" />
              <Choices label={t(lang(), "fingerprintStyleQuestion")} options={PLAN_STYLES} value={form.planning_style} text={(value) => t(lang(), `planningStyle_${value}`)} onChange={(value) => update("planning_style", value)} />
              <Choices label={t(lang(), "fingerprintBufferQuestion")} options={BUFFERS} value={Number(form.target_buffer_minutes)} text={(value) => t(lang(), "minutes", { value })} onChange={(value) => update("target_buffer_minutes", value)} compact />
              <Row style={styles.ready}>
                <ShieldCheck size={22} color={colors.green} />
                <View style={[styles.flex, { gap: 2 }]}>
                  <Txt weight={700}>{t(lang(), "fingerprintReadyTitle")}</Txt>
                  <Txt size="meta" color={colors.muted}>{t(lang(), "fingerprintReadyDescription")}</Txt>
                </View>
              </Row>
            </View>
          )}

          <View style={[styles.card, styles.preview]} accessibilityLabel={t(lang(), "fingerprintPreview")}>
            <View style={{ gap: 2 }}>
              <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), "fingerprintPreview")}</Txt>
              <Txt weight={700}>{t(lang(), "fingerprintPreviewTitle")}</Txt>
            </View>
            <Row style={{ gap: 8 }}>
              <ClockText value={form.day_start_time} />
              <View style={styles.span}><View style={[styles.spanFill, { width: `${Math.min(100, Math.max(8, capacity.dayMinutes / 14.4))}%` }]} /></View>
              <ClockText value={form.day_end_time} />
            </Row>
            <Row style={{ gap: 8 }}>
              <Capacity label={t(lang(), "fingerprintFixedTime")} hours={halfHours(capacity.fixedMinutes)} />
              <Capacity label={t(lang(), "fingerprintFlexibleTime")} hours={halfHours(capacity.flexibleMinutes)} />
            </Row>
            <Txt size="meta" color={colors.muted}>{[t(lang(), `energyAnchor_${form.peak_energy_anchor}`), t(lang(), `commitment_${form.commitment_type}`), t(lang(), `planningStyle_${form.planning_style}`)].join(" · ")}</Txt>
            <Txt size="meta" color={colors.muted}>{t(lang(), "fingerprintPreviewNote")}</Txt>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
          <Row style={{ gap: 8 }}>
            {step > 1 && <Button kind="secondary" label={t(lang(), "back")} onPress={() => { setError(""); setStep((current) => current - 1); }} disabled={saving} icon={<ArrowBack size={17} color={colors.indigo} />} style={styles.flex} />}
            {step < 4
              ? <Button label={t(lang(), "fingerprintContinue")} onPress={next} icon={<ArrowForward size={17} color={colors.dawnInk} />} style={styles.grow} />
              : <Button label={t(lang(), updating ? "fingerprintUpdate" : "fingerprintSave")} onPress={save} busy={saving} icon={<Check size={17} color={colors.dawnInk} />} style={styles.grow} />}
          </Row>
        </View>
      </View>
    </Modal>
  );
}

function StepHead({ title, description }) {
  return (
    <View style={{ gap: 4 }}>
      <Txt size="primary" weight={700} accessibilityRole="header">{t(lang(), title)}</Txt>
      <Txt size="meta" color={colors.muted}>{t(lang(), description)}</Txt>
    </View>
  );
}

// The website's ChoiceGroup: one choice of a few, as pills.
export function Choices({ label, options, value, text, onChange, icons = {}, compact = false, small = false, hideLabel = false, columns = 0 }) {
  return (
    <View style={{ gap: 8 }}>
      {!hideLabel && <Txt weight={700} size={small ? "meta" : "body"} color={small ? colors.muted : colors.ink} style={small ? null : styles.label}>{label}</Txt>}
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((option) => {
          const on = option === value;
          const Icon = icons[option];
          return (
            <Pressable key={String(option)} onPress={() => onChange(option)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.choice, compact && styles.choiceCompact, columns > 0 && { flexGrow: 1, flexBasis: `${Math.floor(100 / columns) - 4}%`, justifyContent: "center", paddingHorizontal: 6 }, on && styles.choiceOn]}>
              {Icon && <Icon size={17} color={on ? colors.indigo : colors.muted} />}
              <Txt weight={on ? 700 : 600} align={columns > 0 ? "center" : "right"} color={on ? colors.indigo : colors.ink} style={styles.choiceText}>{text(option)}</Txt>
              {on && columns === 0 && <Check size={14} color={colors.indigo} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// "4:35 ص": the number in its own order, the period after it.
function ClockText({ value }) {
  const [clock, period] = clockText(timeToMinutes(value)).split(" ");
  return <Txt size="meta" weight={600} color={colors.muted}><Num size="meta" weight={600} color={colors.muted}>{clock}</Num>{` ${period}`}</Txt>;
}

function Capacity({ label, hours }) {
  return (
    <View style={styles.capacity}>
      <Txt size="meta" color={colors.muted}>{label}</Txt>
      <Txt weight={700}><Num weight={700}>{String(hours)}</Num>{` ${t(lang(), "fingerprintHoursShort")}`}</Txt>
    </View>
  );
}

const styles = styleSheet({
  flex: { flex: 1 },
  grow: { flex: 2 },
  screen: { flex: 1, backgroundColor: colors.canvas },
  top: { gap: 12, alignItems: "center", paddingHorizontal: 16, paddingBottom: 8 },
  close: { width: 48, height: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
  title: { fontSize: 20, lineHeight: 28 },
  track: { marginHorizontal: 16, gap: 2, padding: 4, borderRadius: 999, backgroundColor: "rgba(217,222,228,0.45)" },
  trackItem: { flex: 1, minHeight: 48, borderRadius: 999, alignItems: "center", justifyContent: "center", gap: 0 },
  trackOn: { backgroundColor: colors.gold },
  content: { paddingHorizontal: 16, paddingTop: 14, gap: 14 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 16, ...shadow },
  label: { fontSize: 15, lineHeight: 23 },
  note: { gap: 8, alignItems: "flex-start" },
  choices: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  choice: { minHeight: 48, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", gap: 6 },
  choiceCompact: { paddingHorizontal: 12 },
  choiceOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  choiceText: { fontSize: 14, lineHeight: 22 },
  reservations: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  reservation: { gap: 8, paddingVertical: 6 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  ready: { gap: 10, alignItems: "flex-start", padding: 12, borderRadius: radius.control, backgroundColor: "rgba(46,125,91,0.08)" },
  preview: { gap: 12, backgroundColor: colors.indigoSoft, shadowOpacity: 0, elevation: 0 },
  span: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surface, overflow: "hidden", flexDirection: "row-reverse" },
  spanFill: { height: 8, borderRadius: 4, backgroundColor: colors.gold },
  capacity: { flex: 1, gap: 2, padding: 12, borderRadius: radius.control, backgroundColor: colors.surface },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline, backgroundColor: colors.canvas },
});
