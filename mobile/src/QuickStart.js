import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HABIT_LIBRARY, SLEEP_GOALS, habitFromLibrary, libraryItem, libraryItemAdded } from "@/lib/habitLibrary";
import { localizeTitle, t } from "@/lib/i18n";
import { prayerMethods, validPrayerMethod } from "@/lib/prayerMethods";
import { guessRegion, methodForCountry } from "@/lib/regionDefaults";
import { INTENTION_KEYS, WAKE_CHOICES, parseClock, quickStartDay, quickStartProfile, validQuickStartPlace } from "@/lib/quickStart";
import { prayerRequest } from "@/lib/liveDay";
import { clock12 } from "@/lib/timeWheel";
import { ArrowLeft, ArrowRight, BedDouble, BellRing, Check, ChevronDown, MapPin, MoonStar, ShieldCheck, Sparkles } from "./icons";
import { Switch } from "./AccountScreen";
import { Choices } from "./FingerprintScreen";
import { refreshMonths, todayTimes } from "./prayerTimes";
import { notify } from "./reminders";
import Sheet from "./Sheet";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";

// The first run (the website's QuickStart, letter O): three short screens,
// the place and today's prayer times, wake and sleep, one intention, and the
// adhan reminders offered at the end. Everything else keeps its default and
// is refined later in «بصمة يومي». The device's location joins with letter V.
const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const STEPS = 3;

function deviceZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}
const shown = (value) => { const minutes = parseClock(value); return minutes === null ? "—" : clock12(minutes); };
// "17:00" → ["5:00", "م"], for the prayer tiles (the number keeps its own order).
const parts = (value) => { const minutes = parseClock(value); return minutes === null ? ["—", ""] : clock12(minutes).split(" "); };

export default function QuickStart({ preference, habits = [], today, onFinish, onSkip }) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);
  // Each step opens at its top.
  const scroller = useRef(null);
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [step]);
  const [region] = useState(() => guessRegion());
  const [place, setPlace] = useState(() => {
    const saved = preference || {};
    const hasSaved = Boolean(String(saved.city || "").trim());
    return {
      city: hasSaved ? saved.city : region.city,
      country: hasSaved ? saved.country || "" : region.country,
      calculation_method: validPrayerMethod(saved.calculation_method) ? Number(saved.calculation_method) : (hasSaved ? methodForCountry(saved.country) : region.method),
    };
  });
  const [methodChosen, setMethodChosen] = useState(() => validPrayerMethod(preference?.calculation_method));
  const [editingPlace, setEditingPlace] = useState(() => !region.known && !String(preference?.city || "").trim());
  const [methodOpen, setMethodOpen] = useState(false);
  const [times, setTimes] = useState({ state: "loading", timings: null, timezone: null });
  const [wake, setWake] = useState("before_fajr");
  const [sleepMinutes, setSleepMinutes] = useState(() => (SLEEP_GOALS.includes(Number(preference?.sleep_duration_minutes)) ? Number(preference.sleep_duration_minutes) : 480));
  const [intention, setIntention] = useState(() => INTENTION_KEYS.find((key) => !libraryItemAdded(libraryItem(key), habits)) || "");
  const [reminders, setReminders] = useState(false);
  const [reminderNote, setReminderNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Today's five times for the place shown, from the phone's store or
  // fetched for the month (kept, so the first day opens with them).
  const valid = validQuickStartPlace({ ...place, location_source: "manual" });
  useEffect(() => {
    if (!valid) { setTimes({ state: "unavailable", timings: null, timezone: null }); return undefined; }
    let active = true;
    const request = prayerRequest({ ...(preference || {}), city: place.city.trim(), country: place.country.trim(), calculation_method: place.calculation_method, location_source: "manual", latitude: null, longitude: null });
    const read = () => todayTimes(request, today);
    const kept = read();
    if (kept) { setTimes({ state: "ready", timings: kept.timings, timezone: kept.timezone || null }); return undefined; }
    setTimes((current) => ({ ...current, state: "loading" }));
    const timer = setTimeout(() => {
      refreshMonths(request, today)
        .then(() => { const day = read(); if (active) setTimes(day ? { state: "ready", timings: day.timings, timezone: day.timezone || null } : { state: "unavailable", timings: null, timezone: null }); })
        .catch(() => { if (active) setTimes({ state: "unavailable", timings: null, timezone: null }); });
    }, 600);
    return () => { active = false; clearTimeout(timer); };
  }, [place.city, place.country, place.calculation_method, valid, today]);

  const day = useMemo(() => quickStartDay({ wake, sleepMinutes, timings: times.state === "ready" ? times.timings : {} }), [wake, sleepMinutes, times]);
  const method = prayerMethods.find(([id]) => id === Number(place.calculation_method));
  const setCountry = (country) => setPlace((current) => ({ ...current, country, ...(methodChosen ? {} : { calculation_method: methodForCountry(country) }) }));

  const next = () => {
    if (step === 1 && (!valid || !validPrayerMethod(place.calculation_method))) {
      setEditingPlace(true);
      setError(t("ar", "quickPlaceRequired"));
      return;
    }
    setError("");
    setStep((current) => Math.min(STEPS, current + 1));
  };
  // The adhan reminders: on only with the phone's permission.
  const toggleReminders = async () => {
    setReminderNote("");
    if (reminders) { setReminders(false); return; }
    let state = await notify.permission();
    if (state !== "granted") state = await notify.requestPermission();
    if (state === "granted") setReminders(true);
    else setReminderNote(t("ar", "phonePrayerRemindersDenied"));
  };
  const finish = async () => {
    setSaving(true);
    setError("");
    try {
      const profile = quickStartProfile({ place: { ...place, location_source: "manual", latitude: null, longitude: null }, day, language: "ar", timezone: times.timezone || deviceZone() });
      const item = intention ? libraryItem(intention) : null;
      const newHabits = item && !libraryItemAdded(item, habits) ? [habitFromLibrary(item)] : [];
      await onFinish({ profile, habits: newHabits, reminders });
    } catch {
      setError(t("ar", "fingerprintSaveError"));
      setSaving(false);
    }
  };
  const placeLabel = [place.city, place.country].map((value) => String(value || "").trim()).filter(Boolean).join("، ");

  return (
    <Modal visible animationType="fade" onRequestClose={() => { if (step > 1) setStep(step - 1); }} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
        <Row style={styles.top}>
          <View style={styles.mark}><Sparkles size={22} color={colors.dawnAction} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size="meta" weight={700} color={colors.goldText}>{t("ar", "quickStep", { step, total: STEPS })}</Txt>
            <Txt weight={700} style={styles.title} accessibilityRole="header">{t("ar", `quickTitle_${step}`)}</Txt>
          </View>
          <Pressable onPress={onSkip} accessibilityRole="button" style={styles.skip}>
            <Txt weight={600} color={colors.muted}>{t("ar", "welcomeSkip")}</Txt>
          </Pressable>
        </Row>
        <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[1, 2, 3].map((number) => <View key={number} style={[styles.bar, number <= step && styles.barOn]} />)}
        </View>

        <ScrollView ref={scroller} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Txt color={colors.muted} style={styles.lead}>{t("ar", `quickDescription_${step}`)}</Txt>

          {step === 1 && (
            <View style={styles.card}>
              <Row style={{ gap: 8 }}>
                <MapPin size={18} color={colors.goldText} />
                <View style={[styles.flex, { gap: 0 }]}>
                  <Txt weight={700}>{placeLabel || t("ar", "quickPlaceUnknown")}</Txt>
                  {method && <Txt size="meta" color={colors.muted}>{method[2]}</Txt>}
                </View>
              </Row>
              <Row style={styles.prayers} accessibilityLabel={t("ar", "quickTodayTimes")}>
                {PRAYERS.map((key) => (
                  <View key={key} style={styles.prayer}>
                    <Txt size="meta" align="center" color={colors.muted}>{t("ar", `prayer${key}`)}</Txt>
                    <Num weight={700} align="center" style={styles.prayerTime}>{times.state === "ready" ? parts(times.timings?.[key])[0] : "--:--"}</Num>
                    {times.state === "ready" && <Txt size="meta" align="center" color={colors.muted}>{parts(times.timings?.[key])[1]}</Txt>}
                  </View>
                ))}
              </Row>
              {times.state === "loading" && valid && <Txt size="meta" color={colors.muted} accessibilityLiveRegion="polite">{t("ar", "quickTimesLoading")}</Txt>}
              {times.state === "unavailable" && valid && <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{t("ar", "quickTimesUnavailable")}</Txt>}
              <Button kind="secondary" label={t("ar", "quickChangePlace")} icon={<MapPin size={16} color={colors.indigo} />} onPress={() => setEditingPlace((open) => !open)} />
              {editingPlace && (
                <View style={{ gap: 10 }}>
                  <View style={{ gap: 6 }}>
                    <Txt weight={700} style={styles.label}>{t("ar", "fingerprintCity")}</Txt>
                    <Field value={place.city} onChangeText={(city) => { setPlace((current) => ({ ...current, city })); setError(""); }} placeholder="Cairo" autoCapitalize="words" accessibilityLabel={t("ar", "fingerprintCity")} />
                  </View>
                  <View style={{ gap: 6 }}>
                    <Txt weight={700} style={styles.label}>{t("ar", "fingerprintCountry")}</Txt>
                    <Field value={place.country} onChangeText={(country) => { setCountry(country); setError(""); }} placeholder="Egypt" autoCapitalize="words" accessibilityLabel={t("ar", "fingerprintCountry")} />
                  </View>
                  <Txt size="meta" color={colors.muted}>تُكتب بالإنجليزية كما في الموقع، لأن خدمة المواقيت تبحث بها.</Txt>
                  <View style={{ gap: 6 }}>
                    <Txt weight={700} style={styles.label}>{t("ar", "prayerMethodLabel")}</Txt>
                    <Pressable onPress={() => setMethodOpen(true)} accessibilityRole="button" accessibilityLabel={`${t("ar", "prayerMethodLabel")}: ${method ? method[2] : ""}`} style={styles.select}>
                      <Txt style={styles.flex} numberOfLines={1}>{method ? method[2] : t("ar", "prayerMethodRequired")}</Txt>
                      <ChevronDown size={18} color={colors.muted} />
                    </Pressable>
                  </View>
                </View>
              )}
              <Row style={{ gap: 8 }}>
                <ShieldCheck size={16} color={colors.green} />
                <Txt size="meta" color={colors.muted} style={styles.flex}>{t("ar", "quickTrust")}</Txt>
              </Row>
            </View>
          )}

          {step === 2 && (
            <View style={styles.card}>
              <Row style={{ gap: 8 }}><MoonStar size={18} color={colors.goldText} /><Txt weight={700} style={styles.flex}>{t("ar", "quickWakeTitle")}</Txt></Row>
              <Choices label={t("ar", "quickWakeTitle")} options={WAKE_CHOICES} value={wake} text={(value) => t("ar", `quickWake_${value}`)} onChange={setWake} hideLabel columns={1} />
              <Row style={{ gap: 8 }}><BedDouble size={18} color={colors.goldText} /><Txt weight={700} style={styles.flex}>{t("ar", "welcomeSleepTitle")}</Txt></Row>
              <Choices label={t("ar", "welcomeSleepTitle")} options={SLEEP_GOALS} value={sleepMinutes} text={(value) => t("ar", "welcomeSleepHours", { value: value / 60 })} onChange={setSleepMinutes} hideLabel compact columns={2} />
              <View style={styles.result} accessibilityLiveRegion="polite">
                <Txt weight={600}>
                  {day.fromPrayers
                    ? t("ar", "quickDayResult", { wake: shown(day.sleep_wake_time), bed: shown(day.sleep_start_time), start: shown(day.day_start_time), end: shown(day.day_end_time) })
                    : t("ar", "quickDayFallback", { start: shown(day.day_start_time), end: shown(day.day_end_time) })}
                </Txt>
              </View>
            </View>
          )}

          {step === 3 && (
            <>
              <View style={styles.card}>
                <View style={{ gap: 2 }}>
                  <Txt weight={700}>{t("ar", "quickIntentionTitle")}</Txt>
                  <Txt size="meta" color={colors.muted}>{t("ar", "quickIntentionHint")}</Txt>
                </View>
                <View accessibilityRole="radiogroup" accessibilityLabel={t("ar", "quickIntentionTitle")} style={{ gap: 8 }}>
                  {INTENTION_KEYS.map((key) => {
                    const item = HABIT_LIBRARY.find((entry) => entry.key === key);
                    const added = libraryItemAdded(item, habits);
                    const on = intention === key;
                    const title = localizeTitle(item.title, "ar");
                    const minimum = t("ar", "quickMinimum", { value: item.minimum_amount, unit: t("ar", `habitUnit_${item.unit}`) });
                    return (
                      <Pressable key={key} onPress={() => setIntention(on ? "" : key)} disabled={added} accessibilityRole="radio" accessibilityState={{ checked: on || added, disabled: added }} accessibilityLabel={`${title}، ${minimum}`} style={[styles.intention, (on || added) && styles.intentionOn, added && { opacity: 0.6 }]}>
                        <View style={[styles.flex, { gap: 0 }]}>
                          <Txt weight={700} color={on ? colors.indigo : colors.ink}>{title}</Txt>
                          <Txt size="meta" color={colors.muted}>{minimum}</Txt>
                        </View>
                        {(on || added) && <Check size={18} color={colors.indigo} />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={styles.card}>
                <Row style={{ gap: 12 }}>
                  <BellRing size={18} color={colors.goldText} />
                  <View style={[styles.flex, { gap: 2 }]}>
                    <Txt weight={700}>{t("ar", "prayerRemindersLabel")}</Txt>
                    <Txt size="meta" color={colors.muted}>{t("ar", "quickRemindersHint")}</Txt>
                  </View>
                  <Switch checked={reminders} label={t("ar", "prayerRemindersLabel")} onChange={toggleReminders} />
                </Row>
                {reminderNote ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{reminderNote}</Txt> : null}
              </View>
            </>
          )}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
          <Row style={{ gap: 8 }}>
            {step > 1 && <Button kind="secondary" label={t("ar", "back")} onPress={() => { setError(""); setStep((current) => current - 1); }} disabled={saving} icon={<ArrowRight size={17} color={colors.indigo} />} style={styles.flex} />}
            {step < STEPS
              ? <Button label={t("ar", step === 1 ? "quickConfirmPlace" : "fingerprintContinue")} onPress={next} icon={<ArrowLeft size={17} color={colors.dawnInk} />} style={styles.grow} />
              : <Button label={t("ar", "quickBuildDay")} onPress={finish} busy={saving} icon={<Check size={18} color={colors.dawnInk} />} style={styles.grow} />}
          </Row>
        </View>

        {methodOpen && (
          <Sheet title={t("ar", "prayerMethodLabel")} onClose={() => setMethodOpen(false)}>
            <View>
              {prayerMethods.map(([id, , arabic]) => {
                const on = id === Number(place.calculation_method);
                return (
                  <Pressable key={id} onPress={() => { setMethodChosen(true); setPlace((current) => ({ ...current, calculation_method: id })); setMethodOpen(false); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, on && styles.optionOn]}>
                    <Txt style={styles.flex} weight={on ? 700 : 400} color={on ? colors.indigo : colors.ink}>{arabic}</Txt>
                    {on && <Check size={18} color={colors.indigo} />}
                  </Pressable>
                );
              })}
            </View>
          </Sheet>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flex: 2 },
  screen: { flex: 1, backgroundColor: colors.canvas },
  top: { gap: 12, alignItems: "center", paddingHorizontal: 16 },
  mark: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.dawnInk, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, lineHeight: 28 },
  skip: { minHeight: 48, minWidth: 48, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  progress: { flexDirection: "row-reverse", gap: 6, paddingHorizontal: 16, paddingTop: 12 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.hairline },
  barOn: { backgroundColor: colors.gold },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, gap: 14 },
  lead: { fontSize: 14, lineHeight: 22 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 14, ...shadow },
  label: { fontSize: 15, lineHeight: 23 },
  prayers: { gap: 4, paddingVertical: 4 },
  prayer: { flex: 1, gap: 2, paddingVertical: 8, borderRadius: radius.control, backgroundColor: colors.prayerSoft, alignItems: "center" },
  prayerTime: { fontSize: 14, lineHeight: 20 },
  select: { minHeight: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  result: { padding: 12, borderRadius: radius.control, backgroundColor: colors.goldSoft },
  intention: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  intentionOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  option: { minHeight: 52, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 12, borderRadius: radius.control, gap: 8 },
  optionOn: { backgroundColor: colors.indigoSoft },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline, backgroundColor: colors.canvas },
});
