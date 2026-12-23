import { useEffect, useState } from "react";
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { t } from "@/lib/i18n";
import { buildHabits } from "@/lib/habitKinds";
import { prayerMinutes } from "@/lib/dayClock";
import { PRAYER_LEADS } from "@/lib/reminders";
import { FAJR_ALARM_LEADS } from "@/lib/fajrAlarm";
import { eveningSetting } from "@/lib/reminderPlan";
import { prayerMethods } from "@/lib/prayerMethods";
import { prayerRequest } from "@/lib/liveDay";
import { JUMUAH_LEADS, OFFSET_LIMIT, OFFSET_PRAYERS, hasOffsets, normalizeRules } from "@/lib/prayerRules";
import { greetingKey, profileName, profileStats } from "@/lib/profile";
import { weekDatesEndingOn, weeklyStats } from "@/lib/habitStats";
import { exportFileName, exportRecordCount } from "@/lib/accountExport";
import { SITE_ORIGIN } from "@/lib/weekRoutine";
import { BedDouble, BellOff, BellRing, CalendarDays, Check, ChevronDown, Download, Fingerprint, Languages, LifeBuoy, LocateFixed, LogOut, MapPin, MessageSquareText, Minus, MoonStar, Palette, Pencil, Plus, RefreshCw, RotateCcw, ShieldCheck, SlidersHorizontal, Timer, Trash2, UserRound } from "./icons";
import { ChevronForward } from "./directionIcons";
import { feedback, feedbackSettings, saveFeedbackSettings } from "./feedback";
import { notify, readInputs, reminderSettings, saveReminderSettings, syncReminders } from "./reminders";
import { alarmSupported, fajrAlarmSetting, nextFajrAlarmText, saveFajrAlarmSetting } from "./alarm";
import { liveSetting, liveSupported, saveLiveSetting } from "./live";
import { openQuietAccess, quietAccess, quietSetting, quietSupported, saveQuietSetting } from "./focusQuiet";
import { askCalendarAccess, calendarAccess, calendarSetting, calendarSupported, openPhoneSettings, saveCalendarSetting } from "./phoneCalendar";
import { clearRejected, deleteAccount, exportAccount, habitWeek, savePreference, sendFeedback, syncNow, syncStatus, useSyncStatus } from "./backend";
import { saveJson } from "./exportFile";
import { askDeviceLocation } from "./location";
import { DeleteAccountSheet, FeedbackSheet } from "./SupportSheets";
import { Avatar, ProfileSheet } from "./Profile";
import Sheet from "./Sheet";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";
import { THEMES } from "@/lib/themeChoice";
import { setThemeChoice, themeChoice } from "./appearance";
import { lang, setLang, styleSheet, clockText } from "./lang";

// «حسابي» (the website's SettingsView): the person, then the prayer settings
// the day is built on, each saved to the account (UserPreference) the moment
// it changes, like the website: place, calculation method, Asr school, the
// high-latitude rule, the mosque's minutes, Friday and Ramadan.
export default function AccountScreen({ user, preference, timings = null, today, schedule = null, completedIds = new Set(), onSaved, onSignOut, onSignInAgain = () => {}, onLiveChange = () => {}, onSleep = null, onFingerprint = null, bottomInset }) {
  const current = prayerRequest(preference);
  const rules = normalizeRules(preference?.prayer_rules);
  const [editingPlace, setEditingPlace] = useState(false);
  // Signing out forgets what this phone has not sent (letter U): try to send
  // it first, and ask before letting it go.
  const [unsent, setUnsent] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const signOutSafely = async () => {
    if (user.demo || !syncStatus().pending) { onSignOut(); return; }
    setLeaving(true);
    const status = await syncNow().catch(() => syncStatus());
    setLeaving(false);
    if (status.pending) setUnsent(status.pending);
    else onSignOut();
  };
  const [city, setCity] = useState(preference?.city || current.city);
  const [country, setCountry] = useState(preference?.country || current.country);
  const [sheet, setSheet] = useState(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  // «بياناتك» and «الدعم والخصوصية» (letter R).
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState(null);
  const [support, setSupport] = useState(null); // "note" | "delete"
  // The file, saved where the person picks; → { ok, text } (text "" when the picker was closed).
  const runExport = async () => {
    try {
      const document = await exportAccount(user);
      const saved = await saveJson(document, exportFileName(new Date(), Boolean(user.demo)));
      if (!saved) return { ok: true, text: "" };
      return { ok: true, text: t(lang(), Platform.OS === "web" ? "exportDone" : "exportSaved", { count: exportRecordCount(document) }) };
    } catch (issue) {
      return { ok: false, text: t(lang(), issue?.code === "OFFLINE" ? "exportOffline" : "exportFailed") };
    }
  };
  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    setExportResult(null);
    const result = await runExport();
    setExportResult(result.text ? result : null);
    setExporting(false);
  };
  // «الاهتزاز عند الإنجاز»: on this phone only, on by default (the website's setting).
  const [haptics, setHaptics] = useState(() => feedbackSettings().haptics);
  const toggleHaptics = () => {
    const next = !haptics;
    saveFeedbackSettings({ ...feedbackSettings(), haptics: next });
    setHaptics(next);
    if (next) feedback("success");
  };

  // «التذكيرات» (letter I): the adhan and its lead are this phone's; the
  // evening reminder is the account's, like the website. The permission is
  // read again whenever Bakoor comes back from the phone's settings.
  const [reminders, setReminders] = useState(reminderSettings);
  const [permission, setPermission] = useState("undetermined");
  const [exact, setExact] = useState(true);
  // «عدم الإزعاج أثناء التركيز» (letter Y): this phone's setting, and
  // Android's own access, read again on coming back from its settings.
  const [quietWanted, setQuietWanted] = useState(quietSetting);
  const [quietAllowed, setQuietAllowed] = useState(quietAccess);
  // «مواعيد تقويم الهاتف» (letter Y): this phone's setting, and Android's
  // permission to read the calendar, read again on coming back.
  const [calendarWanted, setCalendarWanted] = useState(calendarSetting);
  const [calendarAllowed, setCalendarAllowed] = useState(null);
  useEffect(() => {
    const read = () => { notify.permission().then(setPermission); notify.exactAlarm().then(setExact); setQuietAllowed(quietAccess()); calendarAccess().then(setCalendarAllowed); };
    read();
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") read(); });
    return () => subscription.remove();
  }, []);
  const evening = eveningSetting(preference);
  const isha = timings ? prayerMinutes(timings).Isha : null;
  const askPermission = async () => {
    let state = await notify.permission();
    if (state !== "granted") state = await notify.requestPermission();
    setPermission(state);
    return state === "granted";
  };
  const changeReminders = (changes) => {
    saveReminderSettings(changes);
    setReminders(reminderSettings());
    syncReminders().catch(() => {});
  };
  // Each switch acts on what it shows: on only with the permission granted.
  const prayersOn = reminders.prayers && permission === "granted";
  const togglePrayers = async () => {
    if (prayersOn) {
      changeReminders({ prayers: false });
      setNote({ text: t(lang(), "prayerRemindersDisabled"), section: "reminders" });
      return;
    }
    if (!(await askPermission())) { setNote({ text: t(lang(), "phonePrayerRemindersDenied"), error: true, section: "reminders" }); return; }
    changeReminders({ prayers: true });
    feedback("success");
    setNote({ text: t(lang(), "phonePrayerRemindersEnabled"), section: "reminders" });
  };
  const toggleEvening = async () => {
    const next = !evening.enabled;
    if (next) await askPermission();
    save({ evening_planning_enabled: next }, t(lang(), next ? "reminderEnabled" : "reminderDisabled"), "reminders");
  };
  // «العدّ التنازلي في شريط الإشعارات» (letter J): this phone's setting.
  const [live, setLive] = useState(liveSetting);
  const liveOn = live && permission === "granted";
  const toggleLive = async () => {
    const next = !liveOn;
    if (next && !(await askPermission())) { setNote({ text: t(lang(), "phonePrayerRemindersDenied"), error: true, section: "reminders" }); return; }
    saveLiveSetting(next);
    setLive(next);
    onLiveChange();
  };
  const quietOn = quietWanted && quietAllowed;
  const toggleQuiet = () => {
    const next = !quietOn;
    saveQuietSetting(next);
    setQuietWanted(next);
    if (next && !quietAccess()) {
      openQuietAccess();
      setNote({ text: t(lang(), "focusQuietNeedsAccess"), section: "reminders" });
    }
  };
  const calendarOn = calendarWanted && calendarAllowed === true;
  // The phone's own dialog only after the person turns it on.
  const toggleCalendar = async () => {
    if (calendarOn) {
      saveCalendarSetting(false);
      setCalendarWanted(false);
      return;
    }
    const allowed = await askCalendarAccess();
    setCalendarAllowed(allowed);
    saveCalendarSetting(true);
    setCalendarWanted(true);
  };
  // «منبّه الفجر» (letter L): this phone's setting, off until turned on.
  const [alarm, setAlarm] = useState(fajrAlarmSetting);
  const alarmOn = alarm.on && permission === "granted";
  const changeAlarm = (changes) => {
    saveFajrAlarmSetting(changes);
    setAlarm(fajrAlarmSetting());
    syncReminders().catch(() => {});
  };
  const toggleAlarm = async () => {
    if (alarmOn) {
      changeAlarm({ on: false });
      setNote({ text: t(lang(), "fajrAlarmDisabled"), section: "reminders" });
      return;
    }
    if (!(await askPermission())) { setNote({ text: t(lang(), "phonePrayerRemindersDenied"), error: true, section: "reminders" }); return; }
    changeAlarm({ on: true });
    feedback("success");
    setNote({ text: t(lang(), "fajrAlarmEnabled"), section: "reminders" });
  };
  const nextAlarm = alarmOn ? nextFajrAlarmText(readInputs()) : null;
  const allowExact = async () => {
    const granted = await notify.requestExactAlarm();
    setExact(granted);
    if (granted) syncReminders({ force: true }).catch(() => {});
  };
  const method = prayerMethods.find(([id]) => id === current.method);
  // The phone's location (letter V): its rounded coordinates, kept left to right.
  const usesDevice = preference?.location_source === "gps" && current.latitude !== null && current.longitude !== null;
  const place = usesDevice
    ? `${t(lang(), "appLocationUsing")} · \u2066${current.latitude.toFixed(2)}, ${current.longitude.toFixed(2)}\u2069`
    : [preference?.city || current.city, preference?.country || current.country].filter(Boolean).join(t(lang(), "listComma")) || t(lang(), "settingsLocationMissing");
  const name = user.name || preference?.display_name || t(lang(), "appFriendName");
  // The card (letter O): the chosen name and picture, then today's prayers,
  // the week's habits and the days with Bakoor (the website's profile card).
  const shownName = profileName({ preference, user, isDemo: Boolean(user.demo), guest: t(lang(), "profileGuest") });
  const [profileOpen, setProfileOpen] = useState(false);
  const [week, setWeek] = useState(null);
  useEffect(() => {
    let active = true;
    const dates = weekDatesEndingOn(today);
    habitWeek(dates).then(({ habits, logs }) => { if (active) setWeek(weeklyStats(buildHabits(habits), logs, today)); }).catch(() => {});
    return () => { active = false; };
  }, [today]);
  const createdDate = user.$createdAt || user.created_date || null;
  const stats = profileStats({ schedule, completedIds, week, createdDate });
  const greeting = t(lang(), greetingKey({ createdDate, seenBefore: true }));
  const saveProfile = async (changes) => {
    const saved = await savePreference(user, preference, preference ? changes : { ...changes, language: lang() });
    onSaved(saved);
  };
  const fingerprintHint = preference?.onboarding_complete && preference?.planning_style
    ? [t(lang(), `commitment_${preference.commitment_type || "none"}`), t(lang(), `planningStyle_${preference.planning_style}`), `${clockText(timeMinute(preference.day_start_time || "04:00"))} – ${clockText(timeMinute(preference.day_end_time || "23:00"))}`].join(" · ")
    : t(lang(), "fingerprintDescription");

  // One change, saved at once; a new settings record also needs the name.
  const save = async (changes, done = t(lang(), "appSaved"), section = "prayer") => {
    setSaving(true);
    setNote(null);
    try {
      const saved = await savePreference(user, preference, preference ? changes : { ...changes, display_name: name, language: lang() });
      setNote({ text: done, section });
      onSaved(saved);
      return true;
    } catch {
      setNote({ text: t(lang(), "appSaveFailed"), error: true, section });
      return false;
    } finally {
      setSaving(false);
    }
  };
  const saveRules = (next) => save({ prayer_rules: normalizeRules(next) });

  // Asked only now, after the tap; a refusal keeps the typed city.
  const [locating, setLocating] = useState(false);
  const locateMe = async () => {
    setLocating(true);
    setNote(null);
    try {
      const position = await askDeviceLocation();
      if (await save({ location_source: "gps", latitude: position.latitude, longitude: position.longitude }, t(lang(), "appLocationSaved"))) setEditingPlace(false);
    } catch (issue) {
      const code = ["denied", "off", "timeout"].includes(issue?.message) ? issue.message : "unavailable";
      setNote({ text: t(lang(), `appLocation_${code}`), error: true, section: "prayer" });
    } finally {
      setLocating(false);
    }
  };

  const savePlace = async () => {
    if (!city.trim() || !country.trim()) { setNote({ text: t(lang(), "appPlaceMissing"), error: true }); return; }
    if (await save({ city: city.trim(), country: country.trim(), location_source: "manual" })) setEditingPlace(false);
  };

  const offsetsHint = hasOffsets(rules)
    ? OFFSET_PRAYERS.filter((key) => rules.offsets[key]).map((key) => `${t(lang(), `prayer${key}`)} ${rules.offsets[key] > 0 ? "+" : ""}${rules.offsets[key]}`).join(" · ")
    : t(lang(), "offsetsNone");
  const jumuahHint = rules.jumuah.enabled
    ? t(lang(), rules.jumuah.lead ? "jumuahHintLead" : "jumuahHintAdhan", { lead: rules.jumuah.lead })
    : t(lang(), "jumuahHintOff");
  const latitude = current.latitudeAdjustment === null ? 3 : current.latitudeAdjustment;

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { gap: 16 }]}>
          <Row style={{ gap: 16 }}>
            <Avatar avatarKey={preference?.avatar_key} name={shownName} size={64} />
            <View style={[styles.flex, { gap: 2 }]}>
              <Txt size="meta" weight={700} color={colors.muted}>{greeting}</Txt>
              <Txt weight={700} style={styles.name} numberOfLines={1}>{shownName}</Txt>
              <Row style={{ gap: 4 }}>
                <MapPin size={14} color={colors.muted} />
                <Txt size="meta" color={colors.muted} style={styles.flex} numberOfLines={2}>{`${place}${method ? ` · ${method[lang() === "en" ? 1 : 2]}` : ""}`}</Txt>
              </Row>
            </View>
            <Pressable onPress={() => setProfileOpen(true)} accessibilityRole="button" accessibilityLabel={t(lang(), "profileEdit")} style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
              <Pencil size={20} color={colors.ink} />
            </Pressable>
          </Row>
          {(stats.prayersDone !== null || stats.habitRate !== null || stats.days !== null) && (
            <Row style={styles.stats}>
              {stats.prayersDone !== null && <Stat label={t(lang(), "profilePrayersToday")} value={`${stats.prayersDone}/${stats.prayersTotal}`} />}
              {stats.habitRate !== null && <Stat label={t(lang(), "profileHabitsWeek")} value={`${stats.habitRate}%`} />}
              {stats.days !== null && <Stat label={t(lang(), "profileDays")} value={String(stats.days)} />}
            </Row>
          )}
        </View>

        {(onSleep || onFingerprint) && (
          <Section Icon={CalendarDays} title={t(lang(), "settingsYourDay")}>
            {onFingerprint && (
              <SettingRow label={t(lang(), "navFingerprint")} hint={fingerprintHint} first>
                <Secondary label={t(lang(), preference?.onboarding_complete && preference?.planning_style ? "settingsChange" : "fingerprintTitle")} icon={<Fingerprint size={16} color={colors.ink} />} onPress={onFingerprint} />
              </SettingRow>
            )}
            {onSleep && <SettingRow
              label={t(lang(), "navSleep")}
              hint={preference?.sleep_start_time && preference?.sleep_wake_time ? t(lang(), "settingsSleepSaved", { bed: clockText(timeMinute(preference.sleep_start_time)), wake: clockText(timeMinute(preference.sleep_wake_time)) }) : t(lang(), "settingsSleepHint")}
              first={!onFingerprint}
            >
              <Secondary label={t(lang(), "settingsSleepOpen")} icon={<BedDouble size={16} color={colors.ink} />} onPress={onSleep} />
            </SettingRow>}
          </Section>
        )}

        <Section Icon={MapPin} title={t(lang(), "settingsPrayer")}>
          <SettingRow label={t(lang(), "settingsLocation")} hint={place} first>
            {editingPlace ? (
              <View style={{ gap: 8 }}>
                <Field value={city} onChangeText={setCity} placeholder={t(lang(), "appCityPlaceholder")} autoCapitalize="words" />
                <Field value={country} onChangeText={setCountry} placeholder={t(lang(), "appCountryPlaceholder")} autoCapitalize="words" />
                <Txt size="meta" color={colors.muted}>{t(lang(), "appPlaceEnglishHint")}</Txt>
                <Row style={{ gap: 8 }}>
                  <Button label={t(lang(), "profileSave")} onPress={savePlace} busy={saving} style={styles.flex} />
                  <Button kind="secondary" label={t(lang(), "appCancel")} onPress={() => { setEditingPlace(false); setCity(preference?.city || current.city); setCountry(preference?.country || current.country); }} style={styles.flex} />
                </Row>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Secondary label={t(lang(), locating ? "appLocationLocating" : usesDevice ? "locationRefresh" : "locationUse")} icon={<LocateFixed size={16} color={colors.ink} />} onPress={locateMe} disabled={locating} />
                <Secondary label={t(lang(), usesDevice ? "locationManual" : "settingsEditLocation")} icon={<MapPin size={16} color={colors.ink} />} onPress={() => setEditingPlace(true)} />
                <Txt size="meta" color={colors.muted}>{t(lang(), "appLocationExplain")}</Txt>
              </View>
            )}
          </SettingRow>

          <SettingRow label={t(lang(), "prayerMethodLabel")} hint={method ? method[lang() === "en" ? 1 : 2] : t(lang(), "prayerMethodRequired")}>
            <Secondary label={t(lang(), "settingsChange")} onPress={() => setSheet("method")} />
          </SettingRow>

          <SettingRow label={t(lang(), "asrSchoolLabel")} hint={t(lang(), "asrSchoolHint")}>
            <Select value={t(lang(), `asrSchool_${current.asrSchool === 1 ? 1 : 0}`)} label={t(lang(), "asrSchoolLabel")} onPress={() => setSheet("asr")} />
          </SettingRow>

          <SettingRow label={t(lang(), "latitudeRuleLabel")} hint={t(lang(), "latitudeRuleHint")}>
            <Select value={t(lang(), latitude === 3 ? "latitudeRule_default" : `latitudeRule_${latitude}`)} label={t(lang(), "latitudeRuleLabel")} onPress={() => setSheet("latitude")} />
          </SettingRow>

          <SettingRow label={t(lang(), "offsetsLabel")} hint={offsetsHint}>
            <Secondary label={t(lang(), "settingsChange")} onPress={() => setSheet("offsets")} />
          </SettingRow>

          <SettingRow label={t(lang(), "jumuahLabel")} hint={jumuahHint} inline>
            <Switch checked={rules.jumuah.enabled} label={t(lang(), "jumuahLabel")} disabled={saving} onChange={() => saveRules({ ...rules, jumuah: { ...rules.jumuah, enabled: !rules.jumuah.enabled } })} />
          </SettingRow>
          {rules.jumuah.enabled && (
            <SettingRow label={t(lang(), "jumuahLeadLabel")}>
              <Select value={rules.jumuah.lead ? t(lang(), "jumuahLeadMinutes", { lead: rules.jumuah.lead }) : t(lang(), "jumuahLeadAtAdhan")} label={t(lang(), "jumuahLeadLabel")} onPress={() => setSheet("jumuah")} />
            </SettingRow>
          )}

          <SettingRow label={t(lang(), "ramadanLabel")} hint={t(lang(), "ramadanHint")}>
            <Select value={t(lang(), rules.ramadan === "off" ? "ramadanOff" : "ramadanAuto")} label={t(lang(), "ramadanLabel")} onPress={() => setSheet("ramadan")} />
          </SettingRow>
          {note && note.section !== "reminders" && <Txt size="meta" color={note.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{note.text}</Txt>}
        </Section>

        <Section Icon={BellRing} title={t(lang(), "settingsReminders")}>
          <SettingRow
            label={t(lang(), "prayerRemindersLabel")}
            hint={t(lang(), permission === "denied" ? "phonePrayerRemindersBlocked" : reminders.prayers && permission === "granted" ? "phonePrayerRemindersOn" : "prayerRemindersOff")}
            first
            inline
          >
            <Switch checked={prayersOn} label={t(lang(), "prayerRemindersLabel")} onChange={togglePrayers} />
          </SettingRow>
          {permission === "denied" && (
            <View style={{ paddingBottom: 12 }}>
              <Secondary label={t(lang(), "phoneOpenSettings")} icon={<SlidersHorizontal size={16} color={colors.ink} />} onPress={notify.openSettings} />
            </View>
          )}
          {reminders.prayers && permission === "granted" && (
            <SettingRow label={t(lang(), "prayerLeadLabel")} hint={t(lang(), "prayerLeadHint")}>
              <Select value={reminders.lead ? t(lang(), "prayerLeadMinutes", { minutes: reminders.lead }) : t(lang(), "prayerLeadAtAdhan")} label={t(lang(), "prayerLeadLabel")} onPress={() => setSheet("lead")} />
            </SettingRow>
          )}
          {alarmSupported && (
            <SettingRow label={t(lang(), "fajrAlarmLabel")} hint={t(lang(), "fajrAlarmHint")} inline>
              <Switch checked={alarmOn} label={t(lang(), "fajrAlarmLabel")} onChange={toggleAlarm} />
            </SettingRow>
          )}
          {alarmSupported && alarmOn && (
            <SettingRow label={t(lang(), "fajrAlarmLeadLabel")} hint={nextAlarm}>
              <Select value={alarm.lead ? t(lang(), "fajrAlarmBefore", { minutes: alarm.lead }) : t(lang(), "fajrAlarmAtAdhan")} label={t(lang(), "fajrAlarmLeadLabel")} onPress={() => setSheet("alarmLead")} />
            </SettingRow>
          )}
          {(prayersOn || alarmOn) && !exact && (
            <SettingRow label={t(lang(), "exactAlarmLabel")} hint={t(lang(), "exactAlarmHint")}>
              <Secondary label={t(lang(), "exactAlarmAllow")} icon={<Timer size={16} color={colors.ink} />} onPress={allowExact} />
            </SettingRow>
          )}
          {liveSupported && (
            <SettingRow label={t(lang(), "liveLabel")} hint={t(lang(), "liveHint")} inline>
              <Switch checked={liveOn} label={t(lang(), "liveLabel")} onChange={toggleLive} />
            </SettingRow>
          )}
          {quietSupported && (
            <SettingRow label={t(lang(), "focusQuietLabel")} hint={t(lang(), "focusQuietHint")} inline>
              <Switch checked={quietOn} label={t(lang(), "focusQuietLabel")} onChange={toggleQuiet} />
            </SettingRow>
          )}
          {quietSupported && quietWanted && !quietAllowed && (
            <View style={{ paddingBottom: 12 }}>
              <Secondary label={t(lang(), "focusQuietAllow")} icon={<BellOff size={16} color={colors.ink} />} onPress={openQuietAccess} />
            </View>
          )}
          {calendarSupported && (
            <SettingRow label={t(lang(), "phoneCalendarLabel")} hint={t(lang(), "phoneCalendarHint")} inline>
              <Switch checked={calendarOn} label={t(lang(), "phoneCalendarLabel")} onChange={toggleCalendar} />
            </SettingRow>
          )}
          {calendarSupported && calendarWanted && calendarAllowed === false && (
            <View style={{ paddingBottom: 12, gap: 8 }}>
              <Txt size="meta" color={colors.muted}>{t(lang(), "phoneCalendarDenied")}</Txt>
              <Secondary label={t(lang(), "phoneCalendarSettings")} icon={<CalendarDays size={16} color={colors.ink} />} onPress={openPhoneSettings} />
            </View>
          )}
          <SettingRow label={t(lang(), "eveningReminder")} hint={isha !== null ? t(lang(), "afterIshaAt", { time: clockText(isha + evening.offset) }) : null} inline>
            <Switch checked={evening.enabled} label={t(lang(), "eveningReminder")} disabled={saving} onChange={toggleEvening} />
          </SettingRow>
          <SettingRow label={t(lang(), "feedbackHaptics")} hint={t(lang(), "feedbackHapticsHint")} inline>
            <Switch checked={haptics} label={t(lang(), "feedbackHaptics")} onChange={toggleHaptics} />
          </SettingRow>
          {note?.section === "reminders" && <Txt size="meta" color={note.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{note.text}</Txt>}
          <Row style={styles.scope}>
            <MoonStar size={15} color={colors.muted} />
            <Txt size="meta" color={colors.muted} style={styles.flex}>{t(lang(), "phoneRemindersScope")}</Txt>
          </Row>
        </Section>

        {/* Letters S and T: the app's language and its day or night theme, both kept on this phone (as the website keeps them in the browser). */}
        <Section Icon={Palette} title={t(lang(), "settingsAppearance")}>
          <SettingRow label={t(lang(), "settingsLanguage")} first>
            <Segment
              label={t(lang(), "settingsLanguage")}
              options={[["ar", t(lang(), "languageArabic")], ["en", t(lang(), "languageEnglish")]]}
              value={lang()}
              onPick={setLang}
            />
          </SettingRow>
          <SettingRow label={t(lang(), "settingsTheme")} hint={["auto", "system"].includes(themeChoice()) ? t(lang(), `settingsThemeHint_${themeChoice()}`) : ""}>
            <Select value={t(lang(), `settingsTheme_${themeChoice()}`)} label={t(lang(), "settingsTheme")} onPress={() => setSheet("theme")} />
          </SettingRow>
        </Section>

        <Section Icon={ShieldCheck} title={t(lang(), "exportTitle")}>
          <View style={styles.row}>
            <Txt color={colors.muted} style={styles.rowHint}>{t(lang(), "exportDescription")}</Txt>
            <Secondary label={t(lang(), exporting ? "exportWorking" : "exportButton")} icon={<Download size={16} color={colors.ink} />} onPress={exportData} />
            {exportResult ? <Txt size="meta" color={exportResult.ok ? colors.muted : colors.coral} accessibilityLiveRegion="polite">{exportResult.text}</Txt> : null}
          </View>
        </Section>

        <Section Icon={LifeBuoy} title={t(lang(), "settingsSupport")}>
          <LinkRow Icon={MessageSquareText} title={t(lang(), "noteOpen")} hint={t(lang(), "noteOpenHint")} onPress={() => setSupport("note")} first />
          <LinkRow Icon={ShieldCheck} title={t(lang(), "privacyOpen")} hint={t(lang(), "privacyOpenHint")} onPress={() => Linking.openURL(`${SITE_ORIGIN}/privacy.html`)} />
        </Section>

        <Section Icon={UserRound} title={t(lang(), "settingsAccount")}>
          {user.demo ? (
            // The demo (letter Q): nothing leaves this phone; leaving keeps it for the account made next.
            <SettingRow label={t(lang(), "demoAccountLabel")} hint={t(lang(), "demoBanner")} first>
              <Secondary label={t(lang(), "createAccount")} icon={<UserRound size={16} color={colors.ink} />} onPress={onSignOut} />
            </SettingRow>
          ) : (
            <>
              <SettingRow label={t(lang(), "settingsSignedInAs")} hint={user.email} first>
                <Secondary label={t(lang(), leaving ? "syncing" : "logout")} icon={<LogOut size={16} color={colors.ink} />} onPress={signOutSafely} disabled={leaving} />
              </SettingRow>
              <SyncRow onSignInAgain={onSignInAgain} />
              {/* Google Play asks for a way to ask for deletion inside the app. */}
              <LinkRow Icon={Trash2} title={t(lang(), "deleteOpen")} hint={t(lang(), "deleteOpenHint")} onPress={() => setSupport("delete")} tone={colors.coral} />
            </>
          )}
        </Section>
      </ScrollView>

      {sheet === "method" && (
        <ChoiceSheet
          title={t(lang(), "prayerMethodLabel")}
          options={prayerMethods.map(([id, english, arabic]) => [id, lang() === "en" ? english : arabic])}
          value={current.method}
          onPick={(id) => save({ calculation_method: id })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "theme" && (
        <ChoiceSheet title={t(lang(), "settingsTheme")} options={THEMES.map((value) => [value, t(lang(), `settingsTheme_${value}`)])} value={themeChoice()} onPick={setThemeChoice} onClose={() => setSheet(null)} />
      )}
      {sheet === "asr" && (
        <ChoiceSheet title={t(lang(), "asrSchoolLabel")} options={[[0, t(lang(), "asrSchool_0")], [1, t(lang(), "asrSchool_1")]]} value={current.asrSchool === 1 ? 1 : 0} onPick={(school) => save({ asr_school: school })} onClose={() => setSheet(null)} />
      )}
      {sheet === "latitude" && (
        <ChoiceSheet
          title={t(lang(), "latitudeRuleLabel")}
          options={[[3, t(lang(), "latitudeRule_default")], ...[1, 2, 0].map((rule) => [rule, t(lang(), `latitudeRule_${rule}`)])]}
          value={latitude}
          onPick={(rule) => save({ latitude_adjustment_method: rule })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "jumuah" && (
        <ChoiceSheet
          title={t(lang(), "jumuahLeadLabel")}
          options={JUMUAH_LEADS.map((lead) => [lead, lead ? t(lang(), "jumuahLeadMinutes", { lead }) : t(lang(), "jumuahLeadAtAdhan")])}
          value={rules.jumuah.lead}
          onPick={(lead) => saveRules({ ...rules, jumuah: { ...rules.jumuah, lead } })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "ramadan" && (
        <ChoiceSheet title={t(lang(), "ramadanLabel")} options={[["auto", t(lang(), "ramadanAuto")], ["off", t(lang(), "ramadanOff")]]} value={rules.ramadan} onPick={(ramadan) => saveRules({ ...rules, ramadan })} onClose={() => setSheet(null)} />
      )}
      {sheet === "lead" && (
        <ChoiceSheet
          title={t(lang(), "prayerLeadLabel")}
          options={PRAYER_LEADS.map((minutes) => [minutes, minutes ? t(lang(), "prayerLeadMinutes", { minutes }) : t(lang(), "prayerLeadAtAdhan")])}
          value={reminders.lead}
          onPick={(lead) => changeReminders({ lead })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "alarmLead" && (
        <ChoiceSheet
          title={t(lang(), "fajrAlarmLeadLabel")}
          options={FAJR_ALARM_LEADS.map((minutes) => [minutes, minutes ? t(lang(), "fajrAlarmBefore", { minutes }) : t(lang(), "fajrAlarmAtAdhan")])}
          value={alarm.lead}
          onPick={(lead) => changeAlarm({ lead })}
          onClose={() => setSheet(null)}
        />
      )}
      {unsent > 0 && (
        <Sheet title={t(lang(), "signOutPendingTitle")} lead={t(lang(), "signOutPendingBody", { count: unsent })} onClose={() => setUnsent(0)}>
          <View style={styles.sheetActions}>
            <Button label={t(lang(), "signOutStay")} onPress={() => setUnsent(0)} />
            <Button kind="secondary" label={t(lang(), "signOutDiscard")} onPress={() => { setUnsent(0); onSignOut(); }} />
          </View>
        </Sheet>
      )}
      {support === "note" && <FeedbackSheet isDemo={Boolean(user.demo)} onSend={(record) => sendFeedback(user, record)} onCreateAccount={() => { setSupport(null); onSignOut(); }} onClose={() => setSupport(null)} />}
      {support === "delete" && <DeleteAccountSheet onDelete={() => deleteAccount(user)} onSend={(record) => sendFeedback(user, record)} onExport={async () => (await runExport()).text} onSignOut={() => { setSupport(null); onSignOut(); }} onClose={() => setSupport(null)} />}
      {profileOpen && <ProfileSheet name={shownName === t(lang(), "profileGuest") ? "" : shownName} avatarKey={preference?.avatar_key} onSave={saveProfile} onClose={() => setProfileOpen(false)} />}
      {sheet === "offsets" && <OffsetsSheet offsets={rules.offsets} onSave={(offsets) => saveRules({ ...rules, offsets })} onClose={() => setSheet(null)} />}
    </View>
  );
}

const timeMinute = (value) => { const [hours, minutes] = String(value).split(":").map(Number); return hours * 60 + minutes; };

function Stat({ label, value }) {
  return (
    <View style={styles.stat}>
      <Txt size="meta" align="center" color={colors.muted}>{label}</Txt>
      <Num weight={700} align="center" style={styles.statValue}>{value}</Num>
    </View>
  );
}

function Section({ Icon, title, children }) {
  return (
    <View style={styles.card}>
      <Row style={styles.sectionHead}>
        <View style={styles.sectionIcon}><Icon size={18} color={colors.gold} /></View>
        <Txt weight={700}>{title}</Txt>
      </Row>
      {children}
    </View>
  );
}

// A label with its explanation, and the control under it (or beside it,
// for a switch), as in the website's settings rows.
function SettingRow({ label, hint, children, first = false, inline = false }) {
  return (
    <View style={[styles.row, !first && styles.rowLine, inline && styles.rowInline]}>
      <View style={[{ gap: 2 }, inline && styles.flex]}>
        <Txt weight={700} style={styles.rowLabel}>{label}</Txt>
        {hint ? <Txt color={colors.muted} style={styles.rowHint}>{hint}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

// A row that opens something (the website's settings-link): icon, title and
// its line, and a chevron toward the reading direction.
function LinkRow({ Icon, title, hint, onPress, first = false, tone = colors.ink }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}${t(lang(), "listComma")}${hint}`} style={({ pressed }) => [styles.link, !first && styles.rowLine, pressed && styles.pressed]}>
      <Icon size={18} color={colors.ink} />
      <View style={[styles.flex, { gap: 2 }]}>
        <Txt weight={700} color={tone} style={styles.rowLabel}>{title}</Txt>
        <Txt color={colors.muted} style={styles.rowHint}>{hint}</Txt>
      </View>
      <ChevronForward size={18} color={colors.muted} />
    </Pressable>
  );
}

// «المزامنة» (letter U): where this phone's copy of the account stands, and
// «زامن الآن». Offline is not an error (the day works as usual); only
// changes the account refused are shown in coral.
function SyncRow({ onSignInAgain }) {
  const status = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const syncing = busy || status.state === "syncing";
  const run = async () => {
    setBusy(true);
    try { await syncNow(); } finally { setBusy(false); }
  };
  const hint = status.state === "offline" ? t(lang(), "syncOffline", { count: status.pending })
    : status.state === "session" ? t(lang(), "syncSession", { count: status.pending })
      : status.pending ? t(lang(), "syncWaiting", { count: status.pending })
        : status.pulledAt ? t(lang(), "syncDone", { time: syncTime(status.pulledAt) }) : t(lang(), "syncDoneNow");
  return (
    <>
      <SettingRow label={t(lang(), "syncLabel")} hint={hint}>
        {status.state === "session"
          ? <Secondary label={t(lang(), "syncSignInAgain")} icon={<UserRound size={16} color={colors.ink} />} onPress={onSignInAgain} />
          : <Secondary label={t(lang(), syncing ? "syncing" : "syncNow")} icon={<RefreshCw size={16} color={colors.ink} />} onPress={run} disabled={syncing} />}
      </SettingRow>
      {status.rejected > 0 && (
        <View style={styles.syncRefused} accessibilityLiveRegion="polite">
          <Txt color={colors.coral} style={styles.rowHint}>{t(lang(), "syncRejected", { count: status.rejected })}</Txt>
          <Secondary label={t(lang(), "syncRejectedOk")} onPress={clearRejected} />
        </View>
      )}
    </>
  );
}

// The last sync: its time today, or its day and time before.
function syncTime(at) {
  const when = new Date(at);
  const time = clockText(when.getHours() * 60 + when.getMinutes());
  return when.toDateString() === new Date().toDateString() ? time : `${when.getDate()}/${when.getMonth() + 1} ${time}`;
}

function Secondary({ label, icon = null, onPress, disabled = false }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={({ pressed }) => [styles.secondary, (pressed || disabled) && styles.pressed]}>
      {icon}
      <Txt style={styles.controlText}>{label}</Txt>
    </Pressable>
  );
}

// The website's settings-segment: two or three side-by-side choices.
function Segment({ label, options, value, onPick }) {
  return (
    <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map(([key, text]) => {
        const on = key === value;
        return (
          <Pressable key={key} onPress={() => onPick(key)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={({ pressed }) => [styles.segmentItem, on && styles.segmentOn, pressed && styles.pressed]}>
            <Languages size={15} color={on ? colors.indigo : colors.muted} />
            <Txt weight={on ? 700 : 600} color={on ? colors.indigo : colors.ink} style={styles.controlText}>{text}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

// Looks like the website's select; opens the choices in a sheet.
function Select({ value, label, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} style={({ pressed }) => [styles.select, pressed && styles.pressed]}>
      <Txt style={[styles.controlText, styles.flex]} numberOfLines={1}>{value}</Txt>
      <ChevronDown size={18} color={colors.muted} />
    </Pressable>
  );
}

export function Switch({ checked, label, onChange, disabled }) {
  return (
    <Pressable onPress={onChange} disabled={disabled} accessibilityRole="switch" accessibilityState={{ checked, disabled }} accessibilityLabel={label} hitSlop={8} style={[styles.switch, checked && styles.switchOn]}>
      <View style={styles.knob} />
    </Pressable>
  );
}

function ChoiceSheet({ title, options, value, onPick, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <View>
        {options.map(([key, text]) => {
          const on = key === value;
          return (
            <Pressable key={String(key)} onPress={() => { onClose(); if (!on) onPick(key); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.option, on && styles.optionOn]}>
              <Txt style={styles.flex} weight={on ? 700 : 400} color={on ? colors.indigo : colors.ink}>{text}</Txt>
              {on && <Check size={18} color={colors.indigo} />}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

// «مواقيت مسجدك»: minutes added to or taken from each adhan (±30), saved
// once, on «تم» (the website's PrayerOffsetsSheet).
function OffsetsSheet({ offsets, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({ ...offsets }));
  const step = (key, by) => setDraft((value) => ({ ...value, [key]: Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, (value[key] || 0) + by)) }));
  return (
    <Sheet title={t(lang(), "offsetsTitle")} lead={t(lang(), "offsetsLead")} onClose={onClose}>
      {OFFSET_PRAYERS.map((key) => {
        const value = draft[key] || 0;
        const prayer = t(lang(), `prayer${key}`);
        return (
          <Row key={key} style={styles.offsetRow}>
            <Txt weight={700} style={styles.flex}>{prayer}</Txt>
            <View style={styles.offsetStepper} accessibilityLabel={prayer}>
              <StepButton icon={<Minus size={18} color={colors.ink} />} label={t(lang(), "offsetEarlier", { prayer })} disabled={value <= -OFFSET_LIMIT} onPress={() => step(key, -1)} />
              <Txt align="center" style={styles.offsetValue} accessibilityLiveRegion="polite">
                <Num weight={700}>{value > 0 ? `+${value}` : String(value)}</Num>{` ${t(lang(), "offsetUnit")}`}
              </Txt>
              <StepButton icon={<Plus size={18} color={colors.ink} />} label={t(lang(), "offsetLater", { prayer })} disabled={value >= OFFSET_LIMIT} onPress={() => step(key, 1)} />
            </View>
          </Row>
        );
      })}
      <Button kind="text" label={t(lang(), "offsetsReset")} icon={<RotateCcw size={15} color={colors.indigo} />} onPress={() => setDraft(Object.fromEntries(OFFSET_PRAYERS.map((key) => [key, 0])))} />
      <Button label={t(lang(), "noteDone")} icon={<Check size={18} color={colors.dawnInk} />} onPress={() => { onSave(draft); onClose(); }} />
    </Sheet>
  );
}

function StepButton({ icon, label, disabled, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.stepButton, disabled && { opacity: 0.4 }]}>
      {icon}
    </Pressable>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, gap: 14 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, ...shadow },
  edit: { width: 48, height: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  stats: { gap: 8 },
  stat: { flex: 1, minHeight: 72, gap: 4, padding: 12, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(185,129,31,0.10)" },
  statValue: { fontSize: 20, lineHeight: 28 },
  name: { fontSize: 24, lineHeight: 32 },
  sectionHead: { gap: 10, marginBottom: 4 },
  sectionIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.goldSoft, alignItems: "center", justifyContent: "center" },
  row: { paddingVertical: 12, gap: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  rowInline: { flexDirection: "row-reverse", alignItems: "center" },
  rowLabel: { fontSize: 15, lineHeight: 23 },
  rowHint: { fontSize: 13, lineHeight: 20 },
  controlText: { fontSize: 14, lineHeight: 22 },
  secondary: { minHeight: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  select: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  pressed: { opacity: 0.7 },
  sheetActions: { gap: 10, paddingTop: 8 },
  syncRefused: { paddingBottom: 12, gap: 10 },
  segment: { flexDirection: "row-reverse", gap: 4, padding: 4, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  segmentItem: { flex: 1, minHeight: 48, borderRadius: 10, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  segmentOn: { backgroundColor: colors.surface, ...shadow },
  link: { minHeight: 64, paddingVertical: 12, flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  switch: { width: 50, height: 30, borderRadius: 15, backgroundColor: colors.hairline, padding: 3, alignItems: "flex-end", justifyContent: "center" },
  switchOn: { backgroundColor: colors.indigo, alignItems: "flex-start" },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface },
  option: { minHeight: 52, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 12, borderRadius: radius.control, gap: 8 },
  optionOn: { backgroundColor: colors.indigoSoft },
  scope: { gap: 8, alignItems: "flex-start", paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  offsetRow: { gap: 12, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  offsetStepper: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  offsetValue: { minWidth: 64 },
  stepButton: { width: 44, height: 44, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
}));
