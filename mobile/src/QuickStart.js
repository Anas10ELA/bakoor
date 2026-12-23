import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HABIT_LIBRARY, SLEEP_GOALS, habitFromLibrary, libraryItem, libraryItemAdded } from "@/lib/habitLibrary";
import { localizeTitle, t } from "@/lib/i18n";
import { amountWithUnit } from "@/lib/unitCount";
import { prayerMethods, validPrayerMethod } from "@/lib/prayerMethods";
import { guessRegion, methodForCountry } from "@/lib/regionDefaults";
import { INTENTION_KEYS, WAKE_CHOICES, parseClock, quickStartDay, quickStartProfile, validQuickStartPlace } from "@/lib/quickStart";
import { prayerRequest } from "@/lib/liveDay";
import { validCoordinates } from "@/lib/geolocation";
import { BedDouble, BellRing, Check, ChevronDown, LocateFixed, MapPin, MoonStar, ShieldCheck, Sparkles } from "./icons";
import { askDeviceLocation, quietDeviceLocation } from "./location";
import { ArrowForward, ArrowBack } from "./directionIcons";
import { Switch } from "./AccountScreen";
import { Choices } from "./FingerprintScreen";
import { refreshMonths, todayTimes } from "./prayerTimes";
import { notify } from "./reminders";
import Sheet from "./Sheet";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";
import { lang, styleSheet, clockText } from "./lang";

// The first run (the website's QuickStart, letter O): three short screens,
// the place and today's prayer times, wake and sleep, one intention, and the
// adhan reminders offered at the end. Everything else keeps its default and
// is refined later in «بصمة يومي». Letter V adds «استخدم موقعي» (the phone's
// approximate location, asked for only on that tap).
const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const STEPS = 3;

function deviceZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}
const shown = (value) => { const minutes = parseClock(value); return minutes === null ? "—" : clockText(minutes); };
// "17:00" → ["5:00", "م"], for the prayer tiles (the number keeps its own order).
const parts = (value) => { const minutes = parseClock(value); return minutes === null ? ["—", ""] : clockText(minutes).split(" "); };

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
    const savedDevice = saved.location_source === "gps" && validCoordinates(saved.latitude, saved.longitude);
    return {
      city: hasSaved ? saved.city : region.city,
      country: hasSaved ? saved.country || "" : region.country,
      calculation_method: validPrayerMethod(saved.calculation_method) ? Number(saved.calculation_method) : (hasSaved ? methodForCountry(saved.country) : region.method),
      location_source: savedDevice ? "gps" : "manual",
      latitude: savedDevice ? Number(saved.latitude) : null,
      longitude: savedDevice ? Number(saved.longitude) : null,
    };
  });
  const usesDevice = place.location_source === "gps";
  const [locating, setLocating] = useState(false);
  const [locationIssue, setLocationIssue] = useState("");
  const takePosition = (position) => setPlace((current) => ({ ...current, location_source: "gps", latitude: position.latitude, longitude: position.longitude }));
  // After the tap: the phone asks its permission; a refusal keeps the city.
  const locateMe = async () => {
    setLocating(true);
    setLocationIssue("");
    setError("");
    try {
      takePosition(await askDeviceLocation());
      setEditingPlace(false);
    } catch (issue) {
      setLocationIssue(`appLocation_${["denied", "off", "timeout"].includes(issue?.message) ? issue.message : "unavailable"}`);
    } finally {
      setLocating(false);
    }
  };
  // Allowed before (another install, the website's rule): used quietly, only
  // when no place is saved yet. Never opens a permission dialog by itself.
  useEffect(() => {
    if (String(preference?.city || "").trim() || usesDevice) return undefined;
    let active = true;
    quietDeviceLocation().then((position) => { if (active && position) takePosition(position); });
    return () => { active = false; };
  }, []);
  const typePlace = (changes) => setPlace((current) => ({ ...current, ...changes, location_source: "manual", latitude: null, longitude: null }));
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
  const valid = validQuickStartPlace(place);
  useEffect(() => {
    if (!valid) { setTimes({ state: "unavailable", timings: null, timezone: null }); return undefined; }
    let active = true;
    const request = prayerRequest({ ...(preference || {}), city: place.city.trim(), country: place.country.trim(), calculation_method: place.calculation_method, location_source: place.location_source, latitude: place.latitude, longitude: place.longitude });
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
  }, [place.city, place.country, place.calculation_method, place.location_source, place.latitude, place.longitude, valid, today]);

  const day = useMemo(() => quickStartDay({ wake, sleepMinutes, timings: times.state === "ready" ? times.timings : {} }), [wake, sleepMinutes, times]);
  const method = prayerMethods.find(([id]) => id === Number(place.calculation_method));
  const setCountry = (country) => typePlace({ country, ...(methodChosen ? {} : { calculation_method: methodForCountry(country) }) });

  const next = () => {
    if (step === 1 && (!valid || !validPrayerMethod(place.calculation_method))) {
      setEditingPlace(true);
      setError(t(lang(), "quickPlaceRequired"));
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
    else setReminderNote(t(lang(), "phonePrayerRemindersDenied"));
  };
  const finish = async () => {
    setSaving(true);
    setError("");
    try {
      const profile = quickStartProfile({ place, day, language: lang(), timezone: times.timezone || deviceZone() });
      const item = intention ? libraryItem(intention) : null;
      const newHabits = item && !libraryItemAdded(item, habits) ? [habitFromLibrary(item)] : [];
      await onFinish({ profile, habits: newHabits, reminders });
    } catch {
      setError(t(lang(), "fingerprintSaveError"));
      setSaving(false);
    }
  };
  const placeLabel = usesDevice ? t(lang(), "appLocationUsing") : [place.city, place.country].map((value) => String(value || "").trim()).filter(Boolean).join(t(lang(), "listComma"));

  return (
    <Modal visible animationType="fade" onRequestClose={() => { if (step > 1) setStep(step - 1); }} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
        <Row style={styles.top}>
          <View style={styles.mark}><Sparkles size={22} color={colors.dawnAction} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), "quickStep", { step, total: STEPS })}</Txt>
            <Txt weight={700} style={styles.title} accessibilityRole="header">{t(lang(), `quickTitle_${step}`)}</Txt>
          </View>
          <Pressable testID="quick-start-skip" onPress={onSkip} accessibilityRole="button" style={styles.skip}>
            <Txt weight={600} color={colors.muted}>{t(lang(), "welcomeSkip")}</Txt>
          </Pressable>
        </Row>
        <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[1, 2, 3].map((number) => <View key={number} style={[styles.bar, number <= step && styles.barOn]} />)}
        </View>

        <ScrollView ref={scroller} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Txt color={colors.muted} style={styles.lead}>{t(lang(), `quickDescription_${step}`)}</Txt>

          {step === 1 && (
            <View style={styles.card}>
              <Row style={{ gap: 8 }}>
                <MapPin size={18} color={colors.goldText} />
                <View style={[styles.flex, { gap: 0 }]}>
                  <Txt weight={700}>{placeLabel || t(lang(), "quickPlaceUnknown")}</Txt>
                  {method && <Txt size="meta" color={colors.muted}>{method[lang() === "en" ? 1 : 2]}</Txt>}
                </View>
              </Row>
              <Row style={styles.prayers} accessibilityLabel={t(lang(), "quickTodayTimes")}>
                {PRAYERS.map((key) => (
                  <View key={key} style={styles.prayer}>
                    <Txt size="meta" align="center" color={colors.muted}>{t(lang(), `prayer${key}`)}</Txt>
                    <Num weight={700} align="center" style={styles.prayerTime}>{times.state === "ready" ? parts(times.timings?.[key])[0] : "--:--"}</Num>
                    {times.state === "ready" && <Txt size="meta" align="center" color={colors.muted}>{parts(times.timings?.[key])[1]}</Txt>}
                  </View>
                ))}
              </Row>
              {times.state === "loading" && valid && <Txt size="meta" color={colors.muted} accessibilityLiveRegion="polite">{t(lang(), "quickTimesLoading")}</Txt>}
              {times.state === "unavailable" && valid && <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{t(lang(), "quickTimesUnavailable")}</Txt>}
              <Button kind="secondary" label={t(lang(), locating ? "appLocationLocating" : usesDevice ? "locationRefresh" : "locationUse")} icon={<LocateFixed size={16} color={colors.indigo} />} onPress={locateMe} busy={locating} />
              {locationIssue ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{t(lang(), locationIssue)}</Txt> : <Txt size="meta" color={colors.muted}>{t(lang(), "appLocationExplain")}</Txt>}
              <Button kind="secondary" label={t(lang(), usesDevice ? "locationManual" : "quickChangePlace")} icon={<MapPin size={16} color={colors.indigo} />} onPress={() => setEditingPlace((open) => !open)} />
              {editingPlace && (
                <View style={{ gap: 10 }}>
                  <View style={{ gap: 6 }}>
                    <Txt weight={700} style={styles.label}>{t(lang(), "fingerprintCity")}</Txt>
                    <Field value={place.city} onChangeText={(city) => { typePlace({ city }); setError(""); }} placeholder="Cairo" autoCapitalize="words" accessibilityLabel={t(lang(), "fingerprintCity")} />
                  </View>
                  <View style={{ gap: 6 }}>
                    <Txt weight={700} style={styles.label}>{t(lang(), "fingerprintCountry")}</Txt>
                    <Field value={place.country} onChangeText={(country) => { setCountry(country); setError(""); }} placeholder="Egypt" autoCapitalize="words" accessibilityLabel={t(lang(), "fingerprintCountry")} />
                  </View>
                  <Txt size="meta" color={colors.muted}>{t(lang(), "appPlaceEnglishHint")}</Txt>
                  <View style={{ gap: 6 }}>
                    <Txt weight={700} style={styles.label}>{t(lang(), "prayerMethodLabel")}</Txt>
                    <Pressable onPress={() => setMethodOpen(true)} accessibilityRole="button" accessibilityLabel={`${t(lang(), "prayerMethodLabel")}: ${method ? method[lang() === "en" ? 1 : 2] : ""}`} style={styles.select}>
                      <Txt style={styles.flex} numberOfLines={1}>{method ? method[lang() === "en" ? 1 : 2] : t(lang(), "prayerMethodRequired")}</Txt>
                      <ChevronDown size={18} color={colors.muted} />
                    </Pressable>
                  </View>
                </View>
              )}
              <Row style={{ gap: 8 }}>
                <ShieldCheck size={16} color={colors.green} />
                <Txt size="meta" color={colors.muted} style={styles.flex}>{t(lang(), "quickTrust")}</Txt>
              </Row>
            </View>
          )}

          {step === 2 && (
            <View style={styles.card}>
              <Row style={{ gap: 8 }}><MoonStar size={18} color={colors.goldText} /><Txt weight={700} style={styles.flex}>{t(lang(), "quickWakeTitle")}</Txt></Row>
              <Choices label={t(lang(), "quickWakeTitle")} options={WAKE_CHOICES} value={wake} text={(value) => t(lang(), `quickWake_${value}`)} onChange={setWake} hideLabel columns={1} />
              <Row style={{ gap: 8 }}><BedDouble size={18} color={colors.goldText} /><Txt weight={700} style={styles.flex}>{t(lang(), "welcomeSleepTitle")}</Txt></Row>
              <Choices label={t(lang(), "welcomeSleepTitle")} options={SLEEP_GOALS} value={sleepMinutes} text={(value) => t(lang(), "welcomeSleepHours", { value: value / 60 })} onChange={setSleepMinutes} hideLabel compact columns={2} />
              <View style={styles.result} accessibilityLiveRegion="polite">
                <Txt weight={600}>
                  {day.fromPrayers
                    ? t(lang(), "quickDayResult", { wake: shown(day.sleep_wake_time), bed: shown(day.sleep_start_time), start: shown(day.day_start_time), end: shown(day.day_end_time) })
                    : t(lang(), "quickDayFallback", { start: shown(day.day_start_time), end: shown(day.day_end_time) })}
                </Txt>
              </View>
            </View>
          )}

          {step === 3 && (
            <>
              <View style={styles.card}>
                <View style={{ gap: 2 }}>
                  <Txt weight={700}>{t(lang(), "quickIntentionTitle")}</Txt>
                  <Txt size="meta" color={colors.muted}>{t(lang(), "quickIntentionHint")}</Txt>
                </View>
                <View accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "quickIntentionTitle")} style={{ gap: 8 }}>
                  {INTENTION_KEYS.map((key) => {
                    const item = HABIT_LIBRARY.find((entry) => entry.key === key);
                    const added = libraryItemAdded(item, habits);
                    const on = intention === key;
                    const title = localizeTitle(item.title, lang());
                    const minimum = t(lang(), "quickMinimumAmount", { amount: amountWithUnit(item.minimum_amount, item.unit, lang()) });
                    return (
                      <Pressable key={key} onPress={() => setIntention(on ? "" : key)} disabled={added} accessibilityRole="radio" accessibilityState={{ checked: on || added, disabled: added }} accessibilityLabel={`${title}${t(lang(), "listComma")}${minimum}`} style={[styles.intention, (on || added) && styles.intentionOn, added && { opacity: 0.6 }]}>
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
                    <Txt weight={700}>{t(lang(), "prayerRemindersLabel")}</Txt>
                    <Txt size="meta" color={colors.muted}>{t(lang(), "quickRemindersHint")}</Txt>
                  </View>
                  <Switch checked={reminders} label={t(lang(), "prayerRemindersLabel")} onChange={toggleReminders} />
                </Row>
                {reminderNote ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{reminderNote}</Txt> : null}
              </View>
            </>
          )}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error ? <Txt size="meta" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt> : null}
          <Row style={{ gap: 8 }}>
            {step > 1 && <Button kind="secondary" label={t(lang(), "back")} onPress={() => { setError(""); setStep((current) => current - 1); }} disabled={saving} icon={<ArrowBack size={17} color={colors.indigo} />} style={styles.flex} />}
            {step < STEPS
              ? <Button label={t(lang(), step === 1 ? "quickConfirmPlace" : "fingerprintContinue")} onPress={next} icon={<ArrowForward size={17} color={colors.dawnInk} />} style={styles.grow} />
              : <Button label={t(lang(), "quickBuildDay")} onPress={finish} busy={saving} icon={<Check size={18} color={colors.dawnInk} />} style={styles.grow} />}
          </Row>
        </View>

        {methodOpen && (
          <Sheet title={t(lang(), "prayerMethodLabel")} onClose={() => setMethodOpen(false)}>
            <View>
              {prayerMethods.map(([id, english, arabic]) => {
                const on = id === Number(place.calculation_method);
                return (
                  <Pressable key={id} onPress={() => { setMethodChosen(true); setPlace((current) => ({ ...current, calculation_method: id })); setMethodOpen(false); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, on && styles.optionOn]}>
                    <Txt style={styles.flex} weight={on ? 700 : 400} color={on ? colors.indigo : colors.ink}>{lang() === "en" ? english : arabic}</Txt>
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

const styles = styleSheet(() => ({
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
}));
