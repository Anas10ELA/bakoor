import { ArrowLeft, ArrowRight, BedDouble, CalendarDays, Check, Clock3, Moon, Play, Plus, RotateCcw, Share2, Sun, Sunset, X } from "lucide-react";
import TaskIcon from "@/components/TaskIcon";
import TimeReservoir from "@/components/TimeReservoir";
import { useWallClock } from "@/hooks/useWallClock";
import { blockCountdown, formatCountdown } from "@/lib/countdown";
import { taskTone } from "@/lib/taskIcons";
import { freeUntilNextPrayer, getNowState, harvestTime } from "@/lib/nowView";
import { useState } from "react";
import { WEEK_ONE_CHOICES } from "@/lib/weekOne";
import { freeDurationText } from "@/lib/dayGaps";
import { activeDay, minutesToTime } from "@/lib/dayPath";
import { localizeTitle, t } from "@/lib/i18n";
import { routineOffer } from "@/lib/routine";
import { RoutineStartButton } from "@/components/RoutineStart";

export function PrayerWindowHeader({ window, now, language, source, approved, free = null }) {
  const previous = window?.previous;
  const next = window?.next;
  const label = previous && next
    ? t(language, "nowBetween", { from: t(language, `prayer${previous.key}`), to: t(language, `prayer${next.key}`) })
    : previous ? t(language, "nowAfterIsha") : next ? t(language, "nowBeforeFajr") : t(language, "nowToday");
  const Icon = !previous || previous.key === "Isha" ? Moon : previous.key === "Maghrib" ? Sunset : Sun;
  return <header className="now-period">
    <div className="now-period-meta"><span><Icon size={18} />{t(language, "nowMoment")}</span><time dir="ltr">{now.toLocaleTimeString(language === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })}</time></div>
    <h1>{label}</h1>
    {window && <div className="now-period-track" aria-hidden="true"><span style={{ width: `${window.progress * 100}%` }} /></div>}
    <div className="now-period-details">
      {next ? <span>{t(language, "nowNextPrayer", { prayer: t(language, `prayer${next.key}`) })} <time dir="ltr">{minutesToTime(next.minute)}</time></span> : <span>{t(language, window ? "nowNight" : "prayerUnavailableShort")}</span>}
      {free && <span className="now-free">{free.minutes >= 5 ? t(language, "nowFreeUntil", { prayer: t(language, `prayer${free.prayer}`), time: freeDurationText(free.minutes, language) }) : t(language, "nowFullUntil", { prayer: t(language, `prayer${free.prayer}`) })}</span>}
      {window && <small>{t(language, approved ? "nowSavedTimes" : source === "live" ? "nowLocalTimes" : source === "cache" ? "nowCachedTimes" : "prayerUnavailableShort")}</small>}
    </div>
  </header>;
}

// The day's five prayers as dots: each fills when marked done, and all five
// glow once in turn when the last one is done.
export function PrayerDots({ schedule, completedIds, language, onShare = null }) {
  const prayers = schedule.filter((block) => block.kind === "prayer");
  if (!prayers.length) return null;
  const done = prayers.filter((block) => completedIds.has(block.id)).length;
  const all = done === prayers.length;
  return <div className={`now-prayer-dots ${all ? "all-done" : ""}`} role="img" aria-label={t(language, all ? "prayerDotsAll" : "prayerDotsLabel", { done, total: prayers.length })}>
    {prayers.map((block, index) => <i key={block.id} className={completedIds.has(block.id) ? "is-done" : ""} style={{ "--dot-index": index }} title={block.title} />)}
    {all && <span>{t(language, "prayerDotsAll", { done, total: prayers.length })}</span>}
    {all && onShare && <button type="button" className="share-day-button" onClick={onShare}><Share2 size={15} aria-hidden="true" />{t(language, "shareDay")}</button>}
  </div>;
}

export function CurrentAction({ block, now, complete, language, planDate, onFocus, onToggleComplete, onRecover }) {
  const canFocus = ["task", "fixed"].includes(block.kind);
  const countdown = blockCountdown(block, now, complete, planDate);
  return <section className={`now-action ${complete ? "is-complete" : ""}`} data-block-id={block.id} data-task-tone={taskTone(block.icon, block.kind)} aria-labelledby="now-task-title">
    <div className="now-task-layout">
      <TimeReservoir countdown={countdown} icon={block.icon} kind={block.kind} title={block.title} language={language} />
      <div className="now-task-copy">
        <div className="now-action-label">{t(language, block.kind === "prayer" ? "nowPrayerTime" : "currentTask")}</div>
        <p className="now-task-time"><Clock3 size={16} /><time dir="ltr">{minutesToTime(block.start)} - {minutesToTime(block.end)}</time><span>{t(language, "minutes", { value: block.duration })}</span></p>
        <h2 id="now-task-title">{block.title}</h2>
        {block.isMinimum && <p className="now-minimum">{block.minimumVersion}</p>}
        <p className={`now-countdown ${complete ? "is-done" : ""}`} aria-live="off"><time dir="ltr">{complete ? <Check size={28} aria-hidden="true" className="draw-check" /> : formatCountdown(countdown.remainingSeconds)}</time><span>{t(language, complete ? "nowCompleted" : "blockTimeRemaining")}</span></p>
      </div>
    </div>
    <div className="now-actions">
      {canFocus && !complete && <button type="button" className="now-primary now-focus" onClick={() => onFocus(block)}><Play size={19} />{t(language, "focusNow")}</button>}
      <button type="button" className={`${canFocus || complete ? "now-secondary" : "now-primary"} now-complete`} aria-pressed={complete} onClick={() => onToggleComplete(block)}>
        {complete ? <RotateCcw size={18} /> : <Check size={18} />}{t(language, complete ? "nowUndoCompletion" : "markComplete")}
      </button>
      {block.kind === "task" && !block.sourceHabitId && !complete && <button type="button" className="now-icon-button" onClick={() => onRecover(block)} title={t(language, "couldNotDo")} aria-label={t(language, "couldNotDo")}><RotateCcw size={19} /></button>}
    </div>
    {complete && <p className="now-done" role="status"><Check size={16} />{t(language, "nowCompleted")}</p>}
  </section>;
}

// Launch L2, «احصد يومك»: after Isha, what today's plan got done, and the
// open tasks to tomorrow in one tap (the same move as «لم تُنجز اليوم»).
export function HarvestCard({ harvest, language, onMoveToTomorrow }) {
  const [busy, setBusy] = useState(false);
  if (!harvest?.total) return null;
  const move = async () => {
    if (busy) return;
    setBusy(true);
    try { await onMoveToTomorrow(harvest.open); } finally { setBusy(false); }
  };
  return <section className="now-harvest" aria-labelledby="now-harvest-title">
    <header><Moon size={18} aria-hidden="true" /><h2 id="now-harvest-title">{t(language, "harvestTitle")}</h2></header>
    <p className="now-harvest-score">{t(language, harvest.open.length ? "harvestScore" : "harvestAllDone", { done: harvest.done, total: harvest.total })}</p>
    {harvest.open.length > 0 && <>
      <ul>{harvest.open.slice(0, 3).map((task) => <li key={task.id}>{localizeTitle(task.title, language)}</li>)}{harvest.open.length > 3 && <li className="now-harvest-more">{t(language, "demoCarryMore", { count: harvest.open.length - 3 })}</li>}</ul>
      {onMoveToTomorrow && <button type="button" className="now-secondary now-harvest-move" onClick={move} disabled={busy} aria-busy={busy}><CalendarDays size={18} aria-hidden="true" />{t(language, "harvestMove", { count: harvest.open.length })}</button>}
    </>}
  </section>;
}

// Launch L2: «كيف كان أسبوعك الأول؟», once, from the 7th day.
export function WeekOneCard({ language, onSend, onClose }) {
  const [choice, setChoice] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState("ask");
  const send = async () => {
    if (!choice || state === "sending") return;
    setState("sending");
    try { await onSend(choice, note); setState("sent"); } catch { setState("error"); }
  };
  return <section className="now-week-one" aria-labelledby="now-week-one-title">
    <header><h2 id="now-week-one-title">{t(language, state === "sent" ? "weekOneThanks" : "weekOneTitle")}</h2><button type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={17} /></button></header>
    {state !== "sent" && <>
      <div className="now-week-one-choices" role="radiogroup" aria-label={t(language, "weekOneTitle")}>
        {WEEK_ONE_CHOICES.map((value) => <button type="button" role="radio" key={value} aria-checked={choice === value} className={choice === value ? "active" : ""} onClick={() => setChoice(value)}>{t(language, `weekOne_${value}`)}</button>)}
      </div>
      {choice && <label className="now-week-one-note"><span>{t(language, "weekOneNote")}</span><textarea rows={2} maxLength={400} value={note} onChange={(event) => setNote(event.target.value)} name="week-one-note" /></label>}
      {state === "error" && <p className="gap-sheet-error" role="alert">{t(language, "noteError")}</p>}
      {choice && <button type="button" className="now-primary" onClick={send} disabled={state === "sending"}>{t(language, state === "sending" ? "noteSending" : "noteSend")}</button>}
    </>}
  </section>;
}

export default function NowView({ planDate, schedule, completedIds, approved, dayStart, dayEnd, prayerData, language, onFocus, onToggleComplete, onRecover, onOpenDay, onPlan, onSleep, onReview, onStartRoutine = null, onShareDay = null, bedtime = "", waiting = null, zone = null, harvest = null, onMoveToTomorrow = null, streak = 0, weekOne = null, installCard = null }) {
  // The plan's city clock, not the device's.
  const now = useWallClock(zone);
  // A day that ends after midnight is still "today" until its end (01:30 in
  // a day ending at 02:00 is minute 1530 of yesterday's plan).
  const active = activeDay(now, dayStart, dayEnd);
  const isCurrentPlan = approved && planDate === active.date;
  const minute = active.minute;
  const state = getNowState({ schedule, completedIds, approved: isCurrentPlan, minute, dayStart, dayEnd, timings: prayerData.timings });
  const Arrow = language === "ar" ? ArrowLeft : ArrowRight;
  const windingDown = ["closing", "rest"].includes(state.mode);
  return <main className="now-main" data-mode={state.mode}>
    <PrayerWindowHeader window={isCurrentPlan || prayerData.canSchedule ? state.window : null} now={now} language={language} source={prayerData.source} approved={isCurrentPlan} free={isCurrentPlan ? freeUntilNextPrayer(schedule, minute, state.window) : null} />
    {isCurrentPlan && <PrayerDots schedule={schedule} completedIds={completedIds} language={language} onShare={onShareDay} />}
    {isCurrentPlan && streak >= 2 && <p className="now-streak">{t(language, "streakLine", { count: streak })}</p>}
    {isCurrentPlan && onStartRoutine && <RoutineStartButton offer={routineOffer(schedule, completedIds, minute)} language={language} onStart={onStartRoutine} />}
    {state.current ? <CurrentAction key={state.current.id} block={state.current} now={now} planDate={planDate} complete={completedIds.has(state.current.id)} language={language} onFocus={onFocus} onToggleComplete={onToggleComplete} onRecover={onRecover} /> : <section className="now-empty" aria-labelledby="now-empty-title">
      <span className="now-empty-symbol" aria-hidden="true">{windingDown ? <Moon size={30} /> : state.mode === "unplanned" ? <CalendarDays size={30} /> : <Sun size={30} />}</span>
      <h2 id="now-empty-title">{t(language, state.mode === "unplanned" ? "nowUnplanned" : windingDown ? "nowRestTitle" : "nowSpaceTitle")}</h2>
      <p>{t(language, state.mode === "unplanned" ? "nowUnplannedBody" : windingDown ? "nowRestBody" : "nowSpaceBody")}</p>
      {windingDown && (prayerData.canSchedule || bedtime) && <p className="now-night-times">
        {prayerData.canSchedule && prayerData.timings.Fajr && <span>{t(language, "nowNightTimes", { fajr: "" })}<time dir="ltr">{prayerData.timings.Fajr}</time></span>}
        {/^\d{2}:\d{2}$/.test(bedtime) && <span>{t(language, "nowNightBedtime", { time: "" })}<time dir="ltr">{bedtime}</time></span>}
      </p>}
      {state.mode === "unplanned" && <button type="button" className="now-primary now-plan" onClick={onPlan}><Plus size={19} />{t(language, "nowPlan")}</button>}
      {windingDown && <button type="button" className="now-primary" onClick={onSleep}><BedDouble size={19} />{t(language, "nowSleep")}</button>}
    </section>}
    {state.next && <section className="now-next" data-task-tone={taskTone(state.next.icon, state.next.kind)} aria-label={t(language, "nextTask")}><TaskIcon icon={state.next.icon} size={19} /><div><span>{t(language, "nextTask")}</span><strong>{state.next.title}</strong></div><time dir="ltr">{minutesToTime(state.next.start)}<span aria-hidden="true">–</span>{minutesToTime(state.next.end)}</time></section>}
    {isCurrentPlan && harvestTime(state) && <HarvestCard harvest={harvest} language={language} onMoveToTomorrow={onMoveToTomorrow} />}
    {waiting}
    {weekOne && <WeekOneCard language={language} onSend={weekOne.onSend} onClose={weekOne.onClose} />}
    {installCard}
    {isCurrentPlan && <footer className="now-footer">
      <button type="button" className="now-open-day" onClick={onOpenDay}><CalendarDays size={18} />{t(language, "nowViewDay")}<Arrow size={16} /></button>
      {windingDown && <button type="button" onClick={onReview}>{t(language, "reviewMyDay")}</button>}
      {state.pendingCount > 0 && <small>{t(language, "nowPending", { count: state.pendingCount })}</small>}
    </footer>}
  </main>;
}
