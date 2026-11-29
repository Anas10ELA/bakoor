import { useEffect, useMemo, useState } from "react";
import TimeField from "@/components/TimeField";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  CalendarClock,
  Check,
  Coffee,
  GraduationCap,
  Home,
  Loader2,
  MapPin,
  Navigation,
  ShieldCheck,
  Sparkles,
  Target,
  TimerReset,
  Utensils,
  Zap,
} from "lucide-react";
import { timeToMinutes } from "@/lib/dayPath";
import { dayLengthMinutes } from "@/lib/dayClock";
import { t } from "@/lib/i18n";
import { prayerMethods, validPrayerMethod } from "@/lib/prayerMethods";
import { locationPermissionState, requestDeviceLocation, validCoordinates } from "@/lib/geolocation";
import { logSaveError } from "@/lib/saveError";
import { LOCATION_KEYS, locationChanged } from "@/lib/locationEdit";
import { guessRegion, methodForCountry, knownMethodForCountry } from "@/lib/regionDefaults";

const DEFAULT_PROFILE = {
  city: "",
  country: "",
  // "gps": prayer times for the device's location (rounded coordinates),
  // asked with the person's permission; "manual": the typed city.
  location_source: "manual",
  latitude: null,
  longitude: null,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  calculation_method: "",
  day_start_time: "04:00",
  day_end_time: "23:00",
  commitment_type: "none",
  commitment_start_time: "08:00",
  commitment_end_time: "15:00",
  commute_minutes: 0,
  reserve_breakfast: false,
  breakfast_time: "07:00",
  breakfast_duration_minutes: 30,
  reserve_lunch: false,
  lunch_time: "14:30",
  lunch_duration_minutes: 30,
  reserve_dinner: false,
  dinner_time: "20:30",
  dinner_duration_minutes: 30,
  reserve_family_time: false,
  family_time: "19:00",
  family_duration_minutes: 60,
  peak_energy_anchor: "after_fajr",
  low_energy_anchor: "after_isha",
  planning_style: "balanced",
  target_buffer_minutes: 90,
  deep_work_session_minutes: 90,
};

const COMMITMENTS = [
  { value: "none", icon: Home },
  { value: "work", icon: BriefcaseBusiness },
  { value: "study", icon: GraduationCap },
  { value: "mixed", icon: CalendarClock },
];

const PEAK_ANCHORS = ["after_fajr", "morning", "after_dhuhr", "after_asr", "after_isha"];
const LOW_ANCHORS = ["after_dhuhr", "after_asr", "evening", "after_isha"];
const PLAN_STYLES = ["gentle", "balanced", "ambitious"];
const MINUTE_OPTIONS = [15, 20, 30, 45, 60, 90];

function minutesBetween(start, end) {
  return Math.max(0, timeToMinutes(end) - timeToMinutes(start));
}

function ChoiceGroup({ label, value, options, language, labelPrefix, onChange, icons = {} }) {
  return (
    <fieldset className="fingerprint-choice-group">
      <legend>{label}</legend>
      <div>
        {options.map((option) => {
          const optionValue = typeof option === "string" ? option : option.value;
          const Icon = typeof option === "string" ? icons[optionValue] : option.icon;
          return (
            <button
              type="button"
              key={optionValue}
              className={value === optionValue ? "active" : ""}
              aria-pressed={value === optionValue}
              onClick={() => onChange(optionValue)}
            >
              {Icon && <Icon size={17} />}
              <span>{t(language, `${labelPrefix}_${optionValue}`)}</span>
              {value === optionValue && <Check size={14} />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function ReservationRow({ icon: Icon, title, enabled, time, duration, language, onToggle, onTime, onDuration }) {
  return (
    <div className={`fingerprint-reservation ${enabled ? "active" : ""}`}>
      <label className="fingerprint-toggle">
        <input type="checkbox" checked={enabled} onChange={(event) => onToggle(event.target.checked)} />
        <span aria-hidden="true" />
        <Icon size={17} />
        <strong>{title}</strong>
      </label>
      <label className="planner-field">
        <span>{t(language, "fingerprintTime")}</span>
        <TimeField value={time} disabled={!enabled} language={language} onChange={(value) => onTime(value)} />
      </label>
      <label className="planner-field">
        <span>{t(language, "fingerprintDuration")}</span>
        <select value={duration} disabled={!enabled} onChange={(event) => onDuration(Number(event.target.value))}>
          {MINUTE_OPTIONS.map((minutes) => <option value={minutes} key={minutes}>{t(language, "minutes", { value: minutes })}</option>)}
        </select>
      </label>
    </div>
  );
}

export default function DayFingerprint({ preference, language, prayerTimes = {}, latitudeRule = null, onLatitudeRuleChange, asrSchool = 0, onAsrSchoolChange, onSave, onSaveLocation = null, registerLeaveGuard = null, onOpenPlanner }) {
  const [step, setStep] = useState(1);
  // A new profile starts from the device's region (time zone): country, city
  // and the usual calculation method there, so most people only confirm.
  const [detected] = useState(() => {
    const region = guessRegion();
    const hasPlace = String(preference?.city || "").trim() || String(preference?.country || "").trim() || validCoordinates(preference?.latitude, preference?.longitude);
    return {
      place: !hasPlace && region.known ? region : null,
      method: validPrayerMethod(preference?.calculation_method) ? null : (hasPlace ? methodForCountry(preference?.country) : region.method),
    };
  });
  const [form, setForm] = useState(() => {
    const base = { ...DEFAULT_PROFILE, ...(preference || {}) };
    if (detected.place) Object.assign(base, { city: detected.place.city, country: detected.place.country });
    if (detected.method !== null) base.calculation_method = detected.method;
    return base;
  });
  // The method follows the country until the person picks one themselves.
  const [methodChosen, setMethodChosen] = useState(() => detected.method === null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationIssue, setLocationIssue] = useState("");
  const isArabic = language === "ar";
  const usesDevice = form.location_source === "gps" && validCoordinates(form.latitude, form.longitude);
  // Only after the person presses the button: the browser then shows its own
  // permission prompt. A refusal or failure keeps the typed city available.
  const useDeviceLocation = async () => {
    setLocating(true);
    setLocationIssue("");
    try {
      const position = await requestDeviceLocation();
      setForm((current) => ({ ...current, location_source: "gps", latitude: position.latitude, longitude: position.longitude }));
      setError("");
    } catch (issue) {
      setLocationIssue(`location_${["denied", "timeout", "unsupported"].includes(issue?.message) ? issue.message : "unavailable"}`);
      setForm((current) => ({ ...current, location_source: "manual" }));
    } finally {
      setLocating(false);
    }
  };
  // Location already allowed for this site (e.g. earlier visit): use it
  // quietly. Never opens a new permission prompt by itself.
  useEffect(() => {
    // Only for a profile with no saved place: a city chosen earlier is kept.
    const savedPlace = String(preference?.city || "").trim() || String(preference?.country || "").trim() || validCoordinates(preference?.latitude, preference?.longitude);
    if (savedPlace || usesDevice || form.location_source === "gps") return undefined;
    let active = true;
    (async () => {
      if (await locationPermissionState() !== "granted") return;
      try {
        const position = await requestDeviceLocation({ timeout: 10000 });
        if (active) setForm((current) => ({ ...current, location_source: "gps", latitude: position.latitude, longitude: position.longitude }));
      } catch { /* the detected or typed city stays in use */ }
    })();
    return () => { active = false; };
  }, []);
  const NextIcon = isArabic ? ArrowLeft : ArrowRight;
  const BackIcon = isArabic ? ArrowRight : ArrowLeft;

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const [savingLocation, setSavingLocation] = useState(false);
  const locationDirty = Boolean(onSaveLocation) && locationChanged(form, preference, DEFAULT_PROFILE);
  const saveLocation = async () => {
    if (!usesDevice && (!String(form.city || "").trim() || !String(form.country || "").trim())) { setError(t(language, "locationNeedCity")); return false; }
    if (!validPrayerMethod(form.calculation_method)) { setError(t(language, "prayerMethodRequired")); return false; }
    setSavingLocation(true);
    setError("");
    setErrorDetail("");
    try {
      await onSaveLocation(Object.fromEntries(LOCATION_KEYS
        .filter((key) => !(["latitude", "longitude"].includes(key) && !validCoordinates(form.latitude, form.longitude)))
        .map((key) => [key, typeof form[key] === "string" ? form[key].trim() : form[key]])));
      return true;
    } catch (issue) {
      const info = logSaveError("location save", issue, LOCATION_KEYS);
      setError(info.offline ? info.message : t(language, "fingerprintSaveError"));
      setErrorDetail(info.offline ? "" : info.detail);
      return false;
    } finally {
      setSavingLocation(false);
    }
  };
  // Leaving with a changed, unsaved location: «موافق» saves it and goes on,
  // «إلغاء» stays here. Used by «عرض مسار اليوم» and by the bottom tabs.
  const confirmLeave = async () => {
    if (!locationDirty) return true;
    if (!window.confirm(t(language, "fingerprintLeaveConfirm"))) return false;
    return saveLocation();
  };
  useEffect(() => {
    registerLeaveGuard?.(locationDirty ? confirmLeave : null);
    return () => registerLeaveGuard?.(null);
  });
  // The day may end after midnight (up to 06:00): 14:00 → 02:00 is 12 hours.
  const dayMinutes = dayLengthMinutes(form.day_start_time, form.day_end_time);
  const fixedMinutes = useMemo(() => {
    const commitment = form.commitment_type === "none" ? 0 : minutesBetween(form.commitment_start_time, form.commitment_end_time);
    const commute = form.commitment_type === "none" ? 0 : Number(form.commute_minutes || 0) * 2;
    const meals = ["breakfast", "lunch", "dinner"].reduce(
      (sum, meal) => sum + (form[`reserve_${meal}`] ? Number(form[`${meal}_duration_minutes`] || 0) : 0),
      0
    );
    return commitment + commute + meals + (form.reserve_family_time ? Number(form.family_duration_minutes || 0) : 0);
  }, [form]);
  const flexibleMinutes = Math.max(0, dayMinutes - fixedMinutes - Number(form.target_buffer_minutes || 0));

  const validateStep = () => {
    if (step === 1 && !validPrayerMethod(form.calculation_method)) return "prayerMethodRequired";
    if (step === 1 && ((!usesDevice && (!String(form.city || "").trim() || !String(form.country || "").trim())) || dayMinutes < 180)) return "fingerprintRhythmError";
    if (step === 2 && form.commitment_type !== "none" && minutesBetween(form.commitment_start_time, form.commitment_end_time) < 30) return "fingerprintCommitmentError";
    return "";
  };

  const goNext = () => {
    const issue = validateStep();
    if (issue) {
      setError(t(language, issue));
      return;
    }
    setError("");
    setStep((current) => Math.min(4, current + 1));
  };

  const submit = async () => {
    if (!validPrayerMethod(form.calculation_method)) { setStep(1); setError(t(language, "prayerMethodRequired")); return; }
    setSaving(true);
    setError("");
    setErrorDetail("");
    try {
      const profileValues = Object.fromEntries(
        Object.keys(DEFAULT_PROFILE).map((key) => [key, form[key]]).filter(([key, value]) => !(["latitude", "longitude"].includes(key) && !validCoordinates(form.latitude, form.longitude)) && value !== undefined)
      );
      await onSave({
        ...profileValues,
        sleep_start_time: form.day_end_time,
        language,
        onboarding_complete: true,
        profile_version: 1,
      });
    } catch (issue) {
      // Keep the real reason: logged for diagnosis and shown under the message.
      const info = logSaveError("fingerprint save", issue, Object.keys(DEFAULT_PROFILE));
      setError(info.offline ? info.message : t(language, "fingerprintSaveError"));
      setErrorDetail(info.offline ? "" : info.detail);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="planner-main fingerprint-main">
      <section className="fingerprint-intro">
        <div>
          <span className="section-kicker">{t(language, "fingerprintKicker")}</span>
          <h1>{t(language, "fingerprintTitle")}</h1>
          <p>{t(language, "fingerprintDescription")}</p>
        </div>
        {preference?.onboarding_complete && (
          <button className="planner-secondary" type="button" onClick={async () => { if (await confirmLeave()) onOpenPlanner(); }}>
            <CalendarClock size={18} />{t(language, "openDayPath")}
          </button>
        )}
      </section>

      <div className="fingerprint-layout">
        <section className="fingerprint-builder" aria-labelledby="fingerprint-step-title">
          <header className="fingerprint-progress">
            {[1, 2, 3, 4].map((number) => (
              <button type="button" key={number} className={number === step ? "active" : number < step ? "complete" : ""} onClick={() => number < step && setStep(number)}>
                <span>{number < step ? <Check size={13} /> : number}</span>
                <strong>{t(language, `fingerprintStep_${number}`)}</strong>
              </button>
            ))}
          </header>

          <div className="fingerprint-form">
            {step === 1 && (
              <section className="fingerprint-step">
                <header><span><MapPin size={18} /></span><div><h2 id="fingerprint-step-title">{t(language, "fingerprintRhythmTitle")}</h2><p>{t(language, "fingerprintRhythmDescription")}</p></div></header>
                <div className="fingerprint-field-grid">
                  <div className="fingerprint-location" role="group" aria-label={t(language, "locationTitle")}>
                    {usesDevice
                      ? <p className="fingerprint-location-status" role="status"><Navigation size={16} /><span><strong>{t(language, "locationUsing")}</strong><small dir="ltr">{Number(form.latitude).toFixed(2)}, {Number(form.longitude).toFixed(2)}</small></span></p>
                      : <p className="fingerprint-location-status"><MapPin size={16} /><span><strong>{t(language, "locationTitle")}</strong><small>{t(language, "locationExplain")}</small></span></p>}
                    <div className="fingerprint-location-actions">
                      <button type="button" className="planner-primary" onClick={useDeviceLocation} disabled={locating}>{locating ? <Loader2 size={16} className="spin" /> : <Navigation size={16} />}{t(language, usesDevice ? "locationRefresh" : "locationUse")}</button>
                      {usesDevice && <button type="button" className="planner-secondary" onClick={() => update("location_source", "manual")}>{t(language, "locationManual")}</button>}
                    </div>
                    {locationIssue && <p className="composer-error" role="alert">{t(language, locationIssue)}</p>}
                  </div>
                  {!usesDevice && <>
                  <label className="planner-field"><span>{t(language, "fingerprintCity")}</span><input value={form.city} onChange={(event) => update("city", event.target.value)} /></label>
                  <label className="planner-field"><span>{t(language, "fingerprintCountry")}</span><input value={form.country} onChange={(event) => { const country = event.target.value; setForm((current) => ({ ...current, country, ...(methodChosen ? {} : { calculation_method: methodForCountry(country) }) })); }} /></label>
                  {detected.place && form.city === detected.place.city && form.country === detected.place.country && <small className="fingerprint-detected-hint" role="status" style={{ gridColumn: "1 / -1", opacity: 0.8 }}>{t(language, "locationDetectedHint")}</small>}
                  </>}
                  {locationDirty && (
                    <div className="fingerprint-save-location" style={{ gridColumn: "1 / -1" }}>
                      <button type="button" className="planner-primary" onClick={saveLocation} disabled={savingLocation}>{savingLocation ? <Loader2 size={16} className="spin" /> : <MapPin size={16} />}{t(language, "fingerprintSaveLocation")}</button>
                      <small>{t(language, "fingerprintSaveLocationHint")}</small>
                    </div>
                  )}
                  <label className="planner-field"><span>{t(language, "prayerMethodLabel")}</span><select value={form.calculation_method} onChange={(event) => { setMethodChosen(true); update("calculation_method", event.target.value === "" ? "" : Number(event.target.value)); }}>
                    <option value="">{t(language, "prayerMethodRequired")}</option>
                    {prayerMethods.map(([id, en, ar]) => <option key={id} value={id}>{isArabic ? ar : en}</option>)}
                  </select></label>
                  {(() => {
                    // AUDIT.md A-19: a new country suggests its usual method (never applied silently).
                    const usual = knownMethodForCountry(form.country);
                    const method = prayerMethods.find(([id]) => id === usual);
                    if (usesDevice || usual === null || !method || Number(form.calculation_method) === usual) return null;
                    return (
                      <p className="fingerprint-method-suggestion" role="status" style={{ gridColumn: "1 / -1" }}>
                        <span>{t(language, "methodSuggestion", { country: form.country.trim(), method: isArabic ? method[2] : method[1] })}</span>
                        <button type="button" className="planner-secondary" onClick={() => { setMethodChosen(true); update("calculation_method", usual); }}>{t(language, "methodSuggestionUse")}</button>
                      </p>
                    );
                  })()}
                  {onLatitudeRuleChange && <label className="planner-field"><span>{t(language, "latitudeRuleLabel")}</span><select value={latitudeRule === null ? "3" : String(latitudeRule)} onChange={(event) => onLatitudeRuleChange(event.target.value)} aria-describedby="latitude-rule-hint">
                    <option value="3">{t(language, "latitudeRule_default")}</option>
                    {[1, 2, 0].map((rule) => <option key={rule} value={rule}>{t(language, `latitudeRule_${rule}`)}</option>)}
                  </select><small id="latitude-rule-hint">{t(language, "latitudeRuleHint")}</small></label>}
                  {onAsrSchoolChange && <label className="planner-field"><span>{t(language, "asrSchoolLabel")}</span><select value={String(asrSchool === 1 ? 1 : 0)} onChange={(event) => onAsrSchoolChange(event.target.value)} aria-describedby="asr-school-hint">
                    <option value="0">{t(language, "asrSchool_0")}</option>
                    <option value="1">{t(language, "asrSchool_1")}</option>
                  </select><small id="asr-school-hint">{t(language, "asrSchoolHint")}</small></label>}
                  <label className="planner-field"><span>{t(language, "fingerprintDayStart")}</span><TimeField value={form.day_start_time} language={language} onChange={(value) => update("day_start_time", value)} /></label>
                  <label className="planner-field"><span>{t(language, "fingerprintDayEnd")}</span><TimeField value={form.day_end_time} language={language} onChange={(value) => update("day_end_time", value)} /></label>
                </div>
                <div className="fingerprint-prayer-note"><ShieldCheck size={18} /><span><strong>{t(language, "fingerprintPrayerAnchor")}</strong><small>{t(language, "fingerprintFajrPreview", { time: form.city.trim().toLowerCase() === (preference?.city || "Cairo").trim().toLowerCase() && form.country.trim().toLowerCase() === (preference?.country || "Egypt").trim().toLowerCase() ? prayerTimes.Fajr || "--:--" : "--:--" })}</small></span></div>
              </section>
            )}

            {step === 2 && (
              <section className="fingerprint-step">
                <header><span><CalendarClock size={18} /></span><div><h2 id="fingerprint-step-title">{t(language, "fingerprintCommitmentsTitle")}</h2><p>{t(language, "fingerprintCommitmentsDescription")}</p></div></header>
                <ChoiceGroup label={t(language, "fingerprintMainCommitment")} value={form.commitment_type} options={COMMITMENTS} language={language} labelPrefix="commitment" onChange={(value) => update("commitment_type", value)} />
                {form.commitment_type !== "none" && (
                  <div className="fingerprint-commitment-times">
                    <label className="planner-field"><span>{t(language, "from")}</span><TimeField value={form.commitment_start_time} language={language} onChange={(value) => update("commitment_start_time", value)} /></label>
                    <label className="planner-field"><span>{t(language, "to")}</span><TimeField value={form.commitment_end_time} language={language} onChange={(value) => update("commitment_end_time", value)} /></label>
                    <label className="planner-field"><span>{t(language, "fingerprintCommute")}</span><select value={form.commute_minutes} onChange={(event) => update("commute_minutes", Number(event.target.value))}>{[0, 15, 30, 45, 60, 90].map((minutes) => <option key={minutes} value={minutes}>{minutes ? t(language, "minutes", { value: minutes }) : t(language, "fingerprintNoCommute")}</option>)}</select></label>
                  </div>
                )}
                <div className="fingerprint-reservations">
                  <ReservationRow icon={Coffee} title={t(language, "fingerprintBreakfast")} enabled={form.reserve_breakfast} time={form.breakfast_time} duration={form.breakfast_duration_minutes} language={language} onToggle={(value) => update("reserve_breakfast", value)} onTime={(value) => update("breakfast_time", value)} onDuration={(value) => update("breakfast_duration_minutes", value)} />
                  <ReservationRow icon={Utensils} title={t(language, "fingerprintLunch")} enabled={form.reserve_lunch} time={form.lunch_time} duration={form.lunch_duration_minutes} language={language} onToggle={(value) => update("reserve_lunch", value)} onTime={(value) => update("lunch_time", value)} onDuration={(value) => update("lunch_duration_minutes", value)} />
                  <ReservationRow icon={Utensils} title={t(language, "fingerprintDinner")} enabled={form.reserve_dinner} time={form.dinner_time} duration={form.dinner_duration_minutes} language={language} onToggle={(value) => update("reserve_dinner", value)} onTime={(value) => update("dinner_time", value)} onDuration={(value) => update("dinner_duration_minutes", value)} />
                  <ReservationRow icon={Home} title={t(language, "fingerprintFamily")} enabled={form.reserve_family_time} time={form.family_time} duration={form.family_duration_minutes} language={language} onToggle={(value) => update("reserve_family_time", value)} onTime={(value) => update("family_time", value)} onDuration={(value) => update("family_duration_minutes", value)} />
                </div>
              </section>
            )}

            {step === 3 && (
              <section className="fingerprint-step">
                <header><span><Zap size={18} /></span><div><h2 id="fingerprint-step-title">{t(language, "fingerprintEnergyTitle")}</h2><p>{t(language, "fingerprintEnergyDescription")}</p></div></header>
                <ChoiceGroup label={t(language, "fingerprintPeakQuestion")} value={form.peak_energy_anchor} options={PEAK_ANCHORS} language={language} labelPrefix="energyAnchor" onChange={(value) => update("peak_energy_anchor", value)} />
                <ChoiceGroup label={t(language, "fingerprintLowQuestion")} value={form.low_energy_anchor} options={LOW_ANCHORS} language={language} labelPrefix="energyAnchor" onChange={(value) => update("low_energy_anchor", value)} />
                <fieldset className="fingerprint-choice-group compact">
                  <legend>{t(language, "fingerprintDeepSession")}</legend>
                  <div>{[45, 60, 90, 120].map((minutes) => <button type="button" key={minutes} className={Number(form.deep_work_session_minutes) === minutes ? "active" : ""} aria-pressed={Number(form.deep_work_session_minutes) === minutes} onClick={() => update("deep_work_session_minutes", minutes)}><Target size={16} /><span>{t(language, "minutes", { value: minutes })}</span>{Number(form.deep_work_session_minutes) === minutes && <Check size={14} />}</button>)}</div>
                </fieldset>
              </section>
            )}

            {step === 4 && (
              <section className="fingerprint-step">
                <header><span><Sparkles size={18} /></span><div><h2 id="fingerprint-step-title">{t(language, "fingerprintStyleTitle")}</h2><p>{t(language, "fingerprintStyleDescription")}</p></div></header>
                <ChoiceGroup label={t(language, "fingerprintStyleQuestion")} value={form.planning_style} options={PLAN_STYLES} language={language} labelPrefix="planningStyle" onChange={(value) => update("planning_style", value)} />
                <fieldset className="fingerprint-choice-group compact">
                  <legend>{t(language, "fingerprintBufferQuestion")}</legend>
                  <div>{[30, 60, 90, 120].map((minutes) => <button type="button" key={minutes} className={Number(form.target_buffer_minutes) === minutes ? "active" : ""} aria-pressed={Number(form.target_buffer_minutes) === minutes} onClick={() => update("target_buffer_minutes", minutes)}><TimerReset size={16} /><span>{t(language, "minutes", { value: minutes })}</span>{Number(form.target_buffer_minutes) === minutes && <Check size={14} />}</button>)}</div>
                </fieldset>
                <div className="fingerprint-ready"><ShieldCheck size={22} /><span><strong>{t(language, "fingerprintReadyTitle")}</strong><small>{t(language, "fingerprintReadyDescription")}</small></span></div>
              </section>
            )}

            {error && <p className="habit-form-error fingerprint-error" role="alert">{error}{errorDetail && <small className="fingerprint-error-detail" dir="ltr" style={{ display: "block", opacity: 0.8, marginTop: 4, wordBreak: "break-word" }}>{errorDetail}</small>}</p>}
            <footer className="fingerprint-actions">
              {step > 1 ? <button className="planner-secondary" type="button" onClick={() => { setError(""); setStep((current) => current - 1); }}><BackIcon size={17} />{t(language, "back")}</button> : <span />}
              {step < 4 ? <button className="planner-primary" type="button" onClick={goNext}>{t(language, "fingerprintContinue")}<NextIcon size={17} /></button> : <button className="planner-primary" type="button" disabled={saving} onClick={submit}>{saving ? <Loader2 className="spin" size={17} /> : <Check size={17} />}{t(language, preference?.onboarding_complete ? "fingerprintUpdate" : "fingerprintSave")}</button>}
            </footer>
          </div>
        </section>

        <aside className="fingerprint-preview" aria-label={t(language, "fingerprintPreview") }>
          <header><span><Navigation size={18} /></span><div><small>{t(language, "fingerprintPreview")}</small><strong>{t(language, "fingerprintPreviewTitle")}</strong></div></header>
          <div className="fingerprint-day-span">
            <time>{form.day_start_time}</time><span><i style={{ width: `${Math.min(100, Math.max(8, dayMinutes / 14.4))}%` }} /></span><time>{form.day_end_time}</time>
          </div>
          <dl>
            <div><dt>{t(language, "fingerprintPeakLabel")}</dt><dd><Zap size={14} />{t(language, `energyAnchor_${form.peak_energy_anchor}`)}</dd></div>
            <div><dt>{t(language, "fingerprintCommitmentLabel")}</dt><dd><CalendarClock size={14} />{t(language, `commitment_${form.commitment_type}`)}</dd></div>
            <div><dt>{t(language, "fingerprintStyleLabel")}</dt><dd><Sparkles size={14} />{t(language, `planningStyle_${form.planning_style}`)}</dd></div>
          </dl>
          <div className="fingerprint-capacity">
            <span><small>{t(language, "fingerprintFixedTime")}</small><strong>{Math.round(fixedMinutes / 30) / 2} {t(language, "fingerprintHoursShort")}</strong></span>
            <span><small>{t(language, "fingerprintFlexibleTime")}</small><strong>{Math.round(flexibleMinutes / 30) / 2} {t(language, "fingerprintHoursShort")}</strong></span>
          </div>
          <p><ShieldCheck size={15} />{t(language, "fingerprintPreviewNote")}</p>
        </aside>
      </div>

    </main>
  );
}
