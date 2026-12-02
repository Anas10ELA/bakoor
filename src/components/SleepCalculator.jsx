import { useEffect, useRef, useState } from "react";
import TimeField from "@/components/TimeField";
import { AlarmClock, BedDouble, Check, Clock3, Loader2, MoonStar, Sunrise, TriangleAlert } from "lucide-react";
import { beforeFajrPlan, calculateSleep, clockTime, dayEndForBedtime, formatSleepHours, nextClockDate, nextFajrDate, parseClock, sleepContainsTime } from "@/lib/sleep";
import { deviceTimeZone, isValidTimeZone, zoneDifferenceMinutes, zonedClock } from "@/lib/zonedTime";
import { t } from "@/lib/i18n";
import { usePrayerTimes } from "@/hooks/usePrayerTimes";
import { normalizeRules, readPrayerRules } from "@/lib/prayerRules";
import { prayerLocation } from "@/lib/geolocation";
import { getLocalDate, getTomorrowDate, minuteOfDay } from "@/lib/dayPath";

function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // Also on returning to the app, so a phone woken the next morning shows
    // that day's Fajr at once, not the night before's.
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return now;
}

export default function SleepCalculator({ preference, language, sample = false, zone = null, latitudeRule = null, asrSchool = 0, onSave, onAddNap, onOpenPlanner }) {
  const [mode, setMode] = useState("wake");
  const [bedtime, setBedtime] = useState(preference?.sleep_start_time || "22:30");
  const [wakeTime, setWakeTime] = useState(preference?.sleep_wake_time || "06:00");
  const [duration, setDuration] = useState(preference?.sleep_duration_minutes || 480);
  const [latency, setLatency] = useState(preference?.sleep_latency_minutes ?? 15);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  // "Sleep now until Fajr" is a one-night plan. It is shown on its own card
  // and never changes the usual sleep settings the form saves.
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [napState, setNapState] = useState("idle");
  // The city's clock (the zone prayer times are given in), not the device's.
  const sleepZone = isValidTimeZone(zone) ? zone : deviceTimeZone();
  const deviceNow = useMinuteClock();
  const now = zonedClock(deviceNow, sleepZone);
  const nowMinute = minuteOfDay(now);
  const todayDate = getLocalDate(now);
  const tomorrowDate = getTomorrowDate(now);
  const location = { ...prayerLocation(preference), method: preference?.calculation_method ?? null, sample, latitudeAdjustment: latitudeRule, asrSchool };
  // After midnight the next Fajr is today's, not tomorrow's.
  // Competitive batch C1: the mosque minutes, as in the day.
  const offsets = normalizeRules(preference?.prayer_rules ?? (() => { try { return readPrayerRules(window.localStorage); } catch { return null; } })()).offsets;
  const todayPrayers = usePrayerTimes({ ...location, date: todayDate, offsets });
  const tomorrowPrayers = usePrayerTimes({ ...location, date: tomorrowDate, offsets });
  const fajrDate = nextFajrDate({ nowMinute, todayFajr: todayPrayers.canSchedule ? todayPrayers.timings.Fajr : null, today: todayDate, tomorrow: tomorrowDate });
  const prayerData = fajrDate === todayDate ? todayPrayers : tomorrowPrayers;
  // The entered time is the next time the clock reads it (tonight's bedtime,
  // tomorrow morning's wake-up), so a DST change that night is counted.
  const enteredTime = mode === "wake" ? bedtime : wakeTime;
  const enteredDate = nextClockDate({ nowMinute, minute: parseClock(enteredTime), today: todayDate, tomorrow: tomorrowDate });
  const result = calculateSleep({ mode, time: enteredTime, duration, latency, date: enteredDate, zone: sleepZone });
  const fajr = prayerData.canSchedule && parseClock(prayerData.timings.Fajr) !== null ? prayerData.timings.Fajr : null;
  const overlapsFajr = fajr && sleepContainsTime(result, fajr);
  const fajrPlan = fajr ? beforeFajrPlan({ nowMinute, fajr, duration, latency, now: deviceNow.getTime(), fajrDate, zone: sleepZone }) : null;
  const emergency = emergencyOpen && fajrPlan && !fajrPlan.fitsTonight ? fajrPlan : null;
  // Opened after midnight, the useful answer is "sleep now until Fajr", so it
  // is shown first instead of a bedtime that has already passed.
  const afterMidnight = fajrDate === todayDate && Boolean(fajrPlan) && !fajrPlan.fitsTonight;
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!afterMidnight || autoOpened.current) return;
    autoOpened.current = true;
    setEmergencyOpen(true);
  }, [afterMidnight]);
  // The nap belongs to the day that Fajr opens.
  const napDate = fajrDate;
  const napDhuhr = prayerData.canSchedule ? parseClock(prayerData.timings.Dhuhr) : null;
  const applyBeforeFajr = () => {
    if (!fajrPlan) return;
    if (!fajrPlan.fitsTonight) {
      setEmergencyOpen(true);
      setNapState("idle");
      return;
    }
    setMode("bed");
    update(setWakeTime, fajrPlan.wakeTime);
  };
  const addNap = async () => {
    if (!emergency || !onAddNap || napDhuhr === null || napState === "saving") return;
    setNapState("saving");
    try {
      // Right after the Dhuhr prayer block (40 minutes from the adhan).
      const start = napDhuhr + 40;
      await onAddNap({ date: napDate, start: clockTime(start), end: clockTime(start + emergency.napMinutes), minutes: emergency.napMinutes, title: t(language, "sleepNapTitle") });
      setNapState("added");
    } catch {
      setNapState("error");
    }
  };
  const napDayLabel = t(language, napDate === todayDate ? "sleepDayToday" : "sleepDayTomorrow");
  const update = (setter, value) => { setter(value); setSaved(false); setError(""); };
  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    if (result) {
      setBedtime(result.bedtime);
      setWakeTime(result.wakeTime);
    }
    update(setMode, nextMode);
  };

  const save = async () => {
    if (!result || saving) return;
    setSaving(true);
    setError("");
    try {
      // The saved bedtime also ends the planned day, so the plan and the
      // sleep calculator agree.
      const dayEnd = dayEndForBedtime(result.bedtime, todayPrayers.canSchedule ? todayPrayers.timings.Isha : null, preference?.day_start_time || "04:00");
      await onSave({ sleep_start_time: result.bedtime, sleep_wake_time: result.wakeTime, sleep_duration_minutes: result.duration, sleep_latency_minutes: result.latency, ...(dayEnd ? { day_end_time: dayEnd } : {}) });
      setSaved(true);
    } catch { setError(t(language, "sleepSaveError")); }
    finally { setSaving(false); }
  };

  // The one-night plan: sleep now until Fajr, then a nap that can be added to
  // the day's path in one tap.
  const emergencyCard = emergency && <div className="sleep-nap-plan sleep-emergency" role="status">
    <MoonStar size={16} />
    <span>
      {emergency.tooLate
        ? <strong>{t(language, "sleepTooLateForSleep")}</strong>
        : <strong>{t(language, "sleepEmergencyPlan", { bed: emergency.bedtime, wake: emergency.wakeTime, hours: formatSleepHours(emergency.sleepMinutes) })}</strong>}
      <small>{t(language, "sleepNapAfterDhuhr", { value: emergency.napMinutes })}</small>
      <small>{t(language, "sleepEmergencyNotSaved")}</small>
      {napState === "error" && <small role="alert">{t(language, "sleepNapError")}</small>}
    </span>
    {onAddNap && napDhuhr !== null && <button type="button" className="planner-secondary" disabled={napState === "saving" || napState === "added"} onClick={addNap}>
      {napState === "saving" ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
      {t(language, napState === "added" ? "sleepNapAdded" : "sleepAddNap", { day: napDayLabel })}
    </button>}
  </div>;

  return <main className="planner-main sleep-main">
    <header className="sleep-heading"><span className="section-kicker">{t(language, "sleepKicker")}</span><h1>{t(language, "sleepTitle")}</h1><p>{t(language, "sleepSubtitle")}</p></header>
    {afterMidnight && emergencyCard}
    <div className="sleep-layout">
      <section className="sleep-controls" aria-label={t(language, "sleepInputs")}>
        <div className="sleep-mode" role="group" aria-label={t(language, "sleepMode")}>
          <button type="button" aria-pressed={mode === "wake"} onClick={() => switchMode("wake")}><Sunrise size={19} />{t(language, "sleepFindWake")}</button>
          <button type="button" aria-pressed={mode === "bed"} onClick={() => switchMode("bed")}><MoonStar size={19} />{t(language, "sleepFindBed")}</button>
        </div>
        {result && <div className="sleep-mobile-answer" aria-live="polite"><div><strong>{t(language, mode === "wake" ? "sleepWakeResult" : "sleepBedResult")}</strong><small>{t(language, result.dayOffset > 0 ? "sleepNextDay" : result.dayOffset < 0 ? "sleepPreviousDay" : "sleepSameDay")}</small></div><time dir="ltr">{result.resultTime}</time></div>}
        <label className="sleep-field"><span>{t(language, mode === "wake" ? "sleepBedInput" : "sleepWakeInput")}</span><TimeField value={mode === "wake" ? bedtime : wakeTime} language={language} step={5} onChange={(value) => update(mode === "wake" ? setBedtime : setWakeTime, value)} /></label>
        <label className="sleep-field"><span>{t(language, "sleepDuration")}<output>{formatSleepHours(duration)} {t(language, "sleepHours")}</output></span><input type="range" min="60" max="720" step="15" value={duration} onChange={(event) => update(setDuration, Number(event.target.value))} /></label>
        <div className="sleep-presets" role="group" aria-label={t(language, "sleepDuration")}>{[420, 480, 540].map((minutes) => <button key={minutes} type="button" aria-pressed={Number(duration) === minutes} onClick={() => update(setDuration, minutes)}>{minutes / 60} {t(language, "sleepHours")}</button>)}</div>
        <label className="sleep-field"><span>{t(language, "sleepLatency")}</span><select value={latency} onChange={(event) => update(setLatency, Number(event.target.value))}>{[0, 5, 10, 15, 20, 30, 45, 60, 90, 120].map((minutes) => <option key={minutes} value={minutes}>{t(language, "minutes", { value: minutes })}</option>)}</select></label>
        <p className="sleep-assumption"><Clock3 size={16} />{t(language, "sleepAssumption")}</p>
      </section>
      <section className="sleep-result" aria-label={t(language, "sleepResult")}>
        {result ? <>
          <span className="sleep-result-icon">{mode === "wake" ? <AlarmClock size={30} /> : <BedDouble size={30} />}</span>
          <h2>{t(language, mode === "wake" ? "sleepWakeResult" : "sleepBedResult")}</h2>
          <div className="sleep-result-time" aria-live="polite"><time dir="ltr">{result.resultTime}</time><span>{t(language, result.dayOffset > 0 ? "sleepNextDay" : result.dayOffset < 0 ? "sleepPreviousDay" : "sleepSameDay")}</span></div>
          <ol className="sleep-sequence">
            <li><BedDouble size={18} /><span>{t(language, "sleepBedInput")}</span><time dir="ltr">{result.bedtime}</time></li>
            <li><MoonStar size={18} /><span>{t(language, "sleepAsleep")}</span><time dir="ltr">{clockTime(result.asleep)}</time></li>
            <li><Sunrise size={18} /><span>{t(language, "sleepWakeInput")}</span><time dir="ltr">{result.wakeTime}</time></li>
          </ol>
          <p className="sleep-total">{t(language, "sleepTotal", { hours: formatSleepHours(result.duration), minutes: result.latency })}</p>
          {result.clockShift !== 0 && <p className="sleep-assumption" role="status"><Clock3 size={16} />{t(language, "sleepClockShift", { hours: formatSleepHours(result.duration) })}</p>}
          {zoneDifferenceMinutes(deviceNow, sleepZone) !== 0 && <p className="sleep-assumption"><Clock3 size={16} />{t(language, "sleepZoneNote", { zone: sleepZone })}</p>}
          <div className={`sleep-fajr ${overlapsFajr ? "has-conflict" : ""}`}>
            {overlapsFajr ? <TriangleAlert size={18} /> : <MoonStar size={18} />}
            <span><strong>{t(language, fajrDate === todayDate ? "sleepFajrToday" : "sleepFajr")}{fajr && <time dir="ltr">{fajr}</time>}</strong><small>{t(language, !fajr ? "sleepFajrUnavailable" : overlapsFajr ? "sleepFajrConflict" : "sleepFajrClear")}</small></span>
            {fajr && <button type="button" onClick={applyBeforeFajr}>{t(language, fajrPlan && !fajrPlan.fitsTonight ? "sleepNowUntilFajr" : "sleepBeforeFajr")}</button>}
          </div>
          {fajrPlan && !fajrPlan.fitsTonight && !emergency && <p className="sleep-nap-plan" role="status"><MoonStar size={16} /><span>{fajrPlan.tooLate
            ? t(language, "sleepTooLateForSleep")
            : <>{t(language, "sleepNowUntilFajr")} (<time dir="ltr">{fajrPlan.bedtime}–{fajrPlan.wakeTime}</time>)</>} · {t(language, "sleepNapAfterDhuhr", { value: fajrPlan.napMinutes })}</span></p>}
          {!afterMidnight && emergencyCard}
          {error && <p role="alert" className="composer-error">{error}</p>}
          <button className="planner-primary sleep-save" disabled={saving || saved} type="button" onClick={save}>{saving ? <Loader2 className="spin" size={18} /> : <Check size={18} />}{t(language, saved ? "sleepSaved" : "sleepSave")}</button>
          <button className="sleep-back" type="button" onClick={onOpenPlanner}>{t(language, "openDayPath")}</button>
        </> : <p role="alert">{t(language, "sleepInvalid")}</p>}
      </section>
    </div>
  </main>;
}
