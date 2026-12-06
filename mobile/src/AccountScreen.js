import { useEffect, useState } from "react";
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { t } from "@/lib/i18n";
import { prayerMinutes } from "@/lib/dayClock";
import { PRAYER_LEADS } from "@/lib/reminders";
import { FAJR_ALARM_LEADS } from "@/lib/fajrAlarm";
import { eveningSetting } from "@/lib/reminderPlan";
import { clock12 } from "@/lib/timeWheel";
import { prayerMethods } from "@/lib/prayerMethods";
import { prayerRequest } from "@/lib/liveDay";
import { JUMUAH_LEADS, OFFSET_LIMIT, OFFSET_PRAYERS, hasOffsets, normalizeRules } from "@/lib/prayerRules";
import { greetingKey, profileName, profileStats } from "@/lib/profile";
import { weekDatesEndingOn, weeklyStats } from "@/lib/habitStats";
import { exportFileName, exportRecordCount } from "@/lib/accountExport";
import { SITE_ORIGIN } from "@/lib/weekRoutine";
import { BedDouble, BellRing, CalendarDays, Check, ChevronDown, ChevronLeft, Download, Fingerprint, LifeBuoy, LogOut, MapPin, MessageSquareText, Minus, MoonStar, Pencil, Plus, RotateCcw, ShieldCheck, SlidersHorizontal, Timer, Trash2, UserRound } from "./icons";
import { feedback, feedbackSettings, saveFeedbackSettings } from "./feedback";
import { notify, readInputs, reminderSettings, saveReminderSettings, syncReminders } from "./reminders";
import { alarmSupported, fajrAlarmSetting, nextFajrAlarmText, saveFajrAlarmSetting } from "./alarm";
import { liveSetting, liveSupported, saveLiveSetting } from "./live";
import { exportAccount, habitWeek, savePreference, sendFeedback } from "./backend";
import { saveJson } from "./exportFile";
import { DeleteAccountSheet, FeedbackSheet } from "./SupportSheets";
import { Avatar, ProfileSheet } from "./Profile";
import Sheet from "./Sheet";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";

// «حسابي» (the website's SettingsView): the person, then the prayer settings
// the day is built on, each saved to the account (UserPreference) the moment
// it changes, like the website: place, calculation method, Asr school, the
// high-latitude rule, the mosque's minutes, Friday and Ramadan.
export default function AccountScreen({ user, preference, timings = null, today, schedule = null, completedIds = new Set(), onSaved, onSignOut, onLiveChange = () => {}, onSleep = null, onFingerprint = null, bottomInset }) {
  const current = prayerRequest(preference);
  const rules = normalizeRules(preference?.prayer_rules);
  const [editingPlace, setEditingPlace] = useState(false);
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
      return { ok: true, text: t("ar", Platform.OS === "web" ? "exportDone" : "exportSaved", { count: exportRecordCount(document) }) };
    } catch (issue) {
      return { ok: false, text: t("ar", issue?.code === "OFFLINE" ? "exportOffline" : "exportFailed") };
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
  useEffect(() => {
    const read = () => { notify.permission().then(setPermission); notify.exactAlarm().then(setExact); };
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
      setNote({ text: t("ar", "prayerRemindersDisabled"), section: "reminders" });
      return;
    }
    if (!(await askPermission())) { setNote({ text: t("ar", "phonePrayerRemindersDenied"), error: true, section: "reminders" }); return; }
    changeReminders({ prayers: true });
    feedback("success");
    setNote({ text: t("ar", "phonePrayerRemindersEnabled"), section: "reminders" });
  };
  const toggleEvening = async () => {
    const next = !evening.enabled;
    if (next) await askPermission();
    save({ evening_planning_enabled: next }, t("ar", next ? "reminderEnabled" : "reminderDisabled"), "reminders");
  };
  // «العدّ التنازلي في شريط الإشعارات» (letter J): this phone's setting.
  const [live, setLive] = useState(liveSetting);
  const liveOn = live && permission === "granted";
  const toggleLive = async () => {
    const next = !liveOn;
    if (next && !(await askPermission())) { setNote({ text: t("ar", "phonePrayerRemindersDenied"), error: true, section: "reminders" }); return; }
    saveLiveSetting(next);
    setLive(next);
    onLiveChange();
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
      setNote({ text: t("ar", "fajrAlarmDisabled"), section: "reminders" });
      return;
    }
    if (!(await askPermission())) { setNote({ text: t("ar", "phonePrayerRemindersDenied"), error: true, section: "reminders" }); return; }
    changeAlarm({ on: true });
    feedback("success");
    setNote({ text: t("ar", "fajrAlarmEnabled"), section: "reminders" });
  };
  const nextAlarm = alarmOn ? nextFajrAlarmText(readInputs()) : null;
  const allowExact = async () => {
    const granted = await notify.requestExactAlarm();
    setExact(granted);
    if (granted) syncReminders({ force: true }).catch(() => {});
  };
  const method = prayerMethods.find(([id]) => id === current.method);
  const place = [preference?.city || current.city, preference?.country || current.country].filter(Boolean).join("، ") || t("ar", "settingsLocationMissing");
  const name = user.name || preference?.display_name || "صديق بكور";
  // The card (letter O): the chosen name and picture, then today's prayers,
  // the week's habits and the days with Bakoor (the website's profile card).
  const shownName = profileName({ preference, user, isDemo: Boolean(user.demo), guest: t("ar", "profileGuest") });
  const [profileOpen, setProfileOpen] = useState(false);
  const [week, setWeek] = useState(null);
  useEffect(() => {
    let active = true;
    const dates = weekDatesEndingOn(today);
    habitWeek(dates).then(({ habits, logs }) => { if (active) setWeek(weeklyStats(habits, logs, today)); }).catch(() => {});
    return () => { active = false; };
  }, [today]);
  const createdDate = user.$createdAt || user.created_date || null;
  const stats = profileStats({ schedule, completedIds, week, createdDate });
  const greeting = t("ar", greetingKey({ createdDate, seenBefore: true }));
  const saveProfile = async (changes) => {
    const saved = await savePreference(user, preference, preference ? changes : { ...changes, language: "ar" });
    onSaved(saved);
  };
  const fingerprintHint = preference?.onboarding_complete && preference?.planning_style
    ? [t("ar", `commitment_${preference.commitment_type || "none"}`), t("ar", `planningStyle_${preference.planning_style}`), `${clock12(timeMinute(preference.day_start_time || "04:00"))} – ${clock12(timeMinute(preference.day_end_time || "23:00"))}`].join(" · ")
    : t("ar", "fingerprintDescription");

  // One change, saved at once; a new settings record also needs the name.
  const save = async (changes, done = "حُفظ. يُبنى يومك القادم على هذا.", section = "prayer") => {
    setSaving(true);
    setNote(null);
    try {
      const saved = await savePreference(user, preference, preference ? changes : { ...changes, display_name: name, language: "ar" });
      setNote({ text: done, section });
      onSaved(saved);
      return true;
    } catch {
      setNote({ text: "لم يُحفظ التغيير. تحقق من الاتصال وأعد المحاولة.", error: true, section });
      return false;
    } finally {
      setSaving(false);
    }
  };
  const saveRules = (next) => save({ prayer_rules: normalizeRules(next) });

  const savePlace = async () => {
    if (!city.trim() || !country.trim()) { setNote({ text: "اكتب المدينة والدولة.", error: true }); return; }
    if (await save({ city: city.trim(), country: country.trim(), location_source: "manual" })) setEditingPlace(false);
  };

  const offsetsHint = hasOffsets(rules)
    ? OFFSET_PRAYERS.filter((key) => rules.offsets[key]).map((key) => `${t("ar", `prayer${key}`)} ${rules.offsets[key] > 0 ? "+" : ""}${rules.offsets[key]}`).join(" · ")
    : t("ar", "offsetsNone");
  const jumuahHint = rules.jumuah.enabled
    ? t("ar", rules.jumuah.lead ? "jumuahHintLead" : "jumuahHintAdhan", { lead: rules.jumuah.lead })
    : t("ar", "jumuahHintOff");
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
                <Txt size="meta" color={colors.muted} style={styles.flex} numberOfLines={2}>{`${place}${method ? ` · ${method[2]}` : ""}`}</Txt>
              </Row>
            </View>
            <Pressable onPress={() => setProfileOpen(true)} accessibilityRole="button" accessibilityLabel={t("ar", "profileEdit")} style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
              <Pencil size={20} color={colors.ink} />
            </Pressable>
          </Row>
          {(stats.prayersDone !== null || stats.habitRate !== null || stats.days !== null) && (
            <Row style={styles.stats}>
              {stats.prayersDone !== null && <Stat label={t("ar", "profilePrayersToday")} value={`${stats.prayersDone}/${stats.prayersTotal}`} />}
              {stats.habitRate !== null && <Stat label={t("ar", "profileHabitsWeek")} value={`${stats.habitRate}%`} />}
              {stats.days !== null && <Stat label={t("ar", "profileDays")} value={String(stats.days)} />}
            </Row>
          )}
        </View>

        {(onSleep || onFingerprint) && (
          <Section Icon={CalendarDays} title={t("ar", "settingsYourDay")}>
            {onFingerprint && (
              <SettingRow label={t("ar", "navFingerprint")} hint={fingerprintHint} first>
                <Secondary label={t("ar", preference?.onboarding_complete && preference?.planning_style ? "settingsChange" : "fingerprintTitle")} icon={<Fingerprint size={16} color={colors.ink} />} onPress={onFingerprint} />
              </SettingRow>
            )}
            {onSleep && <SettingRow
              label={t("ar", "navSleep")}
              hint={preference?.sleep_start_time && preference?.sleep_wake_time ? t("ar", "settingsSleepSaved", { bed: clock12(timeMinute(preference.sleep_start_time)), wake: clock12(timeMinute(preference.sleep_wake_time)) }) : t("ar", "settingsSleepHint")}
              first={!onFingerprint}
            >
              <Secondary label={t("ar", "settingsSleepOpen")} icon={<BedDouble size={16} color={colors.ink} />} onPress={onSleep} />
            </SettingRow>}
          </Section>
        )}

        <Section Icon={MapPin} title={t("ar", "settingsPrayer")}>
          <SettingRow label={t("ar", "settingsLocation")} hint={place} first>
            {editingPlace ? (
              <View style={{ gap: 8 }}>
                <Field value={city} onChangeText={setCity} placeholder="المدينة (بالإنجليزية، مثل Cairo)" autoCapitalize="words" />
                <Field value={country} onChangeText={setCountry} placeholder="الدولة (بالإنجليزية، مثل Egypt)" autoCapitalize="words" />
                <Txt size="meta" color={colors.muted}>تُكتب بالإنجليزية كما في الموقع، لأن خدمة المواقيت تبحث بها.</Txt>
                <Row style={{ gap: 8 }}>
                  <Button label="احفظ" onPress={savePlace} busy={saving} style={styles.flex} />
                  <Button kind="secondary" label="إلغاء" onPress={() => { setEditingPlace(false); setCity(preference?.city || current.city); setCountry(preference?.country || current.country); }} style={styles.flex} />
                </Row>
              </View>
            ) : (
              <Secondary label={t("ar", "settingsEditLocation")} icon={<MapPin size={16} color={colors.ink} />} onPress={() => setEditingPlace(true)} />
            )}
          </SettingRow>

          <SettingRow label={t("ar", "prayerMethodLabel")} hint={method ? method[2] : t("ar", "prayerMethodRequired")}>
            <Secondary label={t("ar", "settingsChange")} onPress={() => setSheet("method")} />
          </SettingRow>

          <SettingRow label={t("ar", "asrSchoolLabel")} hint={t("ar", "asrSchoolHint")}>
            <Select value={t("ar", `asrSchool_${current.asrSchool === 1 ? 1 : 0}`)} label={t("ar", "asrSchoolLabel")} onPress={() => setSheet("asr")} />
          </SettingRow>

          <SettingRow label={t("ar", "latitudeRuleLabel")} hint={t("ar", "latitudeRuleHint")}>
            <Select value={t("ar", latitude === 3 ? "latitudeRule_default" : `latitudeRule_${latitude}`)} label={t("ar", "latitudeRuleLabel")} onPress={() => setSheet("latitude")} />
          </SettingRow>

          <SettingRow label={t("ar", "offsetsLabel")} hint={offsetsHint}>
            <Secondary label={t("ar", "settingsChange")} onPress={() => setSheet("offsets")} />
          </SettingRow>

          <SettingRow label={t("ar", "jumuahLabel")} hint={jumuahHint} inline>
            <Switch checked={rules.jumuah.enabled} label={t("ar", "jumuahLabel")} disabled={saving} onChange={() => saveRules({ ...rules, jumuah: { ...rules.jumuah, enabled: !rules.jumuah.enabled } })} />
          </SettingRow>
          {rules.jumuah.enabled && (
            <SettingRow label={t("ar", "jumuahLeadLabel")}>
              <Select value={rules.jumuah.lead ? t("ar", "jumuahLeadMinutes", { lead: rules.jumuah.lead }) : t("ar", "jumuahLeadAtAdhan")} label={t("ar", "jumuahLeadLabel")} onPress={() => setSheet("jumuah")} />
            </SettingRow>
          )}

          <SettingRow label={t("ar", "ramadanLabel")} hint={t("ar", "ramadanHint")}>
            <Select value={t("ar", rules.ramadan === "off" ? "ramadanOff" : "ramadanAuto")} label={t("ar", "ramadanLabel")} onPress={() => setSheet("ramadan")} />
          </SettingRow>
          {note && note.section !== "reminders" && <Txt size="meta" color={note.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{note.text}</Txt>}
        </Section>

        <Section Icon={BellRing} title={t("ar", "settingsReminders")}>
          <SettingRow
            label={t("ar", "prayerRemindersLabel")}
            hint={t("ar", permission === "denied" ? "phonePrayerRemindersBlocked" : reminders.prayers && permission === "granted" ? "phonePrayerRemindersOn" : "prayerRemindersOff")}
            first
            inline
          >
            <Switch checked={prayersOn} label={t("ar", "prayerRemindersLabel")} onChange={togglePrayers} />
          </SettingRow>
          {permission === "denied" && (
            <View style={{ paddingBottom: 12 }}>
              <Secondary label={t("ar", "phoneOpenSettings")} icon={<SlidersHorizontal size={16} color={colors.ink} />} onPress={notify.openSettings} />
            </View>
          )}
          {reminders.prayers && permission === "granted" && (
            <SettingRow label={t("ar", "prayerLeadLabel")} hint={t("ar", "prayerLeadHint")}>
              <Select value={reminders.lead ? t("ar", "prayerLeadMinutes", { minutes: reminders.lead }) : t("ar", "prayerLeadAtAdhan")} label={t("ar", "prayerLeadLabel")} onPress={() => setSheet("lead")} />
            </SettingRow>
          )}
          {alarmSupported && (
            <SettingRow label={t("ar", "fajrAlarmLabel")} hint={t("ar", "fajrAlarmHint")} inline>
              <Switch checked={alarmOn} label={t("ar", "fajrAlarmLabel")} onChange={toggleAlarm} />
            </SettingRow>
          )}
          {alarmSupported && alarmOn && (
            <SettingRow label={t("ar", "fajrAlarmLeadLabel")} hint={nextAlarm}>
              <Select value={alarm.lead ? t("ar", "fajrAlarmBefore", { minutes: alarm.lead }) : t("ar", "fajrAlarmAtAdhan")} label={t("ar", "fajrAlarmLeadLabel")} onPress={() => setSheet("alarmLead")} />
            </SettingRow>
          )}
          {(prayersOn || alarmOn) && !exact && (
            <SettingRow label={t("ar", "exactAlarmLabel")} hint={t("ar", "exactAlarmHint")}>
              <Secondary label={t("ar", "exactAlarmAllow")} icon={<Timer size={16} color={colors.ink} />} onPress={allowExact} />
            </SettingRow>
          )}
          {liveSupported && (
            <SettingRow label={t("ar", "liveLabel")} hint={t("ar", "liveHint")} inline>
              <Switch checked={liveOn} label={t("ar", "liveLabel")} onChange={toggleLive} />
            </SettingRow>
          )}
          <SettingRow label={t("ar", "eveningReminder")} hint={isha !== null ? t("ar", "afterIshaAt", { time: clock12(isha + evening.offset) }) : null} inline>
            <Switch checked={evening.enabled} label={t("ar", "eveningReminder")} disabled={saving} onChange={toggleEvening} />
          </SettingRow>
          <SettingRow label={t("ar", "feedbackHaptics")} hint={t("ar", "feedbackHapticsHint")} inline>
            <Switch checked={haptics} label={t("ar", "feedbackHaptics")} onChange={toggleHaptics} />
          </SettingRow>
          {note?.section === "reminders" && <Txt size="meta" color={note.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{note.text}</Txt>}
          <Row style={styles.scope}>
            <MoonStar size={15} color={colors.muted} />
            <Txt size="meta" color={colors.muted} style={styles.flex}>{t("ar", "phoneRemindersScope")}</Txt>
          </Row>
        </Section>

        <Section Icon={ShieldCheck} title={t("ar", "exportTitle")}>
          <View style={styles.row}>
            <Txt color={colors.muted} style={styles.rowHint}>{t("ar", "exportDescription")}</Txt>
            <Secondary label={t("ar", exporting ? "exportWorking" : "exportButton")} icon={<Download size={16} color={colors.ink} />} onPress={exportData} />
            {exportResult ? <Txt size="meta" color={exportResult.ok ? colors.muted : colors.coral} accessibilityLiveRegion="polite">{exportResult.text}</Txt> : null}
          </View>
        </Section>

        <Section Icon={LifeBuoy} title={t("ar", "settingsSupport")}>
          <LinkRow Icon={MessageSquareText} title={t("ar", "noteOpen")} hint={t("ar", "noteOpenHint")} onPress={() => setSupport("note")} first />
          <LinkRow Icon={ShieldCheck} title={t("ar", "privacyOpen")} hint={t("ar", "privacyOpenHint")} onPress={() => Linking.openURL(`${SITE_ORIGIN}/privacy.html`)} />
        </Section>

        <Section Icon={UserRound} title={t("ar", "settingsAccount")}>
          {user.demo ? (
            // The demo (letter Q): nothing leaves this phone; leaving keeps it for the account made next.
            <SettingRow label={t("ar", "demoAccountLabel")} hint={t("ar", "demoBanner")} first>
              <Secondary label={t("ar", "createAccount")} icon={<UserRound size={16} color={colors.ink} />} onPress={onSignOut} />
            </SettingRow>
          ) : (
            <>
              <SettingRow label={t("ar", "settingsSignedInAs")} hint={user.email} first>
                <Secondary label={t("ar", "logout")} icon={<LogOut size={16} color={colors.ink} />} onPress={onSignOut} />
              </SettingRow>
              {/* Google Play asks for a way to ask for deletion inside the app. */}
              <LinkRow Icon={Trash2} title={t("ar", "deleteOpen")} hint={t("ar", "deleteOpenHint")} onPress={() => setSupport("delete")} tone={colors.coral} />
            </>
          )}
        </Section>
      </ScrollView>

      {sheet === "method" && (
        <ChoiceSheet
          title={t("ar", "prayerMethodLabel")}
          options={prayerMethods.map(([id, , arabic]) => [id, arabic])}
          value={current.method}
          onPick={(id) => save({ calculation_method: id })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "asr" && (
        <ChoiceSheet title={t("ar", "asrSchoolLabel")} options={[[0, t("ar", "asrSchool_0")], [1, t("ar", "asrSchool_1")]]} value={current.asrSchool === 1 ? 1 : 0} onPick={(school) => save({ asr_school: school })} onClose={() => setSheet(null)} />
      )}
      {sheet === "latitude" && (
        <ChoiceSheet
          title={t("ar", "latitudeRuleLabel")}
          options={[[3, t("ar", "latitudeRule_default")], ...[1, 2, 0].map((rule) => [rule, t("ar", `latitudeRule_${rule}`)])]}
          value={latitude}
          onPick={(rule) => save({ latitude_adjustment_method: rule })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "jumuah" && (
        <ChoiceSheet
          title={t("ar", "jumuahLeadLabel")}
          options={JUMUAH_LEADS.map((lead) => [lead, lead ? t("ar", "jumuahLeadMinutes", { lead }) : t("ar", "jumuahLeadAtAdhan")])}
          value={rules.jumuah.lead}
          onPick={(lead) => saveRules({ ...rules, jumuah: { ...rules.jumuah, lead } })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "ramadan" && (
        <ChoiceSheet title={t("ar", "ramadanLabel")} options={[["auto", t("ar", "ramadanAuto")], ["off", t("ar", "ramadanOff")]]} value={rules.ramadan} onPick={(ramadan) => saveRules({ ...rules, ramadan })} onClose={() => setSheet(null)} />
      )}
      {sheet === "lead" && (
        <ChoiceSheet
          title={t("ar", "prayerLeadLabel")}
          options={PRAYER_LEADS.map((minutes) => [minutes, minutes ? t("ar", "prayerLeadMinutes", { minutes }) : t("ar", "prayerLeadAtAdhan")])}
          value={reminders.lead}
          onPick={(lead) => changeReminders({ lead })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "alarmLead" && (
        <ChoiceSheet
          title={t("ar", "fajrAlarmLeadLabel")}
          options={FAJR_ALARM_LEADS.map((minutes) => [minutes, minutes ? t("ar", "fajrAlarmBefore", { minutes }) : t("ar", "fajrAlarmAtAdhan")])}
          value={alarm.lead}
          onPick={(lead) => changeAlarm({ lead })}
          onClose={() => setSheet(null)}
        />
      )}
      {support === "note" && <FeedbackSheet isDemo={Boolean(user.demo)} onSend={(record) => sendFeedback(user, record)} onCreateAccount={() => { setSupport(null); onSignOut(); }} onClose={() => setSupport(null)} />}
      {support === "delete" && <DeleteAccountSheet onSend={(record) => sendFeedback(user, record)} onExport={async () => (await runExport()).text} onSignOut={() => { setSupport(null); onSignOut(); }} onClose={() => setSupport(null)} />}
      {profileOpen && <ProfileSheet name={shownName === t("ar", "profileGuest") ? "" : shownName} avatarKey={preference?.avatar_key} onSave={saveProfile} onClose={() => setProfileOpen(false)} />}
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
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}، ${hint}`} style={({ pressed }) => [styles.link, !first && styles.rowLine, pressed && styles.pressed]}>
      <Icon size={18} color={colors.ink} />
      <View style={[styles.flex, { gap: 2 }]}>
        <Txt weight={700} color={tone} style={styles.rowLabel}>{title}</Txt>
        <Txt color={colors.muted} style={styles.rowHint}>{hint}</Txt>
      </View>
      <ChevronLeft size={18} color={colors.muted} />
    </Pressable>
  );
}

function Secondary({ label, icon = null, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
      {icon}
      <Txt style={styles.controlText}>{label}</Txt>
    </Pressable>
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
    <Sheet title={t("ar", "offsetsTitle")} lead={t("ar", "offsetsLead")} onClose={onClose}>
      {OFFSET_PRAYERS.map((key) => {
        const value = draft[key] || 0;
        const prayer = t("ar", `prayer${key}`);
        return (
          <Row key={key} style={styles.offsetRow}>
            <Txt weight={700} style={styles.flex}>{prayer}</Txt>
            <View style={styles.offsetStepper} accessibilityLabel={prayer}>
              <StepButton icon={<Minus size={18} color={colors.ink} />} label={t("ar", "offsetEarlier", { prayer })} disabled={value <= -OFFSET_LIMIT} onPress={() => step(key, -1)} />
              <Txt align="center" style={styles.offsetValue} accessibilityLiveRegion="polite">
                <Num weight={700}>{value > 0 ? `+${value}` : String(value)}</Num>{` ${t("ar", "offsetUnit")}`}
              </Txt>
              <StepButton icon={<Plus size={18} color={colors.ink} />} label={t("ar", "offsetLater", { prayer })} disabled={value >= OFFSET_LIMIT} onPress={() => step(key, 1)} />
            </View>
          </Row>
        );
      })}
      <Button kind="text" label={t("ar", "offsetsReset")} icon={<RotateCcw size={15} color={colors.indigo} />} onPress={() => setDraft(Object.fromEntries(OFFSET_PRAYERS.map((key) => [key, 0])))} />
      <Button label={t("ar", "noteDone")} icon={<Check size={18} color={colors.dawnInk} />} onPress={() => { onSave(draft); onClose(); }} />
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

const styles = StyleSheet.create({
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
});
