import { useEffect, useRef, useState } from "react";
import { Check, Minimize2, Pause, Play, SkipForward, X } from "lucide-react";
import TaskIcon from "@/components/TaskIcon";
import { feedback } from "@/lib/feedback";
import { habitQuickAmounts } from "@/lib/habitOutcome";
import { t } from "@/lib/i18n";
import { formatClock, routineStepKind, stepSecondsLeft } from "@/lib/routine";

// Routine mode (Routinery): one step at a time, full screen, with a timer for
// the step's planned length. «تم» finishes the step and moves straight to the
// next; a habit offers «أتممته» or «الحد الأدنى». The time running out never
// marks anything done by itself. Keeps the screen awake while it is open.
export default function RoutinePlayer({ steps, title, language, habitsById = new Map(), onCompleteStep, onClose }) {
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState([]);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [pausedAt, setPausedAt] = useState(null);
  const [pausedMs, setPausedMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const primary = useRef(null);
  const opener = useRef(typeof document === "undefined" ? null : document.activeElement);
  const warned = useRef(false);
  const done = index >= steps.length;
  const step = steps[index];

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  // The screen stays on while the routine runs (where the browser allows it).
  useEffect(() => {
    let lock = null;
    let cancelled = false;
    const request = async () => {
      try { if (!cancelled && navigator.wakeLock && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen"); } catch { /* optional */ }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => { cancelled = true; document.removeEventListener("visibilitychange", request); lock?.release?.().catch(() => {}); };
  }, []);
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => { primary.current?.focus({ preventScroll: true }); warned.current = false; }, [index]);

  const close = () => { onClose(); opener.current?.focus?.(); };
  const effectiveNow = pausedAt ?? now;
  const secondsLeft = step ? stepSecondsLeft(step, startedAt, effectiveNow, pausedMs) : 0;
  const totalSeconds = step ? Math.max(1, (step.end - step.start) * 60) : 1;
  const fraction = Math.min(1, Math.max(0, 1 - secondsLeft / totalSeconds));
  const timeUp = secondsLeft <= 0;
  useEffect(() => {
    if (timeUp && !warned.current && step) { warned.current = true; feedback("tap"); }
  }, [timeUp, step?.id]);

  const elapsedMinutes = () => Math.max(1, Math.round((effectiveNow - startedAt - pausedMs) / 60000));
  const next = (wasDone) => {
    if (wasDone) setFinished((list) => [...list, { id: step.id, minutes: elapsedMinutes(), prayer: step.kind === "prayer" }]);
    setIndex((value) => value + 1);
    setStartedAt(Date.now());
    setPausedAt(null);
    setPausedMs(0);
  };
  const complete = async (how = "full") => {
    if (busy || !step) return;
    setBusy(true);
    try {
      await onCompleteStep(step, { minutes: elapsedMinutes(), how });
      next(true);
    } finally {
      setBusy(false);
    }
  };
  const togglePause = () => {
    if (pausedAt) { setPausedMs((value) => value + (Date.now() - pausedAt)); setPausedAt(null); }
    else setPausedAt(Date.now());
  };

  const kind = step ? routineStepKind(step) : "simple";
  const habit = kind === "habit" ? habitsById.get(step.sourceHabitId) : null;
  const quick = habit ? habitQuickAmounts(habit) : null;
  const circumference = 2 * Math.PI * 54;
  const finishedMinutes = finished.reduce((sum, item) => sum + item.minutes, 0);

  return (
    <div className="routine-layer" role="dialog" aria-modal="true" aria-labelledby="routine-title">
      <div className="routine-screen">
        <header className="routine-top">
          <button type="button" className="planner-icon-button routine-close" onClick={close} aria-label={t(language, "routineClose")}><X size={20} aria-hidden="true" /></button>
          <div>
            <h2 id="routine-title">{title}</h2>
            {!done && <small>{t(language, "routineStepOf", { current: index + 1, total: steps.length })}</small>}
          </div>
        </header>
        <ol className="routine-progress" aria-hidden="true">
          {steps.map((item, position) => (
            <li key={item.id} className={position < index ? "is-past" : position === index ? "is-current" : ""}>
              <span style={position === index ? { transform: `scaleX(${fraction})` } : undefined} />
            </li>
          ))}
        </ol>

        {done ? (
          <section className="routine-finished" aria-live="polite">
            <span className="routine-finished-mark"><Check size={40} className="draw-check" aria-hidden="true" /></span>
            <h3>{t(language, "routineFinishedTitle", { title })}</h3>
            <p>{t(language, "routineFinishedStats", { done: finished.length, total: steps.length, minutes: finishedMinutes })}</p>
            {finished.some((item) => item.prayer) && <p className="routine-accepted">{t(language, "routineAccepted")}</p>}
            <button ref={primary} type="button" className="planner-primary" onClick={close}>{t(language, "routineBack")}</button>
          </section>
        ) : (
          <section className="routine-step" key={step.id} aria-live="polite">
            <span className="routine-icon"><TaskIcon icon={step.icon} size={26} /></span>
            <h3>{step.title}</h3>
            {(step.minimumVersion || habit) && <p className="routine-hint">{habit ? t(language, "routineHabitTarget", { full: quick.full, minimum: quick.minimum }) : step.minimumVersion}</p>}
            <div className={`routine-timer ${timeUp ? "is-up" : ""} ${pausedAt ? "is-paused" : ""}`} role="timer" aria-label={timeUp ? t(language, "routineTimeUp") : t(language, "routineTimeLeft", { time: formatClock(secondsLeft) })}>
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle className="routine-timer-track" cx="60" cy="60" r="54" />
                <circle className="routine-timer-fill" cx="60" cy="60" r="54" strokeDasharray={circumference} strokeDashoffset={circumference * fraction} />
              </svg>
              <span dir="ltr">{timeUp ? `+${formatClock(secondsLeft)}` : formatClock(secondsLeft)}</span>
              <small>{timeUp ? t(language, "routineTimeUp") : pausedAt ? t(language, "routinePaused") : ""}</small>
            </div>
            <div className="routine-actions">
              <button ref={primary} type="button" className="planner-primary routine-done" disabled={busy} onClick={() => complete("full")}><Check size={20} aria-hidden="true" />{t(language, habit ? "routineDoneFull" : "routineDone")}</button>
              {habit && quick.hasDistinctMinimum && <button type="button" className="planner-secondary" disabled={busy} onClick={() => complete("minimum")}><Minimize2 size={17} aria-hidden="true" />{t(language, "routineMinimum", { value: quick.minimum })}</button>}
              <div className="routine-secondary">
                <button type="button" className="planner-secondary" onClick={togglePause} aria-pressed={Boolean(pausedAt)}>{pausedAt ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}{t(language, pausedAt ? "routineResume" : "routinePause")}</button>
                <button type="button" className="planner-secondary" onClick={() => next(false)}><SkipForward size={17} aria-hidden="true" className="routine-skip-icon" />{t(language, "routineSkip")}</button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

// The button that offers the routine when one starts now or soon: «ابدأ
// روتين الصباح · 3 خطوات · 35 د».
export function routineTitle(language, offer) {
  return t(language, `routine_${offer?.station || "any"}`);
}

export function RoutineStartButton({ offer, language, onStart }) {
  if (!offer) return null;
  return (
    <button type="button" className="routine-start" onClick={() => onStart(offer)}>
      <span className="routine-start-icon" aria-hidden="true"><Play size={18} /></span>
      <span className="routine-start-copy">
        <strong>{t(language, "routineStart", { title: routineTitle(language, offer) })}</strong>
        <small>{t(language, "routineMeta", { count: offer.steps.length, minutes: offer.minutes })}</small>
      </span>
    </button>
  );
}
