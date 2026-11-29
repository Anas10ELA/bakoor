import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BedDouble, Check, Loader2, MapPin, MoonStar, Navigation, ShieldCheck, Sparkles } from "lucide-react";
import { usePrayerTimes } from "@/hooks/usePrayerTimes";
import { HABIT_LIBRARY, SLEEP_GOALS, habitFromLibrary, libraryItem, libraryItemAdded } from "@/lib/habitLibrary";
import { localizeTitle, t } from "@/lib/i18n";
import { prayerMethods, validPrayerMethod } from "@/lib/prayerMethods";
import { guessRegion, methodForCountry } from "@/lib/regionDefaults";
import { locationPermissionState, requestDeviceLocation, validCoordinates } from "@/lib/geolocation";
import { INTENTION_KEYS, WAKE_CHOICES, quickStartDay, quickStartProfile, validQuickStartPlace } from "@/lib/quickStart";
import { logSaveError } from "@/lib/saveError";

const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const STEPS = 3;

function deviceZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}

// First run: three short screens (place and prayer times, wake/sleep, one
// intention), then today's proposed path. Everything else in the profile
// keeps its default and can be refined later in "My fingerprint".
export default function QuickStart({ language, preference, habits = [], onFinish }) {
  const isArabic = language === "ar";
  const NextIcon = isArabic ? ArrowLeft : ArrowRight;
  const BackIcon = isArabic ? ArrowRight : ArrowLeft;
  const [step, setStep] = useState(1);
  const [region] = useState(() => guessRegion());
  const [place, setPlace] = useState(() => {
    const saved = preference || {};
    const hasSaved = String(saved.city || "").trim() || validCoordinates(saved.latitude, saved.longitude);
    const gps = saved.location_source === "gps" && validCoordinates(saved.latitude, saved.longitude);
    return {
      city: hasSaved ? saved.city || "" : region.city,
      country: hasSaved ? saved.country || "" : region.country,
      location_source: gps ? "gps" : "manual",
      latitude: gps ? saved.latitude : null,
      longitude: gps ? saved.longitude : null,
      calculation_method: validPrayerMethod(saved.calculation_method) ? Number(saved.calculation_method) : (hasSaved ? methodForCountry(saved.country) : region.method),
    };
  });
  const [methodChosen, setMethodChosen] = useState(() => validPrayerMethod(preference?.calculation_method));
  const [editingPlace, setEditingPlace] = useState(() => !region.known && !String(preference?.city || "").trim());
  const [locating, setLocating] = useState(false);
  const [locationIssue, setLocationIssue] = useState("");
  const [wake, setWake] = useState("before_fajr");
  const [sleepMinutes, setSleepMinutes] = useState(() => (SLEEP_GOALS.includes(Number(preference?.sleep_duration_minutes)) ? Number(preference.sleep_duration_minutes) : 480));
  const [intention, setIntention] = useState(() => INTENTION_KEYS.find((key) => !libraryItemAdded(libraryItem(key), habits)) || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");

  const usesDevice = place.location_source === "gps" && validCoordinates(place.latitude, place.longitude);
  const prayerData = usePrayerTimes({
    city: usesDevice ? "" : place.city,
    country: usesDevice ? "" : place.country,
    latitude: usesDevice ? place.latitude : null,
    longitude: usesDevice ? place.longitude : null,
    method: place.calculation_method,
  });
  const day = useMemo(() => quickStartDay({ wake, sleepMinutes, timings: prayerData.confirmed ? prayerData.timings : {} }), [wake, sleepMinutes, prayerData.confirmed, prayerData.timings]);

  // Location already allowed on this device: use it without a new prompt.
  useEffect(() => {
    if (usesDevice) return undefined;
    let active = true;
    (async () => {
      if (await locationPermissionState() !== "granted") return;
      try {
        const position = await requestDeviceLocation({ timeout: 10000 });
        if (active) setPlace((current) => ({ ...current, location_source: "gps", latitude: position.latitude, longitude: position.longitude }));
      } catch { /* the suggested city stays */ }
    })();
    return () => { active = false; };
  }, []);

  const useDeviceLocation = async () => {
    setLocating(true);
    setLocationIssue("");
    try {
      const position = await requestDeviceLocation();
      setPlace((current) => ({ ...current, location_source: "gps", latitude: position.latitude, longitude: position.longitude }));
    } catch (issue) {
      setLocationIssue(`location_${["denied", "timeout", "unsupported"].includes(issue?.message) ? issue.message : "unavailable"}`);
    } finally {
      setLocating(false);
    }
  };

  const setCountry = (country) => setPlace((current) => ({ ...current, country, ...(methodChosen ? {} : { calculation_method: methodForCountry(country) }) }));

  const next = () => {
    if (step === 1 && (!validQuickStartPlace(place) || !validPrayerMethod(place.calculation_method))) {
      setEditingPlace(true);
      setError(t(language, "quickPlaceRequired"));
      return;
    }
    setError("");
    setStep((current) => Math.min(STEPS, current + 1));
  };

  const finish = async () => {
    setSaving(true);
    setError("");
    setErrorDetail("");
    try {
      const profile = quickStartProfile({ place, day, language, timezone: prayerData.timezone || deviceZone() });
      const item = intention ? libraryItem(intention) : null;
      const newHabits = item && !libraryItemAdded(item, habits) ? [habitFromLibrary(item)] : [];
      await onFinish({ profile, habits: newHabits });
    } catch (issue) {
      const info = logSaveError("quick start save", issue);
      setError(info.offline ? info.message : t(language, "fingerprintSaveError"));
      setErrorDetail(info.offline ? "" : info.detail);
      setSaving(false);
    }
  };

  const placeLabel = usesDevice ? t(language, "myLocation") : [place.city, place.country].filter(Boolean).join(isArabic ? "، " : ", ");

  return (
    <main className="planner-main welcome-main quickstart-main">
      <section className="welcome-card quickstart-card" aria-labelledby="quickstart-title">
        <header>
          <span className="welcome-mark"><Sparkles size={22} /></span>
          <div>
            <span className="section-kicker">{t(language, "quickStep", { step, total: STEPS })}</span>
            <h1 id="quickstart-title">{t(language, `quickTitle_${step}`)}</h1>
            <p>{t(language, `quickDescription_${step}`)}</p>
          </div>
        </header>
        <div className="quickstart-progress" aria-hidden="true">{[1, 2, 3].map((number) => <i key={number} className={number <= step ? "done" : ""} />)}</div>

        {step === 1 && (
          <div className="welcome-step quickstart-place">
            <div className="quickstart-place-summary">
              {usesDevice ? <Navigation size={18} /> : <MapPin size={18} />}
              <strong>{placeLabel || t(language, "quickPlaceUnknown")}</strong>
              <small>{prayerMethods.find(([id]) => id === Number(place.calculation_method))?.[isArabic ? 2 : 1] || ""}</small>
            </div>
            <div className="quickstart-prayers" role="list" aria-label={t(language, "quickTodayTimes")}>
              {PRAYERS.map((key) => (
                <span role="listitem" key={key}><small>{t(language, `prayer${key}`)}</small><time dir="ltr">{prayerData.confirmed ? prayerData.timings[key] || "—" : "--:--"}</time></span>
              ))}
            </div>
            {prayerData.source === "loading" && <p className="quickstart-note"><Loader2 size={14} className="spin" />{t(language, "quickTimesLoading")}</p>}
            {prayerData.source === "unavailable" && validQuickStartPlace(place) && <p className="quickstart-note composer-error">{t(language, "quickTimesUnavailable")}</p>}
            <div className="quickstart-place-actions">
              <button type="button" className="planner-secondary" onClick={useDeviceLocation} disabled={locating}>{locating ? <Loader2 size={16} className="spin" /> : <Navigation size={16} />}{t(language, usesDevice ? "locationRefresh" : "locationUse")}</button>
              <button type="button" className="planner-secondary" aria-expanded={editingPlace} onClick={() => setEditingPlace((value) => !value)}><MapPin size={16} />{t(language, "quickChangePlace")}</button>
            </div>
            {locationIssue && <p className="composer-error" role="alert">{t(language, locationIssue)}</p>}
            {editingPlace && (
              <div className="quickstart-place-fields">
                {usesDevice && <button type="button" className="planner-secondary" onClick={() => setPlace((current) => ({ ...current, location_source: "manual" }))}>{t(language, "locationManual")}</button>}
                {!usesDevice && <>
                  <label className="planner-field"><span>{t(language, "fingerprintCity")}</span><input id="quick-city" value={place.city} onChange={(event) => setPlace((current) => ({ ...current, city: event.target.value }))} /></label>
                  <label className="planner-field"><span>{t(language, "fingerprintCountry")}</span><input id="quick-country" value={place.country} onChange={(event) => setCountry(event.target.value)} /></label>
                </>}
                <label className="planner-field"><span>{t(language, "prayerMethodLabel")}</span><select id="quick-method" value={place.calculation_method} onChange={(event) => { setMethodChosen(true); setPlace((current) => ({ ...current, calculation_method: Number(event.target.value) })); }}>
                  {prayerMethods.map(([id, en, ar]) => <option key={id} value={id}>{isArabic ? ar : en}</option>)}
                </select></label>
              </div>
            )}
            <p className="quickstart-trust"><ShieldCheck size={16} />{t(language, "quickTrust")}</p>
          </div>
        )}

        {step === 2 && (
          <>
            <fieldset className="welcome-step">
              <legend><MoonStar size={18} />{t(language, "quickWakeTitle")}</legend>
              <div className="welcome-options quickstart-three">
                {WAKE_CHOICES.map((choice) => (
                  <button type="button" key={choice} className={wake === choice ? "active" : ""} aria-pressed={wake === choice} onClick={() => setWake(choice)}>
                    <strong>{t(language, `quickWake_${choice}`)}</strong>{wake === choice && <Check size={15} />}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="welcome-step">
              <legend><BedDouble size={18} />{t(language, "welcomeSleepTitle")}</legend>
              <div className="welcome-options">
                {SLEEP_GOALS.map((minutes) => (
                  <button type="button" key={minutes} className={sleepMinutes === minutes ? "active" : ""} aria-pressed={sleepMinutes === minutes} onClick={() => setSleepMinutes(minutes)}>
                    <strong>{t(language, "welcomeSleepHours", { value: minutes / 60 })}</strong>{sleepMinutes === minutes && <Check size={15} />}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="quickstart-result" role="status">
              {day.fromPrayers
                ? t(language, "quickDayResult", { wake: day.sleep_wake_time, bed: day.sleep_start_time, start: day.day_start_time, end: day.day_end_time })
                : t(language, "quickDayFallback", { start: day.day_start_time, end: day.day_end_time })}
            </p>
          </>
        )}

        {step === 3 && (
          <fieldset className="welcome-step">
            <legend><Sparkles size={18} />{t(language, "quickIntentionTitle")}</legend>
            <p>{t(language, "quickIntentionHint")}</p>
            <div className="welcome-options welcome-habits">
              {INTENTION_KEYS.map((key) => {
                const item = HABIT_LIBRARY.find((entry) => entry.key === key);
                const added = libraryItemAdded(item, habits);
                const active = intention === key;
                return (
                  <button type="button" key={key} data-key={key} className={active || added ? "active" : ""} aria-pressed={active} disabled={added} onClick={() => setIntention(active ? "" : key)}>
                    <span><strong>{localizeTitle(item.title, language)}</strong><small>{t(language, "quickMinimum", { value: item.minimum_amount, unit: t(language, `habitUnit_${item.unit}`) })}</small></span>
                    {(active || added) && <Check size={15} />}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {error && <p className="habit-form-error" role="alert">{error}{errorDetail && <small dir="ltr" style={{ display: "block", opacity: 0.8, marginTop: 4, wordBreak: "break-word" }}>{errorDetail}</small>}</p>}
        <footer className="welcome-actions">
          {step > 1 ? <button type="button" className="planner-secondary" onClick={() => { setError(""); setStep((current) => current - 1); }} disabled={saving}><BackIcon size={17} />{t(language, "back")}</button> : <span />}
          {step < STEPS
            ? <button type="button" className="planner-primary welcome-start" onClick={next}>{t(language, step === 1 ? "quickConfirmPlace" : "fingerprintContinue")}<NextIcon size={17} /></button>
            : <button type="button" className="planner-primary welcome-start" onClick={finish} disabled={saving}>{saving ? <Loader2 className="spin" size={18} /> : <Check size={18} />}{t(language, "quickBuildDay")}</button>}
        </footer>
      </section>
    </main>
  );
}
