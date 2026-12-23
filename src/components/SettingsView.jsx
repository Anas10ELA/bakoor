import { useEffect, useState } from "react";
import { BedDouble, BellRing, ChevronLeft, ChevronRight, Download, Fingerprint, Languages, LifeBuoy, Loader2, LogOut, MapPin, MessageSquareText, MoonStar, Navigation, Palette, Pencil, RotateCcw, ShieldCheck, Sun, UserRound, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { prayerMethods } from "@/lib/prayerMethods";
import { validCoordinates } from "@/lib/geolocation";
import { canVibrate, feedback, readFeedbackSettings, writeFeedbackSettings } from "@/lib/feedback";
import { readShareEnabled, writeShareEnabled } from "@/lib/shareCard";
import ProfileSheet, { Avatar } from "@/components/ProfileSheet";
import FeedbackSheet from "@/components/FeedbackSheet";
import AccountDeleteSheet from "@/components/AccountDeleteSheet";
import PrayerOffsetsSheet from "@/components/PrayerOffsetsSheet";
import { JUMUAH_LEADS, OFFSET_PRAYERS, hasOffsets } from "@/lib/prayerRules";
import { greetingKey, markSeen, profileName, readSeen } from "@/lib/profile";

const THEMES = ["auto", "day", "night", "system"];

function Section({ icon: Icon, title, children, id }) {
  return (
    <section className="settings-section" aria-labelledby={id}>
      <header><span className="settings-section-icon"><Icon size={18} /></span><h2 id={id}>{title}</h2></header>
      <div className="settings-rows">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="settings-row">
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <div className="settings-control">{children}</div>
    </div>
  );
}

function Switch({ checked, label, onChange, disabled = false }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`settings-switch ${checked ? "on" : ""}`} disabled={disabled} onClick={onChange}>
      <span />
    </button>
  );
}

// One place for everything the person can set: appearance, prayer times,
// reminders, their data and their account. Every control works here; the
// fuller location/day setup stays in "My day fingerprint".
export default function SettingsView({
  language,
  theme,
  user,
  isDemo = false,
  isShowcase = false,
  preference,
  asrSchool = 0,
  latitudeRule = null,
  reminderEnabled,
  reminderTime,
  prayerReminders,
  prayerReminderLead = 0,
  onPrayerReminderLeadChange = null,
  notificationsBlocked = false,
  onLanguageChange,
  onThemeChange,
  onAsrSchoolChange,
  prayerRules = null,
  onPrayerRulesChange = null,
  onLatitudeRuleChange,
  onToggleReminder,
  onTogglePrayerReminders,
  onExportData,
  onEditProfile,
  onOpenSleep = null,
  stats = null,
  calendar = "gregorian",
  onCalendarChange = null,
  onSaveProfile = null,
  onSendFeedback = null,
  onDeleteAccount = null,
  onAccountDeleted = null,
  onCreateAccount = null,
  onExit,
}) {
  // Per device, like the theme: vibration and the prayer tone.
  const [feedbackSettings, setFeedbackSettings] = useState(() => readFeedbackSettings());
  const [shareEnabled, setShareEnabled] = useState(() => readShareEnabled());
  const toggleShare = () => { setShareEnabled((value) => { writeShareEnabled(!value); return !value; }); };
  const changeFeedback = (key) => {
    const next = { ...feedbackSettings, [key]: !feedbackSettings[key] };
    setFeedbackSettings(next);
    writeFeedbackSettings(next);
    if (next[key]) feedback(key === "haptics" ? "success" : "prayerDone", { settings: { haptics: key === "haptics", sound: key === "sound" } });
  };
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState(null);
  const isArabic = language === "ar";
  const method = prayerMethods.find(([id]) => id === Number(preference?.calculation_method));
  const usesDevice = preference?.location_source === "gps" && validCoordinates(preference?.latitude, preference?.longitude);
  const place = usesDevice
    ? t(language, "settingsLocationDevice")
    : [preference?.city, preference?.country].filter(Boolean).join(isArabic ? "، " : ", ") || t(language, "settingsLocationMissing");

  // The name and avatar on the card (never an e-mail as a name), and the
  // greeting: «أهلاً بك» on the first day, «مرحباً بعودتك» after.
  const displayName = profileName({ isDemo, preference, user, guest: t(language, "profileGuest") });
  const welcomeScope = isDemo ? "demo" : user?.id || "account";
  const [greeting] = useState(() => greetingKey({ createdDate: isDemo ? null : user?.created_date, seenBefore: readSeen(window.localStorage, welcomeScope) }));
  useEffect(() => { markSeen(window.localStorage, welcomeScope); }, [welcomeScope]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [offsetsOpen, setOffsetsOpen] = useState(false);
  const Chevron = isArabic ? ChevronLeft : ChevronRight;

  const exportData = async () => {
    setExporting(true);
    setExportResult(null);
    try {
      const summary = await onExportData();
      setExportResult({ ok: true, count: summary?.count ?? 0 });
    } catch (issue) {
      setExportResult({ ok: false, offline: issue?.code === "OFFLINE" });
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="planner-main settings-main">
      {/* The person first (like any app's account tab), then their settings. */}
      <section className="profile-card" aria-labelledby="profile-name">
        <div className="profile-head">
          <Avatar avatarKey={preference?.avatar_key} name={displayName} size={64} className="profile-avatar" />
          <div className="profile-id">
            <p className="profile-greeting">{t(language, greeting)}</p>
            <h1 id="profile-name">{displayName}</h1>
            {!isDemo && user?.email && <p dir="ltr">{user.email}</p>}
            <small><MapPin size={14} aria-hidden="true" />{place}{method ? ` · ${isArabic ? method[2] : method[1]}` : ""}</small>
          </div>
          <button type="button" className="planner-icon-button profile-edit" onClick={() => (onSaveProfile ? setProfileOpen(true) : onEditProfile())} aria-label={t(language, "profileEdit")}><Pencil size={20} aria-hidden="true" /></button>
        </div>
        {stats && (stats.prayersDone !== null || stats.habitRate !== null || stats.days !== null) && (
          <dl className="profile-stats">
            {stats.prayersDone !== null && <div><dt>{t(language, "profilePrayersToday")}</dt><dd dir="ltr">{stats.prayersDone}/{stats.prayersTotal}</dd></div>}
            {stats.habitRate !== null && <div><dt>{t(language, "profileHabitsWeek")}</dt><dd dir="ltr">{stats.habitRate}%</dd></div>}
            {stats.days !== null && <div><dt>{t(language, "profileDays")}</dt><dd>{stats.days}</dd></div>}
          </dl>
        )}
      </section>
      {offsetsOpen && prayerRules && onPrayerRulesChange && <PrayerOffsetsSheet language={language} offsets={prayerRules.offsets} onSave={(offsets) => onPrayerRulesChange({ ...prayerRules, offsets })} onClose={() => setOffsetsOpen(false)} />}
      {deleteOpen && onSendFeedback && <AccountDeleteSheet language={language} onDelete={onDeleteAccount} onSend={onSendFeedback} onExport={onExportData} onSignOut={onExit} onDeleted={onAccountDeleted} onClose={() => setDeleteOpen(false)} />}
      {noteOpen && onSendFeedback && <FeedbackSheet language={language} isDemo={isDemo} onSend={onSendFeedback} onCreateAccount={onCreateAccount} onClose={() => setNoteOpen(false)} />}
      {profileOpen && onSaveProfile && <ProfileSheet language={language} name={displayName === t(language, "profileGuest") ? "" : displayName} avatarKey={preference?.avatar_key} onSave={onSaveProfile} onClose={() => setProfileOpen(false)} />}

      <div className="settings-grid">

        {/* Sleep and the day profile left the tab bar (three tabs only); they open from here. */}
        <Section icon={Sun} title={t(language, "settingsYourDay")} id="settings-day">
          {onOpenSleep && <button type="button" className="settings-link" onClick={onOpenSleep}><BedDouble size={18} aria-hidden="true" /><span><strong>{t(language, "navSleep")}</strong><small>{t(language, "settingsSleepHint")}</small></span>{isArabic ? <ChevronLeft size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}</button>}
          <button type="button" className="settings-link" onClick={onEditProfile}><Fingerprint size={18} aria-hidden="true" /><span><strong>{t(language, "navFingerprint")}</strong><small>{t(language, "settingsProfileHint")}</small></span>{isArabic ? <ChevronLeft size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}</button>
        </Section>

        <Section icon={MapPin} title={t(language, "settingsPrayer")} id="settings-prayer">
          <Row label={t(language, "settingsLocation")} hint={place}>
            <button type="button" className="planner-secondary" onClick={onEditProfile}>{usesDevice ? <Navigation size={16} /> : <MapPin size={16} />}{t(language, "settingsEditLocation")}</button>
          </Row>
          <Row label={t(language, "prayerMethodLabel")} hint={method ? (isArabic ? method[2] : method[1]) : t(language, "prayerMethodRequired")}>
            <button type="button" className="planner-secondary" onClick={onEditProfile}><Fingerprint size={16} />{t(language, "settingsChange")}</button>
          </Row>
          <Row label={t(language, "asrSchoolLabel")} hint={t(language, "asrSchoolHint")}>
            <select value={String(asrSchool === 1 ? 1 : 0)} onChange={(event) => onAsrSchoolChange(event.target.value)} aria-label={t(language, "asrSchoolLabel")}>
              <option value="0">{t(language, "asrSchool_0")}</option>
              <option value="1">{t(language, "asrSchool_1")}</option>
            </select>
          </Row>
          <Row label={t(language, "latitudeRuleLabel")} hint={t(language, "latitudeRuleHint")}>
            <select value={latitudeRule === null ? "3" : String(latitudeRule)} onChange={(event) => onLatitudeRuleChange(event.target.value)} aria-label={t(language, "latitudeRuleLabel")}>
              <option value="3">{t(language, "latitudeRule_default")}</option>
              {[1, 2, 0].map((rule) => <option key={rule} value={rule}>{t(language, `latitudeRule_${rule}`)}</option>)}
            </select>
          </Row>
          {/* Competitive batch C1: the person's mosque, Friday and Ramadan. */}
          {prayerRules && onPrayerRulesChange && <>
            <Row label={t(language, "offsetsLabel")} hint={hasOffsets(prayerRules) ? OFFSET_PRAYERS.filter((key) => prayerRules.offsets[key]).map((key) => `${t(language, `prayer${key}`)} ${prayerRules.offsets[key] > 0 ? "+" : ""}${prayerRules.offsets[key]}`).join(" · ") : t(language, "offsetsNone")}>
              <button type="button" className="planner-secondary settings-offsets" onClick={() => setOffsetsOpen(true)}>{t(language, "settingsChange")}</button>
            </Row>
            <Row label={t(language, "jumuahLabel")} hint={prayerRules.jumuah.enabled ? t(language, prayerRules.jumuah.lead ? "jumuahHintLead" : "jumuahHintAdhan", { lead: prayerRules.jumuah.lead }) : t(language, "jumuahHintOff")}>
              <Switch checked={prayerRules.jumuah.enabled} label={t(language, "jumuahLabel")} onChange={() => onPrayerRulesChange({ ...prayerRules, jumuah: { ...prayerRules.jumuah, enabled: !prayerRules.jumuah.enabled } })} />
            </Row>
            {prayerRules.jumuah.enabled && <Row label={t(language, "jumuahLeadLabel")}>
              <select value={String(prayerRules.jumuah.lead)} onChange={(event) => onPrayerRulesChange({ ...prayerRules, jumuah: { ...prayerRules.jumuah, lead: Number(event.target.value) } })} aria-label={t(language, "jumuahLeadLabel")}>
                {JUMUAH_LEADS.map((lead) => <option key={lead} value={lead}>{lead ? t(language, "jumuahLeadMinutes", { lead }) : t(language, "jumuahLeadAtAdhan")}</option>)}
              </select>
            </Row>}
            <Row label={t(language, "ramadanLabel")} hint={t(language, "ramadanHint")}>
              <select value={prayerRules.ramadan} onChange={(event) => onPrayerRulesChange({ ...prayerRules, ramadan: event.target.value })} aria-label={t(language, "ramadanLabel")}>
                <option value="auto">{t(language, "ramadanAuto")}</option>
                <option value="off">{t(language, "ramadanOff")}</option>
              </select>
            </Row>
          </>}
        </Section>

        <Section icon={BellRing} title={t(language, "settingsReminders")} id="settings-reminders">
          <Row label={t(language, "eveningReminder")} hint={t(language, "afterIshaAt", { time: reminderTime })}>
            <Switch checked={Boolean(reminderEnabled)} label={t(language, "eveningReminder")} onChange={onToggleReminder} />
          </Row>
          <Row label={t(language, "prayerRemindersLabel")} hint={t(language, !onTogglePrayerReminders ? "settingsNotificationsUnsupported" : notificationsBlocked ? "prayerRemindersBlocked" : prayerReminders ? "prayerRemindersOn" : "prayerRemindersOff")}>
            <Switch checked={Boolean(prayerReminders)} label={t(language, "prayerRemindersLabel")} onChange={onTogglePrayerReminders || (() => {})} disabled={!onTogglePrayerReminders} />
          </Row>
          {prayerReminders && onPrayerReminderLeadChange && <Row label={t(language, "prayerLeadLabel")} hint={t(language, "prayerLeadHint")}>
            <select value={String(prayerReminderLead)} onChange={(event) => onPrayerReminderLeadChange(Number(event.target.value))} aria-label={t(language, "prayerLeadLabel")}>
              {[0, 5, 10, 15].map((minutes) => <option key={minutes} value={minutes}>{minutes ? t(language, "prayerLeadMinutes", { minutes }) : t(language, "prayerLeadAtAdhan")}</option>)}
            </select>
          </Row>}
          <Row label={t(language, "feedbackHaptics")} hint={t(language, canVibrate() ? "feedbackHapticsHint" : "feedbackHapticsUnsupported")}>
            <Switch checked={canVibrate() && feedbackSettings.haptics} label={t(language, "feedbackHaptics")} disabled={!canVibrate()} onChange={() => changeFeedback("haptics")} />
          </Row>
          <Row label={t(language, "feedbackSound")} hint={t(language, "feedbackSoundHint")}>
            <Switch checked={feedbackSettings.sound} label={t(language, "feedbackSound")} onChange={() => changeFeedback("sound")} />
          </Row>
          <Row label={t(language, "shareSettingLabel")} hint={t(language, "shareSettingHint")}>
            <Switch checked={shareEnabled} label={t(language, "shareSettingLabel")} onChange={toggleShare} />
          </Row>
          <p className="settings-note"><MoonStar size={15} />{t(language, "settingsRemindersScope")}</p>
        </Section>

        <Section icon={Palette} title={t(language, "settingsAppearance")} id="settings-appearance">
          <Row label={t(language, "settingsLanguage")}>
            <div className="settings-segment" role="group" aria-label={t(language, "settingsLanguage")}>
              {[["ar", "العربية"], ["en", "English"]].map(([value, label]) => (
                <button type="button" key={value} className={language === value ? "active" : ""} aria-pressed={language === value} onClick={() => onLanguageChange(value)}><Languages size={15} />{label}</button>
              ))}
            </div>
          </Row>
          {onCalendarChange && <Row label={t(language, "settingsCalendar")} hint={t(language, "settingsCalendarHint")}>
            <div className="settings-segment" role="group" aria-label={t(language, "settingsCalendar")}>
              {["gregorian", "hijri"].map((value) => (
                <button type="button" key={value} className={calendar === value ? "active" : ""} aria-pressed={calendar === value} onClick={() => onCalendarChange(value)}>{t(language, value === "hijri" ? "calendarHijri" : "calendarGregorian")}</button>
              ))}
            </div>
          </Row>}
          <Row label={t(language, "settingsTheme")} hint={["auto", "system"].includes(theme) ? t(language, `settingsThemeHint_${theme}`) : ""}>
            <select value={THEMES.includes(theme) ? theme : "auto"} onChange={(event) => onThemeChange(event.target.value)} aria-label={t(language, "settingsTheme")}>
              {THEMES.map((value) => <option key={value} value={value}>{t(language, `settingsTheme_${value}`)}</option>)}
            </select>
          </Row>
        </Section>

        <Section icon={ShieldCheck} title={t(language, "exportTitle")} id="settings-data">
          <div className="account-data-panel">
            <span className="account-data-icon"><Download size={18} /></span>
            <div>
              <p>{t(language, "exportDescription")}</p>
              {exportResult?.ok && <p className="account-data-status" role="status">{t(language, "exportDone", { count: exportResult.count })}</p>}
              {exportResult && !exportResult.ok && <p className="composer-error" role="alert">{t(language, exportResult.offline ? "exportOffline" : "exportFailed")}</p>}
            </div>
            <button className="planner-secondary" type="button" onClick={exportData} disabled={exporting || !onExportData}>
              {exporting ? <Loader2 className="spin" size={17} /> : <Download size={17} />}{t(language, exporting ? "exportWorking" : "exportButton")}
            </button>
          </div>
        </Section>

        {/* A way to reach the operator (a problem, an idea, deleting the account) and what the app keeps. */}
        <Section icon={LifeBuoy} title={t(language, "settingsSupport")} id="settings-support">
          {onSendFeedback && <button type="button" className="settings-link settings-note-open" onClick={() => setNoteOpen(true)}><MessageSquareText size={18} aria-hidden="true" /><span><strong>{t(language, "noteOpen")}</strong><small>{t(language, "noteOpenHint")}</small></span><Chevron size={18} aria-hidden="true" /></button>}
          <a className="settings-link settings-privacy" href="/privacy.html"><ShieldCheck size={18} aria-hidden="true" /><span><strong>{t(language, "privacyOpen")}</strong><small>{t(language, "privacyOpenHint")}</small></span><Chevron size={18} aria-hidden="true" /></a>
        </Section>

        <Section icon={UserRound} title={t(language, "settingsAccount")} id="settings-account">
          <Row label={t(language, isDemo ? "settingsDemoAccount" : "settingsSignedInAs")} hint={isDemo ? "" : user?.email || ""}>
            <button type="button" className="planner-secondary settings-exit" onClick={onExit}>{isShowcase ? <RotateCcw size={16} /> : <LogOut size={16} />}{t(language, isShowcase ? "resetShowcase" : "logout")}</button>
          </Row>
          {/* Launch batch 1: asking for deletion, inside the app (Google Play). */}
          {!isDemo && onSendFeedback && <button type="button" className="settings-link settings-delete-account" onClick={() => setDeleteOpen(true)}><Trash2 size={18} aria-hidden="true" /><span><strong>{t(language, "deleteOpen")}</strong><small>{t(language, "deleteOpenHint")}</small></span><Chevron size={18} aria-hidden="true" /></button>}
        </Section>
      </div>
    </main>
  );
}
