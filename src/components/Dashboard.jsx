import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import TimeField from "@/components/TimeField";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BellRing,
  BrainCircuit,
  BookOpen,
  BedDouble,
  BriefcaseBusiness,
  CalendarCheck2,
  CalendarDays,
  CalendarClock,
  Car,
  ChefHat,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleCheckBig,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  CircleDollarSign,
  Dumbbell,
  GraduationCap,
  GripVertical,
  Home,
  HeartHandshake,
  HeartPulse,
  Languages,
  Link2,
  LifeBuoy,
  Loader2,
  Lock,
  Laptop,
  LogOut,
  Mail,
  MapPin,
  Minus,
  Minimize2,
  Moon,
  MoonStar,
  Pause,
  Paintbrush,
  Phone,
  Pill,
  Plane,
  Play,
  Plus,
  UserRound,
  Share2,
  Repeat2,
  Target,
  RotateCcw,
  ShowerHead,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Settings as SettingsIcon,
  Sun,
  Sunset,
  Timer,
  Utensils,
  Users,
  WashingMachine,
  NotebookPen,
  WandSparkles,
  X,
  Zap,
  Focus,
  Fingerprint,
  Gauge,
  Lightbulb,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { BakoorLogo } from "@/components/BakoorLogo";
import DayMemoryStatus from "@/components/DayMemoryStatus";
import PrayerDataStatus from "@/components/PrayerDataStatus";
import NowView from "@/components/NowView";
import TaskIcon from "@/components/TaskIcon";
import TimeReservoir from "@/components/TimeReservoir";
import { useWallClock } from "@/hooks/useWallClock";
import { useFocusTimer } from "@/hooks/useFocusTimer";
import { usePersistentFocus } from "@/hooks/usePersistentFocus";
import { canResumeFocus } from "@/lib/focusMemory";
import FocusRecovery from "@/components/FocusRecovery";
import { blockCountdown, countdownState, formatCountdown } from "@/lib/countdown";
import { useDayMemory } from "@/hooks/useDayMemory";
import { buildPlanSnapshot } from "@/lib/dayMemory";
import { buildHabitResultPayload, habitLogCountsAsDone, habitQuickAmounts } from "@/lib/habitOutcome";
import { suggestTaskSetup } from "@/lib/taskAssist";
import { parseQuickTask } from "@/lib/quickAdd";
import { weeklyStats } from "@/lib/habitStats";
import { COMPACT_ROW_HEIGHT, ROW_GUTTER, capsuleHeight, createElasticScale, isCompactBlock } from "@/lib/timelineScale";
import { dayGapModel, gapSlotHeight, stationGaps, usableGap } from "@/lib/dayGaps";
import { CapacityRibbon, GapPill, GapSheet } from "@/components/DayGaps";
import ActionMenu from "@/components/ActionMenu";
import WeekStrip from "@/components/WeekStrip";
import { donePrayers, fivePrayerStreak, prayerDay, readCalendar, recordPrayerDay, writeCalendar } from "@/lib/weekStrip";
import { dayHarvest } from "@/lib/nowView";
import { normalizeRules, readPrayerRules, writePrayerRules } from "@/lib/prayerRules";
import { askWeekOne, closeWeekOne, weekOneRecord } from "@/lib/weekOne";
import { readCachedPlan } from "@/lib/offlineSnapshot";
import { RoutineStartButton, routineTitle } from "@/components/RoutineStart";
import SheetFallback from "@/components/SheetFallback";
import { clock12 } from "@/lib/timeWheel";
import SectionBoundary from "@/components/SectionBoundary";
import DemoCarrySheet from "@/components/DemoCarrySheet";
import InstallCard from "@/components/InstallCard";
import { allPrayersDone, readShareEnabled } from "@/lib/shareCard";
import { routineOffer, routineStepKind } from "@/lib/routine";
import HabitsView, { HabitCheckInDialog } from "@/components/HabitsView";
import { usePrayerTimes } from "@/hooks/usePrayerTimes";
import { effectiveAsrSchool, effectiveLatitudeRule, readAsrSchool, readCityZone, readLatitudeRule, validAsrSchool, validLatitudeAdjustment, writeAsrSchool, writeLatitudeRule } from "@/lib/prayerData";
import { clockChanges as zoneClockChanges, deviceTimeZone, isValidTimeZone, resolvePlanZone, zonedClock } from "@/lib/zonedTime";
import { savedPlanZone } from "@/lib/dayClock";
import { NO_LOCATION, locationPermissionState, locationZoneKey, prayerLocation, requestDeviceLocation, travelledTo } from "@/lib/geolocation";
import { markSent, nextUnsent, readPrayerLead, readPrayerRemindersSetting, readSent, showReminder, upcomingReminders, writePrayerLead, writePrayerRemindersSetting } from "@/lib/reminders";
import { serviceWorkerRegistration } from "@/lib/serviceWorker";
import { localizeMinimumVersion, localizeTitle, t } from "@/lib/i18n";
import { describeSaveError, logSaveError } from "@/lib/saveError";
import { completionMoment, feedback, prewarmFeedback } from "@/lib/feedback";
import { planMove, stepMove } from "@/lib/moveTask";
import { prayerNotDue } from "@/lib/prayerDue";
import { zaidContext, zaidEnabled } from "@/lib/zaid";
import { profileName } from "@/lib/profile";
import { forkPreview, habitCount, habitFromItem, previewHabits, taskFromItem, weekdayOf } from "@/lib/blueprint";
import { inferTaskCategory, inferTaskIcon, taskTone } from "@/lib/taskIcons";
import {
  buildDayPath,
  buildDayPathVariants,
  buildHabitTasks,
  taskDuplicatesHabit,
  buildProfileTimeBlocks,
  buildTaskSuggestions,
  bookingAroundPrayers,
  canPlaceBlock,
  getLocalDate,
  getTomorrowDate,
  lateDayState,
  minutesToTime,
  nextDateAfter,
  pickOverdueToKeep,
  planningNotBefore,
  prayerDurations,
  summarizeOverdue,
  recommendPlanVariant,
  rescueRemainingDay,
  reservationBlock,
  normalizeRecurrenceKey,
  taskBelongsToDate,
  timeToMinutes,
  unfinishedBefore,
  activeDay,
  crossesMidnight,
  dayEndMinutes,
  minuteOnPlanDate,
  prayerMinutes,
  validDayBounds as validDayRange,
} from "@/lib/dayPath";
import "@/planner.css";
import "@/assistants.css";
import "@/now.css";
import "@/time-identity.css";
import "@/now-swiss.css";
import "@/planning-swiss.css";
import "@/recovery.css";
import "@/brand-polish.css";
import "@/polish.css";
import "@/spacing.css";

const DayFingerprint = lazy(() => import("@/components/DayFingerprint"));
const SleepCalculator = lazy(() => import("@/components/SleepCalculator"));
const SettingsView = lazy(() => import("@/components/SettingsView"));
const WelcomeSetup = lazy(() => import("@/components/WelcomeSetup"));
const QuickStart = lazy(() => import("@/components/QuickStart"));
// AUDIT.md A-09: sheets that are not on screen when the app opens load on first use.
const RoutinePlayer = lazy(() => import("@/components/RoutinePlayer"));
const ShareDaySheet = lazy(() => import("@/components/ShareDaySheet"));
const BlueprintShareSheet = lazy(() => import("@/components/BlueprintShareSheet"));
const BlueprintForkSheet = lazy(() => import("@/components/BlueprintForkSheet"));

const ENERGY_OPTIONS = [
  { value: "low", labelKey: "low", hintKey: "lowHint" },
  { value: "medium", labelKey: "medium", hintKey: "mediumHint" },
  { value: "high", labelKey: "high", hintKey: "highHint" },
];

const MINIMUM_DURATION_OPTIONS = [5, 10, 15, 20, 30, 45];
const QUICK_DURATIONS = [15, 30, 45, 60, 90];
const TASK_ANCHORS = ["flexible", "after_fajr", "after_dhuhr", "after_asr", "after_maghrib", "after_isha"];
const PIXELS_PER_MINUTE = 1.22;
const LIVE_PIXELS_PER_MINUTE = 2.1;
const PRAYER_KEYS = {
  Fajr: "prayerFajr",
  Dhuhr: "prayerDhuhr",
  Asr: "prayerAsr",
  Maghrib: "prayerMaghrib",
  Isha: "prayerIsha",
};

function variantForPlanningStyle(style) {
  return { gentle: "minimum", balanced: "balanced", ambitious: "full" }[style] || "balanced";
}

function EnergyMeter({ value, language, compact = false }) {
  const count = { low: 1, medium: 2, high: 3 }[value] || 2;
  return (
    <span className={`energy-meter energy-${value} ${compact ? "compact" : ""}`} aria-label={`${t(language, "requiredEnergy")} ${t(language, value)}`}>
      {[1, 2, 3].map((item) => <Zap key={item} size={compact ? 12 : 15} className={item <= count ? "on" : ""} />)}
    </span>
  );
}

function formatDate(language, date = getLocalDate()) {
  const [year, month, day] = String(date).split("-").map(Number);
  return new Intl.DateTimeFormat(language === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(year, month - 1, day, 12));
}

function formatDuration(minutes, language) {
  if (minutes < 60) return t(language, "minutes", { value: minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest
    ? t(language, "hourMinutes", { hours, minutes: rest })
    : t(language, "hour", { value: hours });
}

const LATE_CHOICE_KEY = "bakoor-late-day-choice";

// The date on which the person last answered the late-day question.
function readLateChoice() {
  try { return window.localStorage.getItem(LATE_CHOICE_KEY) || ""; } catch { return ""; }
}

function writeLateChoice(date) {
  try { window.localStorage.setItem(LATE_CHOICE_KEY, date); } catch { /* the choice still holds for this visit */ }
}

function OverdueReview({ language, overdue, busy, onResolve, onKeepEssential, onDismiss }) {
  const visible = overdue.tasks.slice(0, 6);
  const hidden = overdue.count - visible.length;
  return (
    <section className="overdue-review" aria-labelledby="overdue-review-title">
      <header>
        <span className="overdue-review-icon"><CalendarDays size={19} /></span>
        <div>
          <h2 id="overdue-review-title">{t(language, "welcomeBackTitle")}</h2>
          <p>{t(language, "welcomeBackBody", { count: overdue.count, minutes: formatDuration(overdue.minutes, language) })}</p>
        </div>
        <button type="button" className="planner-icon-button" onClick={onDismiss} title={t(language, "close")} aria-label={t(language, "close")}><X size={17} /></button>
      </header>
      <ul>
        {visible.map((task) => (
          <li key={task.id}>
            <span><strong>{localizeTitle(task.title, language)}</strong><small>{t(language, "overdueFrom", { date: formatDate(language, task.scheduled_date) })} · {formatDuration(Math.max(5, Number(task.duration_minutes || 30)), language)}</small></span>
            <div className="overdue-actions" role="group" aria-label={localizeTitle(task.title, language)}>
              <button type="button" disabled={busy} onClick={() => onResolve([{ task, action: "today" }])}>{t(language, "overdueToday")}</button>
              <button type="button" disabled={busy} onClick={() => onResolve([{ task, action: "tomorrow" }])}>{t(language, "overdueTomorrow")}</button>
              <button type="button" disabled={busy} onClick={() => onResolve([{ task, action: "drop" }])}>{t(language, "overdueDrop")}</button>
            </div>
          </li>
        ))}
      </ul>
      {hidden > 0 && <small className="overdue-more">{t(language, "overdueMore", { count: hidden })}</small>}
      <button type="button" className="planner-primary overdue-keep" disabled={busy} onClick={onKeepEssential}>{busy ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />}{t(language, "keepEssentialOnly")}</button>
    </section>
  );
}

function snapToFive(value) {
  return Math.round(value / 5) * 5;
}

function findRecoveryStart(block, schedule, earliest, dayEnd) {
  const first = Math.ceil(Math.max(earliest, 0) / 5) * 5;
  for (let start = first; start + block.duration <= dayEnd; start += 5) {
    if (canPlaceBlock(block, start, schedule, 0, dayEnd)) return start;
  }
  return null;
}

// The city zone remembered for a city on this device ("" when unknown).
function storedCityZone(city, country) {
  try { return readCityZone(window.localStorage, city, country); } catch { return ""; }
}

function buildRecoverySuggestions(block, schedule, dayEnd, planDate, zone = null) {
  // On the plan's clock (its city), not the device's.
  const now = zonedClock(new Date(), zone || deviceTimeZone());
  const onAxis = planDate ? minuteOnPlanDate(planDate, now) : now.getHours() * 60 + now.getMinutes();
  const currentMinute = Number.isFinite(onAxis) ? Math.max(0, Math.floor(onAxis)) : dayEnd;
  const earliest = Math.max(currentMinute + 5, block.end);
  const nearest = findRecoveryStart(block, schedule, earliest, dayEnd);
  const nextPrayer = schedule.find((item) => item.kind === "prayer" && item.start > currentMinute);
  const afterPrayer = nextPrayer
    ? findRecoveryStart(block, schedule, Math.max(earliest, nextPrayer.end), dayEnd)
    : null;
  return { nearest, afterPrayer, nextPrayer };
}

// One block on the day path. In edit mode a task is lifted by a long press
// (touch) or at once (mouse), follows the finger, and the panel shows where it
// will land while the others slide aside (src/lib/moveTask.js). A swipe that
// starts before the long press ends still scrolls the day.
const LIFT_DELAY = 220;
const LIFT_SLOP = 8;
const SCROLL_EDGE = 56;

function scrollTargetFor(element) {
  const box = element?.closest(".timeline-scroll");
  if (box && box.scrollHeight > box.clientHeight + 1) return box;
  return document.scrollingElement || document.documentElement;
}

function TimelineBlock({ block, editing, layout, displayStart = null, isDragged = false, language, onDrag, onKeyStep }) {
  const element = useRef(null);
  const drag = useRef(null);
  const top = layout.yForMinute(block.start);
  const height = layout.yForMinute(block.end) - top - 4;
  // While another task is dragged, this one shows where it would go.
  const shownStart = displayStart ?? block.start;
  const shownTop = isDragged ? top : layout.yForMinute(shownStart);
  const movable = editing && !block.locked;

  useEffect(() => {
    const node = element.current;
    if (!node) return undefined;
    // Once lifted, the day must not scroll under the finger (React's touch
    // listeners are passive and cannot stop it).
    const hold = (event) => { if (drag.current?.lifted) event.preventDefault(); };
    node.addEventListener("touchmove", hold, { passive: false });
    return () => node.removeEventListener("touchmove", hold);
  }, []);
  useEffect(() => () => {
    window.clearTimeout(drag.current?.timer);
    window.cancelAnimationFrame(drag.current?.frame);
  }, []);

  const update = () => {
    const state = drag.current;
    if (!state?.lifted || !element.current) return;
    const delta = state.lastY - state.startY + (state.scroller.scrollTop - state.startScroll);
    element.current.style.transform = `translateY(${delta}px)`;
    onDrag("move", block.id, state.layout.minuteAtY(state.top + delta));
  };
  // Near the top or bottom edge the day scrolls by itself, faster the closer.
  const autoScroll = () => {
    const state = drag.current;
    if (!state?.lifted) return;
    const page = state.scroller === (document.scrollingElement || document.documentElement);
    const box = page ? { top: 0, bottom: window.innerHeight } : state.scroller.getBoundingClientRect();
    const speed = state.lastY < box.top + SCROLL_EDGE
      ? -Math.ceil((box.top + SCROLL_EDGE - state.lastY) / 6)
      : state.lastY > box.bottom - SCROLL_EDGE ? Math.ceil((state.lastY - box.bottom + SCROLL_EDGE) / 6) : 0;
    if (speed) {
      const before = state.scroller.scrollTop;
      state.scroller.scrollTop = before + speed;
      if (state.scroller.scrollTop !== before) update();
    }
    state.frame = window.requestAnimationFrame(autoScroll);
  };
  const lift = (pointerId) => {
    const state = drag.current;
    if (!state || state.lifted || !element.current) return;
    try { element.current.setPointerCapture(pointerId); } catch { /* the pointer already ended */ }
    state.lifted = true;
    state.scroller = scrollTargetFor(element.current);
    state.startScroll = state.scroller.scrollTop;
    element.current.classList.add("dragging");
    feedback("tap");
    onDrag("start", block.id, block.start);
    state.frame = window.requestAnimationFrame(autoScroll);
  };
  const finish = (commit) => {
    const state = drag.current;
    drag.current = null;
    if (!state) return;
    window.clearTimeout(state.timer);
    window.cancelAnimationFrame(state.frame);
    if (!state.lifted) return;
    element.current?.classList.remove("dragging");
    if (element.current) element.current.style.transform = "";
    onDrag(commit ? "drop" : "cancel", block.id);
  };

  const handlePointerDown = (event) => {
    if (!movable || event.button !== 0) return;
    drag.current = { startY: event.clientY, startX: event.clientX, lastY: event.clientY, top, layout, lifted: false, timer: 0, frame: 0 };
    if (event.pointerType === "touch") {
      const pointerId = event.pointerId;
      drag.current.timer = window.setTimeout(() => lift(pointerId), LIFT_DELAY);
    } else {
      lift(event.pointerId);
    }
  };
  const handlePointerMove = (event) => {
    const state = drag.current;
    if (!state) return;
    state.lastY = event.clientY;
    if (!state.lifted) {
      // Moving before the long press ends is a scroll, not a drag.
      if (Math.hypot(event.clientX - state.startX, event.clientY - state.startY) > LIFT_SLOP) finish(false);
      return;
    }
    update();
  };
  const handleKeyDown = (event) => {
    if (event.key === "Escape" && drag.current) { finish(false); return; }
    if (!movable || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const step = event.shiftKey ? 15 : 5;
    onKeyStep(block.id, event.key === "ArrowDown" ? step : -step);
  };

  const shownEnd = shownStart + block.duration;
  const shifting = displayStart !== null && !isDragged && displayStart !== block.start;
  return (
    <article
      ref={element}
      className={`timeline-block block-${block.color} ${block.locked ? "locked" : "movable"} ${isCompactBlock(block) ? "is-slim" : ""} ${shifting ? "is-shifting" : ""}`}
      style={isCompactBlock(block) ? { top: `${shownTop + ROW_GUTTER / 2}px`, height: `${height + 4 - ROW_GUTTER}px` } : { top: `${shownTop}px`, height: `${height}px` }}
      data-task-tone={taskTone(block.icon, block.kind)}
      data-start={block.start}
      data-end={block.end}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => finish(true)}
      onPointerCancel={() => finish(false)}
      onLostPointerCapture={() => { if (drag.current?.lifted) finish(false); }}
      onContextMenu={movable ? (event) => event.preventDefault() : undefined}
      onKeyDown={handleKeyDown}
      tabIndex={movable ? 0 : -1}
      aria-label={`${block.title} ${t(language, "from")} ${minutesToTime(block.start)} ${t(language, "to")} ${minutesToTime(block.end)}`}
    >
      <div className="timeline-block-accent"><TaskIcon icon={block.icon} size={18} /></div>
      <div className="timeline-block-copy">
        <strong>{block.title}</strong>
        <span dir="ltr">{minutesToTime(shownStart)} – {minutesToTime(shownEnd)}</span>
        {block.isMinimum && block.unscheduledMinutes > 0 && <small className="shortened-left"><Minimize2 size={11} /> {t(language, "shortenedUnscheduled", { value: formatDuration(block.unscheduledMinutes, language) })}</small>}
      </div>
      <div className="timeline-block-state">
        {block.locked ? <Lock size={14} /> : editing ? <GripVertical size={17} /> : <EnergyMeter value={block.energy} language={language} compact />}
      </div>
    </article>
  );
}

function DaySetupPanel({ language, dayStart, dayEnd, onDayStartChange, onDayEndChange, prayerData }) {
  return (
    <details className="setup-disclosure">
    <summary><SlidersHorizontal size={19} /><strong>{t(language, "daySettings")}</strong><time dir="ltr">{dayStart} – {dayEnd}{crossesMidnight(dayStart, dayEnd) ? " +1" : ""}</time><ChevronDown size={17} /></summary>
    <section className="setup-panel" aria-labelledby="setup-title">
      <div className="section-heading">
        <div>
          <span className="section-kicker">{t(language, "dayLimits")}</span>
          <h2 id="setup-title">{t(language, "fixedRhythm")}</h2>
        </div>
        <SlidersHorizontal size={20} />
      </div>

      <div className="setup-boundaries">
        <label className="planner-field">
          <span>{t(language, "dayStart")}</span>
          <TimeField value={dayStart} language={language} onChange={(value) => onDayStartChange(value)} />
        </label>
        <span className="setup-boundary-line" />
        <label className="planner-field">
          <span>{t(language, "dayEnd")}</span>
          <TimeField value={dayEnd} language={language} onChange={(value) => onDayEndChange(value)} />
        </label>
      </div>
      {crossesMidnight(dayStart, dayEnd) && <p className="setup-description day-ends-next">{t(language, "dayEndsNextMorning", { time: dayEnd })}</p>}
      {!validDayRange(dayStart, dayEnd) && <p className="setup-description composer-error" role="alert">{t(language, "dayBoundsInvalid")}</p>}

      <p className="setup-description">{t(language, "fixedRhythmDescription")}</p>
      <div className="prayer-preview-list">
        {prayerData.prayers.map((prayer) => (
          <div className="prayer-preview-row" key={prayer.key}>
            <span><MoonStar size={16} /> {t(language, PRAYER_KEYS[prayer.key])}</span>
            <time dir="ltr">{prayerData.confirmed ? prayer.time || "—" : "--:--"}</time>
            <small>{prayerDurations[prayer.key]} {language === "ar" ? "د" : "min"}</small>
          </div>
        ))}
      </div>

      <div className="adhkar-preview">
        <span><BookOpen size={16} /> {t(language, "morningAdhkar")}</span>
        <span><BookOpen size={16} /> {t(language, "eveningAdhkar")}</span>
      </div>
    </section>
    </details>
  );
}

function PlanningSessionBar({ language, targetDate, todayDate, tomorrowDate, reminderEnabled, reminderTime, onDateChange, onToggleReminder, prayerReminders, notificationsBlocked, onTogglePrayerReminders }) {
  const isTomorrow = targetDate === tomorrowDate;
  return (
    <section className={`planning-session-bar ${isTomorrow ? "tomorrow" : ""}`} aria-label={t(language, "planningSession") }>
      <div className="planning-date-switch" role="group" aria-label={t(language, "planningDate") }>
        <button type="button" className={targetDate === todayDate ? "active" : ""} aria-pressed={targetDate === todayDate} title={formatDate(language, todayDate)} onClick={() => onDateChange(todayDate)}>
          <Sun size={16} /> <span><strong>{t(language, "today")}</strong><small>{formatDate(language, todayDate)}</small></span>
        </button>
        <button type="button" className={isTomorrow ? "active" : ""} aria-pressed={isTomorrow} title={formatDate(language, tomorrowDate)} onClick={() => onDateChange(tomorrowDate)}>
          <Sunset size={16} /> <span><strong>{t(language, "tomorrow")}</strong><small>{formatDate(language, tomorrowDate)}</small></span>
        </button>
      </div>
      {/* Reminders (evening planning, adhan) live in Settings; setup only picks the day. */}
    </section>
  );
}

function TaskSuggestions({ language, suggestions, acceptingKey, onAccept }) {
  if (!suggestions.length) return null;
  return (
    <section className="task-suggestions" aria-labelledby="task-suggestions-title">
      <header>
        <span><Repeat2 size={18} /></span>
        <div><span className="section-kicker">{t(language, "bakoorMemory")}</span><h2 id="task-suggestions-title">{t(language, "tomorrowSuggestions")}</h2></div>
      </header>
      <div className="suggestion-list">
        {suggestions.map((suggestion) => (
          <article key={suggestion.key}>
            <span className="suggestion-icon"><TaskIcon icon={inferTaskIcon(suggestion.source.title, suggestion.source.category)} /></span>
            <span className="suggestion-copy">
              <strong>{localizeTitle(suggestion.source.title, language)}</strong>
              <small>{formatDuration(suggestion.suggestedDuration, language)} · {t(language, "seenBefore", { value: suggestion.occurrenceCount })}</small>
            </span>
            <button type="button" disabled={acceptingKey === suggestion.key} onClick={() => onAccept(suggestion)} title={t(language, "addSuggestion")}>
              {acceptingKey === suggestion.key ? <Loader2 className="spin" size={16} /> : <Plus size={16} />}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

// Unfinished tasks from today (and earlier) while tomorrow is being prepared.
// "Move" changes the same task's date, so the morning never shows it twice.
function CarryOverTasks({ language, tasks, busyIds, onMove }) {
  if (!tasks.length) return null;
  const busy = busyIds.size > 0;
  return (
    <section className="task-suggestions carry-over-tasks" aria-labelledby="carry-over-title">
      <header>
        <span><Repeat2 size={18} /></span>
        <div><span className="section-kicker">{t(language, "carryDescription")}</span><h2 id="carry-over-title">{t(language, "carryTitle")}</h2></div>
        {tasks.length > 1 && (
          <button type="button" className="planner-secondary" disabled={busy} onClick={() => onMove(tasks)}>
            {busy ? <Loader2 className="spin" size={16} /> : <ArrowDownToLine size={16} />}{t(language, "carryMoveAll", { count: tasks.length })}
          </button>
        )}
      </header>
      <div className="suggestion-list">
        {tasks.map((task) => (
          <article key={task.id}>
            <span className="suggestion-icon"><TaskIcon icon={inferTaskIcon(task.title, task.category)} /></span>
            <span className="suggestion-copy">
              <strong>{localizeTitle(task.title, language)}</strong>
              <small>{formatDuration(roundDuration(task.duration_minutes), language)} · {t(language, "overdueFrom", { date: formatDate(language, task.scheduled_date) })}</small>
            </span>
            <button type="button" disabled={busyIds.has(task.id)} onClick={() => onMove([task])} title={t(language, "carryMove")} aria-label={t(language, "carryMove")}>
              {busyIds.has(task.id) ? <Loader2 className="spin" size={16} /> : <ArrowDownToLine size={16} />}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function roundDuration(value) {
  return Math.max(5, Math.round(Number(value || 30) / 5) * 5);
}

function TaskComposer({ language, targetDate, tasks, blocks, prayerTimings, prayerRules = null, onAddTask, onAddBlock, onUpdateTask }) {
  const [type, setType] = useState("task");
  const [title, setTitle] = useState("");
  const [energy, setEnergy] = useState("medium");
  const [duration, setDuration] = useState(30);
  const [minimumEnabled, setMinimumEnabled] = useState(false);
  const [minimumVersion, setMinimumVersion] = useState("");
  const [minimumDuration, setMinimumDuration] = useState(15);
  const [start, setStart] = useState("07:00");
  const [end, setEnd] = useState("07:45");
  const [linkedTask, setLinkedTask] = useState("");
  const [offset, setOffset] = useState(120);
  const [anchor, setAnchor] = useState("flexible");
  const [essential, setEssential] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const titleRef = useRef(null);
  // One line is enough (Things 3): "مراجعة درس 30د بعد العصر" fills the
  // duration and the prayer anchor; the details below show what was read.
  const quick = useMemo(() => (type === "task" ? parseQuickTask(title) : null), [type, title]);
  useEffect(() => {
    if (!quick) return;
    if (quick.duration && quick.durationValid) setDuration(quick.duration);
    if (quick.anchor) setAnchor(quick.anchor);
    if (quick.essential) setEssential(true);
  }, [quick?.duration, quick?.anchor, quick?.essential]);
  const taskTitle = quick ? quick.title : title.trim();
  const suggestion = useMemo(() => suggestTaskSetup(taskTitle, tasks, targetDate), [taskTitle, tasks, targetDate]);
  const suggestionApplied = suggestion && energy === suggestion.energy && Number(duration) === suggestion.duration;

  const activeTasks = tasks.filter((task) => taskBelongsToDate(task, targetDate));
  const clock = (minute) => clock12(minute, t(language, "timePickerAm"), t(language, "timePickerPm"));
  const booking = type === "fixed" && timeToMinutes(end) > timeToMinutes(start) ? bookingAroundPrayers(timeToMinutes(start), timeToMinutes(end), prayerTimings, language, { date: targetDate, rules: prayerRules }) : null;
  const fixedBlocks = blocks.filter((block) => block.start_time && block.end_time && block.generated_by !== "zayd" && !block.source_task_id && (!block.scheduled_date || block.scheduled_date === targetDate));

  const submit = async (event) => {
    event.preventDefault();
    if (!title.trim()) return;
    if (type === "task" && !taskTitle) { setError(t(language, "quickTitleMissing")); return; }
    if (type === "task" && quick && !quick.durationValid) { setError(t(language, "taskDurationInvalid")); return; }
    if (type === "task" && (!Number.isInteger(Number(duration)) || Number(duration) < 5 || Number(duration) > 480)) {
      setError(t(language, "taskDurationInvalid"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (type === "task") {
        await onAddTask({
          title: taskTitle,
          status: "planned",
          category: inferTaskCategory(taskTitle),
          priority: essential ? "essential" : "important",
          preferred_anchor: anchor,
          difficulty: energy === "high" ? "hard" : energy === "low" ? "light" : "medium",
          energy_required: energy,
          duration_minutes: Number(duration),
          scheduled_date: targetDate,
          recurrence_key: normalizeRecurrenceKey(taskTitle),
          is_deep_work: energy === "high" && Number(duration) > 120,
          ...(minimumEnabled ? {
            minimum_version: minimumVersion.trim(),
            minimum_duration_minutes: Number(minimumDuration),
          } : {}),
        });
      } else {
        if (timeToMinutes(end) <= timeToMinutes(start)) throw new Error(t(language, "endAfterStart"));
        // A block across a prayer is kept as typed: the day cuts it around the
        // prayer (the note under the fields says so). Refused only when nothing
        // would be left outside the prayer.
        const around = bookingAroundPrayers(timeToMinutes(start), timeToMinutes(end), prayerTimings, language, { date: targetDate, rules: prayerRules });
        if (!around.pieces.length) { const prayer = around.prayers[0]; throw new Error(t(language, "blockOverlapsPrayer", { prayer: prayer.title, start: clock(prayer.start), end: clock(prayer.end) })); }
        const linked = activeTasks.find((task) => task.id === linkedTask);
        await onAddBlock({
          title: title.trim(),
          block_type: "fixed",
          scheduled_date: targetDate,
          start_time: start,
          end_time: end,
          duration_minutes: timeToMinutes(end) - timeToMinutes(start),
          is_locked: true,
          generated_by: "user",
          color_key: "amber",
          linked_task_id: linked?.id || "",
          linked_task_title: linked?.title || "",
          relative_offset_minutes: linked ? Number(offset) : 0,
        });
      }
      setTitle("");
      setEssential(false);
      setAnchor("flexible");
      setDuration(30);
      setMinimumEnabled(false);
      setMinimumVersion("");
      setMinimumDuration(15);
      titleRef.current?.focus();
    } catch (requestError) {
      setError(requestError?.message || t(language, "blockError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="composer-panel" aria-label={t(language, "whatToDo")}>
      <div className="composer-tabs" role="tablist" aria-label={t(language, "whatToDo")}>
        <button type="button" role="tab" aria-selected={type === "task"} className={type === "task" ? "active" : ""} onClick={() => setType("task")}>
          <WandSparkles size={16} /> {t(language, "flexibleTask")}
        </button>
        <button type="button" role="tab" aria-selected={type === "fixed"} className={type === "fixed" ? "active" : ""} onClick={() => setType("fixed")}>
          <Clock3 size={16} /> {t(language, "reserveTime")}
        </button>
      </div>

      <form className="composer-form" onSubmit={submit}>
        <label className="planner-field task-title-field">
          <span>{t(language, type === "task" ? "taskName" : "blockName")}</span>
          <div className="planner-input-shell">
            <TaskIcon icon={inferTaskIcon(type === "task" ? taskTitle : title, type === "task" ? inferTaskCategory(taskTitle) : "personal", type)} />
            <input
              ref={titleRef}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t(language, type === "task" ? "quickTaskPlaceholder" : "blockPlaceholder")}
              name={type === "task" ? "task-quick" : "block-title"}
              autoComplete="off"
              enterKeyHint="done"
              required
            />
          </div>
        </label>
        {quick && (quick.duration || quick.anchor || quick.essential) && (
          <p className="quick-understood" aria-live="polite">
            <span className="sr-only">{t(language, "quickUnderstood")}</span>
            {quick.duration && <span className={`quick-chip ${quick.durationValid ? "" : "is-invalid"}`}><Clock3 size={13} aria-hidden="true" />{formatDuration(quick.duration, language)}</span>}
            {quick.anchor && <span className="quick-chip"><MoonStar size={13} aria-hidden="true" />{t(language, `habitAnchor_${quick.anchor}`)}</span>}
            {quick.essential && <span className="quick-chip"><Target size={13} aria-hidden="true" />{t(language, "taskEssential")}</span>}
          </p>
        )}

        {type === "task" ? (
          <>
            {suggestion && <div className="task-helper" aria-live="polite">
              <BrainCircuit size={19} />
              <span><strong>{t(language, "taskHelperTitle")}</strong><small>{t(language, `taskHelper_${suggestion.source}`, { count: suggestion.samples })}</small><b>{formatDuration(suggestion.duration, language)} · {t(language, suggestion.energy)}</b></span>
              <button type="button" disabled={suggestionApplied} onClick={() => { setDuration(suggestion.duration); setEnergy(suggestion.energy); }}>{suggestionApplied ? <Check size={15} /> : <WandSparkles size={15} />}{t(language, suggestionApplied ? "taskHelperApplied" : "taskHelperApply")}</button>
            </div>}
            <details className="task-details">
              <summary><SlidersHorizontal size={16} aria-hidden="true" /><span>{t(language, "quickDetails")}</span><small>{formatDuration(Number(duration) || 0, language)} · {t(language, anchor === "flexible" ? "taskAnchorAny" : `habitAnchor_${anchor}`)} · {t(language, ENERGY_OPTIONS.find((option) => option.value === energy)?.labelKey || "medium")}</small></summary>
            <fieldset className="energy-fieldset">
              <legend>{t(language, "requiredEnergy")}</legend>
              <div className="energy-options">
                {ENERGY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={energy === option.value ? "active" : ""}
                    aria-pressed={energy === option.value}
                    onClick={() => setEnergy(option.value)}
                    title={t(language, option.hintKey)}
                  >
                    <EnergyMeter value={option.value} language={language} />
                    <span>{t(language, option.labelKey)}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="planner-field duration-field">
              <label htmlFor="task-duration">{t(language, "estimatedDuration")} ({t(language, "minuteShort")})</label>
              <span className="duration-stepper" dir="ltr">
                <button type="button" title={t(language, "decreaseDuration")} aria-label={t(language, "decreaseDuration")} disabled={Number(duration) <= 5} onClick={() => setDuration(Math.max(5, (Number(duration) || 30) - 5))}><Minus size={19} /></button>
                <input id="task-duration" type="number" min="5" max="480" step="1" value={duration} onChange={(event) => setDuration(event.target.value)} required />
                <button type="button" title={t(language, "increaseDuration")} aria-label={t(language, "increaseDuration")} disabled={Number(duration) >= 480} onClick={() => setDuration(Math.min(480, (Number(duration) || 30) + 5))}><Plus size={19} /></button>
              </span>
              <span className="composer-chips duration-chips" role="group" aria-label={t(language, "estimatedDuration")}>
                {QUICK_DURATIONS.map((value) => <button key={value} type="button" className={Number(duration) === value ? "active" : ""} aria-pressed={Number(duration) === value} onClick={() => setDuration(value)}>{formatDuration(value, language)}</button>)}
              </span>
            </div>

            <div className="planner-field anchor-field">
              <span>{t(language, "taskAnchorLabel")}</span>
              <span className="composer-chips" role="group" aria-label={t(language, "taskAnchorLabel")}>
                {TASK_ANCHORS.map((value) => <button key={value} type="button" className={anchor === value ? "active" : ""} aria-pressed={anchor === value} onClick={() => setAnchor(value)}>{t(language, value === "flexible" ? "taskAnchorAny" : `habitAnchor_${value}`)}</button>)}
              </span>
            </div>

            <button type="button" className={`essential-toggle ${essential ? "active" : ""}`} aria-pressed={essential} onClick={() => setEssential((value) => !value)}>
              <Target size={16} /><span><strong>{t(language, "taskEssential")}</strong><small>{t(language, "taskEssentialHint")}</small></span>
            </button>

            <details className="task-advanced"><summary>{t(language, "taskAdvanced")}</summary>
            <div className={`minimum-plan-input ${minimumEnabled ? "active" : ""}`}>
              <label className="minimum-plan-toggle">
                <input type="checkbox" checked={minimumEnabled} onChange={(event) => setMinimumEnabled(event.target.checked)} />
                <span className="minimum-toggle-control" aria-hidden="true"><span /></span>
                <span><strong><Minimize2 size={15} /> {t(language, "minimumPlanToggle")}</strong><small>{t(language, "minimumPlanHint")}</small></span>
              </label>
              {minimumEnabled && (
                <div className="minimum-plan-fields">
                  <label className="planner-field">
                    <span>{t(language, "minimumVersionLabel")}</span>
                    <input
                      value={minimumVersion}
                      onChange={(event) => setMinimumVersion(event.target.value)}
                      placeholder={t(language, "minimumVersionPlaceholder")}
                      required
                    />
                  </label>
                  <label className="planner-field minimum-duration-field">
                    <span>{t(language, "minimumDurationLabel")}</span>
                    <select value={minimumDuration} onChange={(event) => setMinimumDuration(Number(event.target.value))}>
                      {MINIMUM_DURATION_OPTIONS.map((value) => <option key={value} value={value}>{formatDuration(value, language)}</option>)}
                    </select>
                  </label>
                </div>
              )}
            </div>
            </details>
            </details>
          </>
        ) : (
          <>
            <div className="time-fields">
              <label className="planner-field"><span>{t(language, "from")}</span><TimeField value={start} language={language} onChange={(value) => setStart(value)} /></label>
              <label className="planner-field"><span>{t(language, "to")}</span><TimeField value={end} language={language} onChange={(value) => setEnd(value)} /></label>
            </div>
            {booking?.prayers.length > 0 && booking.pieces.length > 0 && (
              <p className="composer-prayer-note" role="status">{t(language, "blockAcrossPrayer", {
                prayers: booking.prayers.map((prayer) => `${prayer.title} (${clock(prayer.start)} – ${clock(prayer.end)})`).join(t(language, "listAnd")),
                pieces: booking.pieces.map((piece) => `${clock(piece.start)} – ${clock(piece.end)}`).join(t(language, "listComma")),
              })}</p>
            )}
            {!!activeTasks.length && (
              <div className="relation-row">
                <Link2 size={17} />
                <label className="planner-field">
                  <span>{t(language, "linkTask")}</span>
                  <select value={linkedTask} onChange={(event) => setLinkedTask(event.target.value)}>
                    <option value="">{t(language, "noLink")}</option>
                    {activeTasks.map((task) => <option key={task.id} value={task.id}>{localizeTitle(task.title, language)}</option>)}
                  </select>
                </label>
                {linkedTask && (
                  <label className="planner-field offset-field">
                    <span>{t(language, "startsAfter")}</span>
                    <select value={offset} onChange={(event) => setOffset(Number(event.target.value))}>
                      <option value={60}>{t(language, "oneHour")}</option>
                      <option value={90}>{t(language, "oneHalfHour")}</option>
                      <option value={120}>{t(language, "twoHours")}</option>
                      <option value={180}>{t(language, "threeHours")}</option>
                    </select>
                  </label>
                )}
              </div>
            )}
          </>
        )}

        {error && <p className="composer-error" role="alert">{error}</p>}
        <button className="planner-primary add-entry-button" type="submit" disabled={saving}>
          {saving ? <Loader2 className="spin" size={18} /> : <Plus size={18} />}
          {t(language, "addToDay")}
        </button>
      </form>

      <div className="entered-list">
        <div className="entered-list-heading">
          <strong>{t(language, "entered")}</strong>
          <span>{activeTasks.length + fixedBlocks.length} {t(language, "blocks")}</span>
        </div>
        {[...activeTasks, ...fixedBlocks].map((item) => {
          const isTask = Boolean(item.energy_required);
          return (
            <div className="entered-item" key={`${isTask ? "task" : "block"}-${item.id}`}>
              <span className="entered-icon"><TaskIcon icon={inferTaskIcon(item.title, isTask ? item.category : "personal", isTask ? "task" : item.block_type)} /></span>
              <span className="entered-copy">
                <strong>{localizeTitle(item.title, language)}</strong>
                <small>{isTask ? formatDuration(item.duration_minutes, language) : `${item.start_time} – ${item.end_time}`}</small>
                {isTask && item.minimum_version && <small className="minimum-entry-copy"><Minimize2 size={11} /> {localizeMinimumVersion(item.minimum_version, language)} · {formatDuration(item.minimum_duration_minutes || 15, language)}</small>}
              </span>
              {isTask ? <EnergyMeter value={item.energy_required} language={language} compact /> : <Lock size={14} />}
              {isTask && (
                <button className="remove-entry" type="button" onClick={() => onUpdateTask(item.id, { status: "cancelled" })} title={t(language, "removeTask")}>
                  <X size={15} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DayCapacityPanel({ language, proposal }) {
  const capacity = proposal.capacity || {};
  const loadPercent = Math.round((capacity.loadRatio || 0) * 100);
  const risk = capacity.risk || "balanced";
  const riskConfig = {
    balanced: { icon: ShieldCheck, title: "capacityBalanced", description: "capacityBalancedDescription" },
    tight: { icon: Gauge, title: "capacityTight", description: "capacityTightDescription" },
    overloaded: { icon: TriangleAlert, title: "capacityOverloaded", description: "capacityOverloadedDescription" },
  }[risk];
  const RiskIcon = riskConfig.icon;
  return (
    <section className={`capacity-panel capacity-${risk}`} aria-labelledby="capacity-title">
      <header className="capacity-header">
        <div className="capacity-status-icon"><RiskIcon size={20} /></div>
        <div>
          <span className="section-kicker">{t(language, "dayFeasibility")}</span>
          <h3 id="capacity-title">{t(language, riskConfig.title)}</h3>
          <p>{t(language, riskConfig.description)}</p>
        </div>
        <strong className="capacity-percent">{loadPercent}%</strong>
      </header>

      <div className="capacity-meter" aria-label={t(language, "dayLoadPercent", { value: loadPercent })}>
        <span style={{ width: `${Math.min(100, loadPercent)}%` }} />
      </div>

      <div className="capacity-stats">
        <span><small>{t(language, "requestedWork")}</small><strong>{formatDuration(capacity.requestedMinutes || 0, language)}</strong></span>
        <span><small>{t(language, "flexibleCapacity")}</small><strong>{formatDuration(capacity.availableMinutes || 0, language)}</strong></span>
        <span><small>{t(language, "breathingRoom")}</small><strong>{formatDuration(capacity.bufferMinutes || 0, language)}</strong></span>
      </div>

    </section>
  );
}

function DecisionPanel({ language, schedule }) {
  const decisions = schedule.filter((block) => block.kind === "task" && block.decision);
  const [openId, setOpenId] = useState(decisions[0]?.id || "");
  if (!decisions.length) return null;
  const averageFit = Math.round(decisions.reduce((sum, block) => sum + block.decision.fitScore, 0) / decisions.length);
  const energyAligned = decisions.filter((block) => block.decision.energyMatched).length;
  const learnedTasks = decisions.filter((block) => block.decision.learningSamples > 0).length;

  return (
    <section className="decision-panel" aria-labelledby="decision-panel-title">
      <header className="decision-panel-header">
        <span className="decision-brain"><BrainCircuit size={21} /></span>
        <div><span className="section-kicker">{t(language, "decisionKicker")}</span><h3 id="decision-panel-title">{t(language, "decisionTitle")}</h3><p>{t(language, "decisionDescription")}</p></div>
      </header>
      <div className="decision-stats">
        <span><small>{t(language, "decisionAverageFit")}</small><strong>{averageFit}%</strong></span>
        <span><small>{t(language, "decisionEnergyAligned")}</small><strong>{energyAligned}/{decisions.length}</strong></span>
        <span><small>{t(language, "decisionLearnedTasks")}</small><strong>{learnedTasks}</strong></span>
      </div>
      <div className="decision-list">
        {decisions.map((block) => {
          const decision = block.decision;
          const expanded = openId === block.id;
          return (
            <article className={`decision-row ${expanded ? "expanded" : ""}`} key={block.id}>
              <button type="button" aria-expanded={expanded} onClick={() => setOpenId(expanded ? "" : block.id)}>
                <span className={`insight-icon block-${block.color}`}><TaskIcon icon={block.icon} size={15} /></span>
                <span className="decision-row-copy"><strong>{block.title}</strong><small>{minutesToTime(block.start)} · {block.placementReason}</small></span>
                <span className={`decision-score score-${decision.fitScore >= 80 ? "high" : decision.fitScore >= 65 ? "medium" : "low"}`}><strong>{decision.fitScore}%</strong><small>{t(language, `decisionConfidence_${decision.confidence}`)}</small></span>
                <ChevronDown className="decision-chevron" size={17} />
              </button>
              {expanded && (
                <div className="decision-details">
                  <section><strong>{t(language, "decisionFactors")}</strong><ul>{decision.factors.map((factor, index) => <li key={`${block.id}-factor-${index}`}><Check size={13} />{factor}</li>)}</ul></section>
                  <section className="decision-estimate"><strong>{t(language, "decisionEstimate")}</strong><span><Clock3 size={15} />{decision.learningSamples > 0 ? t(language, "decisionLearnedEstimate", { value: decision.learnedEstimate, count: decision.learningSamples }) : t(language, "decisionUserEstimate", { value: decision.userEstimate })}</span><small>{decision.learningSamples > 0 ? t(language, "decisionUserEstimate", { value: decision.userEstimate }) : t(language, "decisionLearningPending")}</small></section>
                  <section className="decision-alternative"><strong>{decision.alternativeStart !== null ? t(language, "decisionAlternative", { time: minutesToTime(decision.alternativeStart) }) : t(language, "decisionNoAlternative")}</strong>{decision.alternativeDelta !== null && <small>{t(language, "decisionAlternativeDifference", { value: decision.alternativeDelta })}</small>}</section>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function DayPlanPanel({
  language,
  targetDate,
  schedule,
  proposal,
  variants,
  recommendation,
  selectedVariant,
  isFuture,
  dayStart,
  dayEnd,
  editing,
  approved,
  dataLoading,
  canApprove,
  onMove,
  onMessage,
  onApprove,
  onVariantChange,
  onToggleEditing,
  onReset,
  onBack,
  onPrepareTomorrow,
  onFillGap,
}) {
  const startMinutes = timeToMinutes(dayStart);
  // Today's time is used up and nothing is planned: preparing tomorrow is the
  // useful next step, not approving an empty path.
  const dayOver = !isFuture && !approved && proposal.planFrom >= proposal.dayEnd && !schedule.some((block) => block.kind === "task");
  const endMinutes = dayEndMinutes(startMinutes, dayEnd);
  const { gaps, capacity: dayLoad } = useTimelineGaps(schedule, startMinutes, endMinutes);
  const layout = useMemo(() => createElasticScale(schedule, startMinutes, endMinutes, PIXELS_PER_MINUTE, { gaps, compact: compactRow }), [schedule, startMinutes, endMinutes, gaps]);
  const timelineHeight = layout.height;
  // Moving a task: where it would land and where the others would go, shown
  // live while the finger moves (nothing is saved until it is dropped).
  const [dragging, setDragging] = useState(null);
  const wishedRef = useRef(null);
  const boundsFor = (block) => ({
    earliest: block.kind === "task" ? Math.max(startMinutes, Math.min(block.start, proposal.planFrom ?? startMinutes)) : startMinutes,
    dayEnd: endMinutes,
  });
  const preview = useMemo(() => {
    if (!dragging) return null;
    const block = schedule.find((item) => item.id === dragging.id);
    return block ? planMove(schedule, block.id, dragging.wished, boundsFor(block)) : null;
  }, [dragging, schedule, startMinutes, endMinutes, proposal.planFrom]);
  const previewStarts = useMemo(() => new Map((preview?.schedule || []).map((item) => [item.id, item.start])), [preview]);
  const handleDrag = (phase, id, wished) => {
    if (phase === "start" || phase === "move") {
      const snapped = snapToFive(wished);
      if (phase === "move" && wishedRef.current === snapped) return;
      wishedRef.current = snapped;
      setDragging({ id, wished: snapped });
      return;
    }
    const block = schedule.find((item) => item.id === id);
    const wishedStart = wishedRef.current;
    wishedRef.current = null;
    setDragging(null);
    if (phase !== "drop" || !block || wishedStart === null) return;
    const plan = planMove(schedule, id, wishedStart, boundsFor(block));
    if (!plan.fits) { onMessage(t(language, "moveNoRoom")); feedback("reject"); return; }
    if (plan.unchanged) return;
    onMove(plan, block);
    feedback("success");
  };
  const handleKeyStep = (id, step) => {
    const block = schedule.find((item) => item.id === id);
    const plan = block ? stepMove(schedule, id, step, boundsFor(block)) : null;
    if (plan) onMove(plan, block);
    else onMessage(t(language, "noSpace"));
  };
  const draggedBlock = dragging ? schedule.find((item) => item.id === dragging.id) : null;
  const hourMarkers = visibleHourMarkers(layout.start, layout.end, gaps);
  const [openGap, setOpenGap] = useState(null);
  const gapsFrom = isFuture ? -Infinity : proposal.planFrom ?? -Infinity;
  const plannedCount = schedule.filter((block) => block.kind === "task").length;
  const plannedMinutes = schedule.filter((block) => block.kind === "task").reduce((sum, block) => sum + block.duration, 0);
  const isArabic = language === "ar";
  const BackIcon = isArabic ? ArrowRight : ArrowLeft;
  // Later in the day the timeline opens where the path starts (now), not at
  // the day's first hour, which is already past.
  const timelineScroll = useRef(null);
  const scrollTarget = !isFuture && proposal.startsLate && proposal.planFrom < proposal.dayEnd ? proposal.planFrom : null;
  useEffect(() => {
    const container = timelineScroll.current;
    if (!container || scrollTarget === null) return;
    container.scrollTop = Math.max(0, layout.yForMinute(scrollTarget) - 48);
  }, [targetDate, scrollTarget === null]);
  const variantOptions = [
    { id: "full", title: "variantFull", description: "variantFullDescription" },
    { id: "balanced", title: "variantBalanced", description: "variantBalancedDescription" },
    { id: "minimum", title: "variantMinimum", description: "variantMinimumDescription" },
  ];

  return (
    <section className={`day-plan-panel standalone-plan ${editing ? "editing" : ""} ${approved ? "approved" : ""}`} aria-labelledby="day-plan-title">
      <header className="day-plan-header">
        <button className="planner-icon-button plan-back" type="button" onClick={onBack} title={t(language, "back")} aria-label={t(language, "back")}><BackIcon size={18} /></button>
        <div>
          <time className="proposal-date" dateTime={targetDate}>{formatDate(language, targetDate)}</time>
          <h1 id="day-plan-title">{t(language, "proposedDayTitle")}</h1>
        </div>
        <div className={`proposal-state ${approved ? "is-approved" : ""}`}>
          {approved ? <CheckCircle2 size={17} /> : <Sparkles size={17} />}
          {t(language, approved ? "approvedPath" : "proposalOnly")}
        </div>
        <button className="planner-icon-button reset-plan" type="button" onClick={onReset} title={t(language, "resetProposal")} aria-label={t(language, "resetProposal")}><RotateCcw size={18} /></button>
      </header>

      <details className="plan-options-disclosure"><summary><SlidersHorizontal size={18} /><strong>{t(language, "choosePlanVariant")}</strong><span>{t(language, variantOptions.find((option) => option.id === selectedVariant)?.title || "variantBalanced")}</span><ChevronDown size={16} /></summary>
      <div className="plan-variant-switch" role="group" aria-label={t(language, "choosePlanVariant")}>
        {variantOptions.map((option) => {
          const variant = variants[option.id];
          const taskMinutes = variant.schedule.filter((block) => block.kind === "task").reduce((sum, block) => sum + block.duration, 0);
          return (
            <button key={option.id} type="button" className={selectedVariant === option.id ? "active" : ""} aria-pressed={selectedVariant === option.id} onClick={() => onVariantChange(option.id)}>
              <span><strong>{t(language, option.title)}</strong>{recommendation?.id === option.id && <em>{t(language, "recommended")}</em>}</span>
              <small>{t(language, option.description)}</small>
              <b>{formatDuration(taskMinutes, language)} · {variant.unscheduled.length} {t(language, "outsideTodayShort")}</b>
              {variant.capacity?.shortenedMinutes > 0 && <small className="shortened-left">{t(language, "shortenedTotal", { value: formatDuration(variant.capacity.shortenedMinutes, language) })}</small>}
            </button>
          );
        })}
      </div>

      {recommendation && (
        <div className="plan-recommendation-strip">
          <BrainCircuit size={19} />
          <span><strong>{t(language, "recommendationTitle")}</strong><small>{t(language, recommendation.reasonKey)}</small></span>
        </div>
      )}
      <DayCapacityPanel language={language} proposal={proposal} />
      {/* How the day was decided lives with the plan options, not above the timeline. */}
      <details className="decision-disclosure"><summary><BrainCircuit size={18} />{t(language, "decisionTitle")}<ChevronDown size={16} /></summary><DecisionPanel language={language} schedule={schedule} /></details>
      </details>

      {/* Notes about the proposal fold into one line (Things 3 keeps the list
          first); "the day is over" stays fully visible because it changes
          what to do next. */}
      {(() => {
        const dayIsOver = proposal.startsLate && proposal.planFrom >= proposal.dayEnd;
        const notes = [
          ...(proposal.startsLate && !dayIsOver ? [{ key: "late", Icon: Clock3, short: t(language, "planStartsShort", { time: minutesToTime(proposal.planFrom) }), text: t(language, "planStartsFromNow", { time: minutesToTime(proposal.planFrom) }) }] : []),
          ...(proposal.duplicates || []).map((item) => ({ key: item.taskId, Icon: Repeat2, short: t(language, "duplicateShort", { title: item.title }), text: t(language, "duplicateOfHabit", { title: item.title, habit: item.habitTitle }) })),
        ];
        return (
          <>
            {dayIsOver && <p className="plan-starts-now" role="status"><Clock3 size={15} aria-hidden="true" />{t(language, "planDayOver")}</p>}
            {notes.length === 1 && <p className="plan-starts-now" role="status">{(() => { const { Icon } = notes[0]; return <Icon size={15} aria-hidden="true" />; })()}{notes[0].text}</p>}
            {notes.length > 1 && (
              <details className="plan-notes">
                <summary>
                  {(() => { const { Icon } = notes[0]; return <Icon size={15} aria-hidden="true" />; })()}
                  <span>{notes[0].short}</span>
                  <em>{t(language, "planMoreNotes", { value: notes.length - 1 })}</em>
                  <ChevronDown size={15} aria-hidden="true" />
                </summary>
                <ul>{notes.map(({ key, Icon, text }) => <li key={key}><Icon size={15} aria-hidden="true" />{text}</li>)}</ul>
              </details>
            )}
          </>
        );
      })()}


      {editing && <div className="edit-hint"><GripVertical size={17} /> {t(language, "editHint")}</div>}

      <CapacityRibbon
        capacity={dayLoad}
        language={language}
        summary={[
          t(language, "planSummarySessions", { value: plannedCount }),
          formatDuration(plannedMinutes, language),
          ...(proposal.unscheduled.length ? [t(language, "planSummaryOutside", { value: proposal.unscheduled.length })] : []),
          ...(proposal.capacity?.shortenedMinutes > 0 ? [t(language, "shortenedTotal", { value: formatDuration(proposal.capacity.shortenedMinutes, language) })] : []),
        ].join(" · ")}
      />
      <div className="timeline-scroll" ref={timelineScroll}>
        <div className={`day-timeline ${dragging ? "is-dragging" : ""}`} style={{ height: `${timelineHeight}px` }}>
          <div className="timeline-axis" aria-hidden="true">
            {hourMarkers.map((minute) => (
              <div className="hour-marker" key={minute} style={{ top: `${layout.yForMinute(minute)}px` }}>
                <time>{minutesToTime(minute)}</time><span />
              </div>
            ))}
          </div>
          <div className="timeline-track" />
          <div className="timeline-blocks">
            {draggedBlock && preview && (
              <div
                className={`drop-ghost ${preview.fits ? "" : "no-room"}`}
                aria-hidden="true"
                style={{ top: `${layout.yForMinute(preview.start)}px`, height: `${Math.max(24, layout.yForMinute(draggedBlock.end) - layout.yForMinute(draggedBlock.start) - 4)}px` }}
              >
                <span dir="ltr">{minutesToTime(preview.start)} – {minutesToTime(preview.start + draggedBlock.duration)}</span>
              </div>
            )}
            {schedule.map((block) => (
              <TimelineBlock
                key={block.id}
                block={block}
                editing={editing}
                layout={layout}
                displayStart={preview ? previewStarts.get(block.id) ?? null : null}
                isDragged={dragging?.id === block.id}
                language={language}
                onDrag={handleDrag}
                onKeyStep={handleKeyStep}
              />
            ))}
            {!editing && gaps.map((gap) => (
              <GapPill
                key={`gap-${gap.start}`}
                gap={gap}
                usable={onFillGap ? offerGap(gap, gapsFrom) : null}
                top={layout.yForMinute(gap.start) + ROW_GUTTER / 2}
                height={layout.yForMinute(gap.end) - layout.yForMinute(gap.start)}
                language={language}
                disabled={dataLoading}
                onOpen={setOpenGap}
              />
            ))}
          </div>
        </div>
      </div>
      {openGap && <GapSheet gap={openGap} language={language} onClose={() => setOpenGap(null)} onSubmit={async (entry) => { await onFillGap(entry); setOpenGap(null); }} />}

      {!!proposal.unscheduled.length && (
        <div className="unscheduled-note"><strong>{t(language, "dayFull")}</strong><span>{t(language, "unrealisticWarning")}</span></div>
      )}

      <footer className="plan-actions wizard-plan-actions">
        {dayOver && onPrepareTomorrow && (
          <button className="planner-primary plan-prepare-tomorrow" type="button" onClick={onPrepareTomorrow}>
            {t(language, "prepareTomorrowPrimary")} {isArabic ? <ArrowLeft size={18} /> : <ArrowRight size={18} />}
          </button>
        )}
        <button className={dayOver ? "planner-secondary" : "planner-primary"} type="button" onClick={onApprove} disabled={dataLoading || !canApprove}>
          {approved ? <Check size={18} /> : <CheckCircle2 size={18} />}
          {t(language, approved ? "pathApproved" : isFuture ? "approveTomorrowPath" : "approvePath")}
        </button>
        <button className="planner-secondary plan-edit" type="button" onClick={onToggleEditing} aria-pressed={editing}>
          <GripVertical size={18} /> {t(language, editing ? "finishEditing" : "editProposal")}
        </button>
      </footer>
    </section>
  );
}

function RecoveryDialog({ block, language, suggestions, onClose, onSelect }) {
  const options = [
    {
      id: "nearest",
      icon: Clock3,
      title: t(language, "recoverNearest"),
      description: suggestions.nearest !== null
        ? t(language, "recoverAt", { time: minutesToTime(suggestions.nearest) })
        : t(language, "recoverNoSpace"),
      disabled: suggestions.nearest === null,
    },
    {
      id: "afterPrayer",
      icon: MoonStar,
      title: t(language, "recoverAfterPrayer"),
      description: suggestions.afterPrayer !== null
        ? t(language, "recoverAfterPrayerAt", { time: minutesToTime(suggestions.afterPrayer) })
        : t(language, "recoverNoPrayerSpace"),
      disabled: suggestions.afterPrayer === null,
    },
    {
      id: "tomorrow",
      icon: CalendarDays,
      title: t(language, "recoverTomorrow"),
      description: t(language, "recoverTomorrowDescription"),
      disabled: !block.sourceId,
    },
  ];

  return (
    <div className="recovery-backdrop" role="presentation">
      <section className="recovery-dialog" role="dialog" aria-modal="true" aria-labelledby="recovery-title">
        <header>
          <div>
            <span className="section-kicker">{t(language, "recoveryKicker")}</span>
            <h2 id="recovery-title">{t(language, "recoveryTitle")}</h2>
            <p>{t(language, "recoveryDescription", { title: block.title })}</p>
          </div>
          <button className="focus-close" type="button" onClick={onClose} title={t(language, "close")}><X size={20} /></button>
        </header>
        {/* Only what can be done now; one quiet line says why the rest is missing. */}
        {options.some((option) => option.disabled && option.id !== "tomorrow") && <p className="recovery-unavailable">{t(language, "recoverNoSpace")}</p>}
        <div className="recovery-options">
          {options.filter((option) => !option.disabled).map((option) => {
            const OptionIcon = option.icon;
            return (
              <button key={option.id} type="button" disabled={option.disabled} onClick={() => onSelect(option.id)}>
                <span><OptionIcon size={19} /></span>
                <span><strong>{option.title}</strong><small>{option.description}</small></span>
                {language === "ar" ? <ArrowLeft size={17} /> : <ArrowRight size={17} />}
              </button>
            );
          })}
        </div>
        <footer><Lightbulb size={15} /> {t(language, "recoveryPrinciple")}</footer>
      </section>
    </div>
  );
}

function ActualTimeDialog({ block, language, onClose, onSave, onSkip }) {
  const [minutes, setMinutes] = useState(Math.max(1, Number(block.duration || 30)));
  const [saving, setSaving] = useState(false);
  // After a shortened (minimum) version: is the whole task done, or does the
  // rest come back tomorrow with only the time that is left?
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const changeMinutes = (amount) => {
    setMinutes((current) => Math.max(1, Math.min(720, current + amount)));
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    await onSave(minutes, finished);
  };

  return (
    <div className="recovery-backdrop" role="presentation">
      <section className="recovery-dialog actual-time-dialog" role="dialog" aria-modal="true" aria-labelledby="actual-time-title">
        <header>
          <div>
            <span className="section-kicker">{t(language, "actualTimeKicker")}</span>
            <h2 id="actual-time-title">{t(language, "actualTimeTitle")}</h2>
            <p>{t(language, "actualTimeDescription")}</p>
          </div>
          <button className="focus-close" type="button" onClick={onClose} title={t(language, "close")}><X size={20} /></button>
        </header>
        <form className="actual-time-form" onSubmit={submit}>
          <div className="actual-time-task">
            <span className={`insight-icon block-${block.color}`}><TaskIcon icon={block.icon} size={17} /></span>
            <span><strong>{block.title}</strong><small>{t(language, "actualTimePlanned", { value: formatDuration(block.duration, language) })}</small></span>
          </div>
          <div className="actual-time-field">
            <label htmlFor="actual-time-minutes">{t(language, "actualTimeMinutes")}</label>
            <div className="actual-time-stepper">
              <button type="button" onClick={() => changeMinutes(-5)} aria-label={t(language, "decreaseTime")} title={t(language, "decreaseTime")}><Minus size={18} /></button>
              <input id="actual-time-minutes" type="number" min="1" max="720" step="1" value={minutes} onChange={(event) => setMinutes(Math.max(1, Math.min(720, Number(event.target.value) || 1)))} />
              <small>{t(language, "minuteShort")}</small>
              <button type="button" onClick={() => changeMinutes(5)} aria-label={t(language, "increaseTime")} title={t(language, "increaseTime")}><Plus size={18} /></button>
            </div>
          </div>
          {block.isMinimum && (
            <fieldset className="actual-time-field minimum-done-choice">
              <legend>{t(language, "minimumDoneQuestion")}</legend>
              <div className="sleep-mode" role="group">
                <button type="button" aria-pressed={!finished} onClick={() => setFinished(false)}>{t(language, "minimumDoneRest")}</button>
                <button type="button" aria-pressed={finished} onClick={() => setFinished(true)}>{t(language, "minimumDoneAll")}</button>
              </div>
              {!finished && <small>{t(language, "minimumDoneHint")}</small>}
            </fieldset>
          )}
          <div className="actual-time-actions">
            <button className="planner-primary" type="submit" disabled={saving}>{saving ? <Loader2 className="spin" size={17} /> : <CheckCircle2 size={17} />}{t(language, "saveTimeAndComplete")}</button>
            <button className="planner-secondary" type="button" onClick={() => onSkip(finished)}>{t(language, "completeWithoutTime")}</button>
          </div>
        </form>
        <footer><BrainCircuit size={15} /> {t(language, "actualTimePrinciple")}</footer>
      </section>
    </div>
  );
}

function RescueDayDialog({ schedule, completedIds, currentEnergy, language, onClose, onApply }) {
  const [energy, setEnergy] = useState(currentEnergy);
  const [useMinimum, setUseMinimum] = useState(energy === "low");
  const remainingTasks = new Set(
    schedule
      .filter((block) => block.kind === "task" && !completedIds.has(block.id))
      .map((block) => block.sourceId || block.id)
  ).size;
  const protectedAnchors = schedule.filter((block) => block.kind !== "task" || completedIds.has(block.id)).length;

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="recovery-backdrop" role="presentation">
      <section className="recovery-dialog rescue-day-dialog" role="dialog" aria-modal="true" aria-labelledby="rescue-day-title">
        <header>
          <div>
            <span className="section-kicker">{t(language, "rescueDayKicker")}</span>
            <h2 id="rescue-day-title">{t(language, "rescueDayTitle")}</h2>
            <p>{t(language, "rescueDayDescription")}</p>
          </div>
          <button className="focus-close" type="button" onClick={onClose} title={t(language, "close")}><X size={20} /></button>
        </header>

        <div className="rescue-day-body">
          <fieldset className="energy-fieldset rescue-energy-fieldset">
            <legend>{t(language, "currentEnergyNow")}</legend>
            <div className="energy-options">
              {ENERGY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={energy === option.value ? "active" : ""}
                  aria-pressed={energy === option.value}
                  onClick={() => {
                    setEnergy(option.value);
                    if (option.value === "low") setUseMinimum(true);
                  }}
                >
                  <EnergyMeter value={option.value} language={language} />
                  <span>{t(language, option.labelKey)}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <label className={`rescue-minimum-choice ${useMinimum ? "active" : ""}`}>
            <input type="checkbox" checked={useMinimum} onChange={(event) => setUseMinimum(event.target.checked)} />
            <span className="minimum-toggle-control" aria-hidden="true"><span /></span>
            <span><strong><Minimize2 size={16} /> {t(language, "useMinimumPlan")}</strong><small>{t(language, "useMinimumPlanDescription")}</small></span>
          </label>

          <div className="rescue-preview-stats">
            <span><BriefcaseBusiness size={15} /> {t(language, "remainingTasks", { value: remainingTasks })}</span>
            <span><ShieldCheck size={15} /> {t(language, "protectedAnchors", { value: protectedAnchors })}</span>
          </div>

          <button className="planner-primary rescue-apply-button" type="button" disabled={!remainingTasks} onClick={() => onApply({ energy, useMinimum })}>
            <LifeBuoy size={18} /> {t(language, "rebuildRemainingDay")}
          </button>
        </div>

        <footer><Lightbulb size={15} /> {t(language, "rescueDayPrinciple")}</footer>
      </section>
    </div>
  );
}

function DailyReviewDialog({ language, schedule, completedIds, actualByBlock, existingReview, onClose, onSubmit }) {
  const [energy, setEnergy] = useState(existingReview?.energy_level || "medium");
  const [focusQuality, setFocusQuality] = useState(existingReview?.focus_quality || 3);
  const [deferredReason, setDeferredReason] = useState(existingReview?.deferred_reason || "none");
  const [tomorrowAdjustment, setTomorrowAdjustment] = useState(existingReview?.tomorrow_adjustment || "");
  const [planTomorrow, setPlanTomorrow] = useState(true);
  const [saving, setSaving] = useState(false);
  const taskBlocks = schedule.filter((block) => block.kind === "task");
  const sourceGroups = new Map();
  taskBlocks.forEach((block) => {
    const key = block.sourceId || block.id;
    sourceGroups.set(key, [...(sourceGroups.get(key) || []), block]);
  });
  const plannedTasks = sourceGroups.size;
  const completedTasks = Array.from(sourceGroups.values()).filter((items) => items.every((block) => completedIds.has(block.id))).length;
  const completionRate = plannedTasks ? Math.round(completedTasks / plannedTasks * 100) : 0;
  const deepWorkMinutes = taskBlocks
    .filter((block) => block.energy === "high" && completedIds.has(block.id))
    .reduce((sum, block) => sum + Number(actualByBlock[block.id] || block.duration), 0);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await onSubmit({
        energy_level: energy,
        focus_quality: focusQuality,
        deferred_reason: deferredReason,
        tomorrow_adjustment: tomorrowAdjustment.trim(),
        planned_tasks: plannedTasks,
        completed_tasks: completedTasks,
        completion_rate: completionRate,
        deep_work_minutes: deepWorkMinutes,
        gratitude: [],
      }, planTomorrow);
    } finally {
      setSaving(false);
    }
  };

  const reasonKeys = ["none", "underestimated", "unclear", "low_energy", "interruption", "overplanned", "resistance", "not_important"];

  return (
    <div className="recovery-backdrop" role="presentation">
      <section className="recovery-dialog daily-review-dialog" role="dialog" aria-modal="true" aria-labelledby="daily-review-title">
        <header>
          <div><span className="section-kicker">{t(language, "dayReviewKicker")}</span><h2 id="daily-review-title">{t(language, "dayReviewTitle")}</h2><p>{t(language, "dayReviewDescription")}</p></div>
          <button className="focus-close" type="button" onClick={onClose} title={t(language, "close")}><X size={20} /></button>
        </header>
        <form className="daily-review-form" onSubmit={submit}>
          <div className="review-result-strip">
            <span><strong>{completionRate}%</strong><small>{t(language, "completionRate")}</small></span>
            <span><strong>{completedTasks}/{plannedTasks}</strong><small>{t(language, "completedTasks")}</small></span>
            <span><strong>{formatDuration(deepWorkMinutes, language)}</strong><small>{t(language, "deepWorkDone")}</small></span>
          </div>

          <fieldset className="energy-fieldset">
            <legend>{t(language, "dayEnergyQuestion")}</legend>
            <div className="energy-options">
              {ENERGY_OPTIONS.map((option) => (
                <button key={option.value} type="button" className={energy === option.value ? "active" : ""} aria-pressed={energy === option.value} onClick={() => setEnergy(option.value)}>
                  <EnergyMeter value={option.value} language={language} /><span>{t(language, option.labelKey)}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="focus-quality-fieldset">
            <legend>{t(language, "focusQuality")}</legend>
            <div>{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-pressed={value <= focusQuality} onClick={() => setFocusQuality(value)} title={`${value}/5`}><Star size={18} /></button>)}</div>
          </fieldset>

          {completedTasks < plannedTasks && (
            <label className="planner-field">
              <span>{t(language, "mainDeferredReason")}</span>
              <select value={deferredReason} onChange={(event) => setDeferredReason(event.target.value)}>
                {reasonKeys.map((key) => <option key={key} value={key}>{t(language, `deferred_${key}`)}</option>)}
              </select>
            </label>
          )}

          <label className="planner-field">
            <span>{t(language, "tomorrowAdjustment")}</span>
            <input value={tomorrowAdjustment} onChange={(event) => setTomorrowAdjustment(event.target.value)} placeholder={t(language, "tomorrowAdjustmentPlaceholder")} />
          </label>

          <label className={`rescue-minimum-choice review-tomorrow-choice ${planTomorrow ? "active" : ""}`}>
            <input type="checkbox" checked={planTomorrow} onChange={(event) => setPlanTomorrow(event.target.checked)} />
            <span className="minimum-toggle-control" aria-hidden="true"><span /></span>
            <span><strong><CalendarClock size={16} /> {t(language, "planTomorrowAfterReview")}</strong><small>{t(language, "planTomorrowAfterReviewHint")}</small></span>
          </label>

          <button className="planner-primary review-save-button" type="submit" disabled={saving}>
            {saving ? <Loader2 className="spin" size={18} /> : <ClipboardCheck size={18} />}
            {t(language, existingReview ? "updateReview" : "saveReview")}
          </button>
        </form>
      </section>
    </div>
  );
}

function FocusSession({ block, session, language, storageError, onCheckpoint, onClose, onComplete }) {
  const { elapsedSeconds, running, toggle, readElapsed, readSession } = useFocusTimer({ initialSession: session.timer, onCheckpoint });
  const [finishing, setFinishing] = useState(false);
  const plannedSeconds = block.duration * 60;
  const remainingSeconds = plannedSeconds - elapsedSeconds;
  const countdown = countdownState(plannedSeconds, remainingSeconds);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !finishing) onClose(readSession());
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, finishing]);

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await onComplete(block.id, Math.max(1, Math.round(readElapsed() / 60)));
      onClose(readSession());
    } finally { setFinishing(false); }
  };

  return (
    <div className="focus-session" data-task-tone={taskTone(block.icon, block.kind)} role="dialog" aria-modal="true" aria-labelledby="focus-session-title">
      <header className="focus-session-header">
        <BakoorLogo compact language={language} />
        <span><Focus size={18} /> {t(language, "focusMode")}</span>
        <button type="button" className="focus-close" disabled={finishing} onClick={() => onClose(readSession())} title={t(language, "exitFocus")}><X size={20} /></button>
      </header>
      <div className="focus-session-main">
        <span className="focus-kicker">{t(language, "oneTaskNow")}</span>
        <h2 id="focus-session-title">{block.title}</h2>
        {storageError && <p className="focus-storage-error" role="alert"><TriangleAlert size={18} />{t(language, "focusStorageError")}</p>}
        <p><time dir="ltr">{minutesToTime(block.start)} - {minutesToTime(block.end)}</time> · {formatDuration(block.duration, language)}</p>
        {block.isMinimum && <p className="focus-minimum-target"><Minimize2 size={15} /> {t(language, "minimumTarget")}: {block.minimumVersion}</p>}
        <div className="focus-time-display">
          <TimeReservoir countdown={countdown} icon={block.icon} kind={block.kind} title={block.title} language={language} paused={!running} labelKey="focusTimeRemaining" />
          <div className="execution-focus-timer" aria-label={t(language, "focusTimeRemaining")} aria-live="off">
            <Timer size={22} />
            <strong className={remainingSeconds < 0 ? "is-overtime" : ""}>{remainingSeconds < 0 ? "+" : ""}{formatCountdown(Math.abs(remainingSeconds))}</strong>
            <span>{remainingSeconds < 0 ? t(language, "overtime") : t(language, "focusTimeRemaining")}</span>
            <small className="focus-paused">{!running ? t(language, "countdownPaused") : ""}</small>
          </div>
        </div>
        <div className="execution-focus-controls">
          <button className="execution-focus-pause" type="button" disabled={finishing} onClick={toggle} aria-pressed={!running}>
            {running ? <Pause size={19} /> : <Play size={19} />}
            {t(language, running ? "pause" : "resume")}
          </button>
          <button className="execution-focus-finish" type="button" disabled={finishing} onClick={finish}>
            <CircleCheckBig size={19} /> {t(language, "finishTask")}
          </button>
        </div>
      </div>
    </div>
  );
}

function ExecutionView({
  schedule,
  planDate,
  capacity,
  dayStart,
  dayEnd,
  language,
  completedIds,
  actualByBlock,
  currentEnergy,
  rescueSummary,
  reviewed,
  onToggleComplete,
  onFocus,
  onRecover,
  onRescueDay,
  onReview,
  onEditPlan,
  onFillGap,
  onStartRoutine = null,
  onShareRoutine = null,
  gapsDisabled = false,
  zone = null,
}) {
  // The plan's own clock (the city it was made for), not the device's.
  const now = useWallClock(zone);
  const activeBlockRef = useRef(null);
  const timelineScrollRef = useRef(null);
  const startMinutes = timeToMinutes(dayStart);
  const endMinutes = dayEndMinutes(startMinutes, dayEnd);
  // Hybrid timeline: blocks keep a readable height, free stretches between
  // prayers shrink to log-height pills, so an empty day fits on one screen.
  const { gaps: allGaps, capacity: dayLoad } = useTimelineGaps(schedule, startMinutes, endMinutes);
  // Free time already behind us (or with under 15 minutes left) shrinks to
  // the smallest pill: it can no longer be used, so it should not take the room of what is ahead.
  const nowMinute = minuteOnPlanDate(planDate, now);
  const spent = (gap) => gap.end - Math.max(gap.start, nowMinute) < 15;
  const pastGapCount = allGaps.filter(spent).length;
  const gaps = useMemo(() => allGaps.map((gap) => (spent(gap) ? { ...gap, height: Math.min(gap.height, 32) } : gap)), [allGaps, pastGapCount]);
  // Cards are measured after drawing: one whose labels need more room than
  // its minutes give gets that room, so cards never overlap.
  const blocksLayer = useRef(null);
  const [measured, setMeasured] = useState({});
  const layout = useMemo(() => createElasticScale(schedule, startMinutes, endMinutes, LIVE_PIXELS_PER_MINUTE, { gaps, compact: compactRow, measured, capsule: capsuleRow }), [schedule, startMinutes, endMinutes, gaps, measured]);
  useLayoutEffect(() => {
    const layer = blocksLayer.current;
    if (!layer) return undefined;
    const measure = () => {
      const grown = {};
      for (const card of layer.querySelectorAll(".live-block:not(.live-row)")) {
        const id = card.dataset.blockId;
        const room = Number(card.dataset.room) || 0;
        const needed = Math.ceil(card.scrollHeight);
        if (id && needed > room + 1) grown[id] = needed;
      }
      if (Object.keys(grown).length) setMeasured((current) => {
        const next = { ...current };
        let changed = false;
        for (const [id, value] of Object.entries(grown)) if ((next[id] || 0) < value) { next[id] = value; changed = true; }
        return changed ? next : current;
      });
    };
    measure();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(layer);
    return () => observer?.disconnect();
  });
  const timelineHeight = layout.height;
  const [openGap, setOpenGap] = useState(null);
  // The block just marked done plays its moment once: the check draws, the
  // title is struck through from its start, then the card settles to muted.
  const [justDone, setJustDone] = useState(null);
  const justDoneTimer = useRef(null);
  useEffect(() => () => clearTimeout(justDoneTimer.current), []);
  const toggleWithMoment = (block, isCompleted) => {
    if (!isCompleted) {
      clearTimeout(justDoneTimer.current);
      setJustDone(block.id);
      justDoneTimer.current = setTimeout(() => setJustDone(null), 900);
    }
    onToggleComplete(block);
  };
  // Past midnight, yesterday's plan continues on the same axis (1440+).
  const currentMinute = minuteOnPlanDate(planDate, now);
  const nowIsVisible = currentMinute >= startMinutes && currentMinute <= endMinutes;
  const actionableBlocks = schedule.filter((block) => !completedIds.has(block.id));
  const happeningNow = actionableBlocks.find((block) => currentMinute >= block.start && currentMinute < block.end);
  const nextBlock = actionableBlocks.find((block) => block.start >= currentMinute) || actionableBlocks[0];
  const activeBlock = happeningNow || nextBlock;
  const focusBlock = actionableBlocks.find((block) => ["task", "fixed"].includes(block.kind) && block.start >= currentMinute)
    || actionableBlocks.find((block) => ["task", "fixed"].includes(block.kind));
  const completedCount = schedule.filter((block) => completedIds.has(block.id)).length;
  const progress = schedule.length ? Math.round((completedCount / schedule.length) * 100) : 0;
  const dayRisk = capacity?.risk || "balanced";
  const healthConfig = {
    balanced: { icon: ShieldCheck, title: "executionBalanced", description: "executionBalancedDescription" },
    tight: { icon: Gauge, title: "executionTight", description: "executionTightDescription" },
    overloaded: { icon: TriangleAlert, title: "executionOverloaded", description: "executionOverloadedDescription" },
  }[dayRisk];
  const measuredBlocks = schedule.filter((block) => Number(actualByBlock[block.id]) > 0);
  const estimateAccuracy = measuredBlocks.length
    ? Math.round(measuredBlocks.reduce((sum, block) => {
      const actual = actualByBlock[block.id];
      return sum + Math.max(0, 100 - Math.abs(actual - block.duration) / block.duration * 100);
    }, 0) / measuredBlocks.length)
    : null;
  const hourMarkers = visibleHourMarkers(startMinutes, endMinutes, gaps);
  // The floating "+" fills the next free stretch still ahead.
  const nextGap = onFillGap ? gaps.map((gap) => offerGap(gap, currentMinute)).find(Boolean) || null : null;

  useEffect(() => {
    const container = timelineScrollRef.current;
    const block = activeBlockRef.current;
    if (!container || !block) return;
    const nextTop = Math.max(0, block.offsetTop - container.clientHeight / 2 + block.offsetHeight / 2);
    container.scrollTo({ top: nextTop, behavior: "smooth" });
  }, [activeBlock?.id, schedule]);

  return (
    <main className="planner-main execution-main">
      {/* Calm header: the title and one menu. The day's progress and load live
          in the ribbon above the timeline; focus starts from the current card. */}
      <section className="execution-header is-calm">
        <h1>{t(language, "liveDayTitle")}</h1>
        {!focusBlock && <span className="all-done"><CircleCheckBig size={18} /> {t(language, "allDone")}</span>}
        <DayActionsMenu
          language={language}
          reviewed={reviewed}
          estimate={estimateAccuracy !== null ? t(language, "estimateAccuracyDescription", { value: estimateAccuracy, count: measuredBlocks.length }) : null}
          onRescueDay={onRescueDay}
          onReview={onReview}
          onEditPlan={onEditPlan}
          onShareRoutine={onShareRoutine}
        />
      </section>

      {rescueSummary && (
        <section className="rescue-summary" aria-label={t(language, "rescueSummaryTitle")}>
          <LifeBuoy size={19} />
          <span>
            <strong>{t(language, "rescueSummaryTitle")}</strong>
            <small>{t(language, "rescueSummaryDescription", { saved: formatDuration(rescueSummary.savedMinutes, language) })}</small>
          </span>
          {rescueSummary.unscheduled.length > 0 && <em>{t(language, "rescueUnscheduled", { value: rescueSummary.unscheduled.length })}</em>}
        </section>
      )}


      {onStartRoutine && <RoutineStartButton offer={routineOffer(schedule, completedIds, currentMinute)} language={language} onStart={onStartRoutine} />}

      <section className="live-timeline-shell" aria-label={t(language, "liveDayTitle")}>
        <CapacityRibbon capacity={dayLoad} language={language} progress={{ done: completedCount, total: schedule.length }} status={{ tone: dayRisk, text: t(language, healthConfig.title) }} />
        <div className="live-timeline-scroll" ref={timelineScrollRef}>
          <div className="live-timeline" style={{ height: `${timelineHeight}px` }}>
            <div className="live-axis" aria-hidden="true">
              {hourMarkers.map((minute) => (
                <div className="live-hour" key={minute} style={{ top: `${layout.yForMinute(minute)}px` }}>
                  <time>{minutesToTime(minute)}</time><span />
                </div>
              ))}
            </div>
            <div className="live-track" aria-hidden="true" />
            <div className="live-blocks" ref={blocksLayer}>
              {schedule.map((block) => {
                const isCompleted = completedIds.has(block.id);
                const isActive = block.id === activeBlock?.id;
                const canFocus = ["task", "fixed"].includes(block.kind);
                // Every item sits inside its slot with the same gutter above and below.
                const slotTop = layout.yForMinute(block.start) + ROW_GUTTER / 2;
                const height = Math.max(isCompactBlock(block) ? 16 : 40, layout.yForMinute(block.end) - layout.yForMinute(block.start) - ROW_GUTTER);
                if (isCompactBlock(block)) {
                  // A prayer (or its adhkar) as one slim line: time, name, check.
                  return (
                    <article
                      key={block.id}
                      ref={isActive ? activeBlockRef : undefined}
                      data-start={block.start}
                      data-end={block.end}
                      className={`live-block live-row block-${block.color} ${isCompleted ? "completed" : ""} ${isActive ? "active" : ""} ${justDone === block.id ? "just-done" : ""}`}
                      style={{ top: `${slotTop}px`, height: `${height}px` }}
                    >
                      <time dir="ltr">{minutesToTime(block.start)}</time>
                      <strong><span className="strike-text">{block.title}</span></strong>
                      {isActive && <span className="live-row-state">{t(language, happeningNow?.id === block.id ? "currentTask" : "nextTask")}</span>}
                      <button
                        type="button"
                        className="live-check"
                        aria-pressed={isCompleted}
                        onClick={() => toggleWithMoment(block, isCompleted)}
                        title={t(language, isCompleted ? "markIncomplete" : "markComplete")}
                        aria-label={`${t(language, isCompleted ? "markIncomplete" : "markComplete")}: ${block.title}`}
                      >
                        {isCompleted ? <Check size={14} className={justDone === block.id ? "draw-check" : undefined} aria-hidden="true" /> : null}
                      </button>
                    </article>
                  );
                }
                return (
                  <article
                    key={block.id}
                    ref={isActive ? activeBlockRef : undefined}
                    data-start={block.start}
                    data-end={block.end}
                    data-task-tone={taskTone(block.icon, block.kind)}
                    className={`live-block block-${block.color} ${isCompleted ? "completed" : ""} ${isActive ? "active" : ""} ${block.isMinimum ? "minimum" : ""} ${justDone === block.id ? "just-done" : ""}`}
                    data-block-id={block.id}
                    data-room={height}
                    style={{ top: `${slotTop}px`, minHeight: `${height}px` }}
                  >
                    <TimeReservoir className="live-icon-rail" compact countdown={blockCountdown(block, now, isCompleted, planDate)} icon={block.icon} kind={block.kind} title={block.title} language={language} />
                    <div className="live-block-card">
                      <div className="live-block-copy">
                        {isActive && <span className="live-state-label">{t(language, happeningNow?.id === block.id ? "currentTask" : "nextTask")}</span>}
                        {block.recovered && <span className="live-recovered-label">{t(language, "rescheduled")}</span>}
                        {block.isMinimum && <span className="live-minimum-label"><Minimize2 size={11} /> {t(language, "minimumVersionTag")}</span>}
                        <strong><span className="strike-text">{block.title}</span></strong>
                        <span>{minutesToTime(block.start)} – {minutesToTime(block.end)} · {formatDuration(block.duration, language)}</span>
                        {block.isMinimum && <small className="live-minimum-target">{block.minimumVersion}</small>}
                        {block.isMinimum && block.unscheduledMinutes > 0 && <small className="shortened-left">{t(language, "shortenedUnscheduled", { value: formatDuration(block.unscheduledMinutes, language) })}</small>}
                        {actualByBlock[block.id] && (
                          <small className="actual-duration">{t(language, "actualVsPlanned", { actual: formatDuration(actualByBlock[block.id], language), planned: formatDuration(block.duration, language) })}</small>
                        )}
                      </div>
                      <div className="live-block-actions">
                        {canFocus && !isCompleted && (block.id === focusBlock?.id ? (
                          // The next task to work on carries the day's main action.
                          <button type="button" className="live-focus-button is-labeled" onClick={() => onFocus(block)}><Focus size={16} aria-hidden="true" />{t(language, "focusNow")}</button>
                        ) : (
                          <button type="button" className="live-focus-button" onClick={() => onFocus(block)} title={t(language, "focusNow")} aria-label={`${t(language, "focusNow")}: ${block.title}`}><Focus size={17} aria-hidden="true" /></button>
                        ))}
                        {block.kind === "task" && !block.sourceHabitId && !isCompleted && (
                          <button type="button" className="live-recover-button" onClick={() => onRecover(block)} title={t(language, "couldNotDo")}><RotateCcw size={16} /></button>
                        )}
                        <button
                          type="button"
                          className="live-check"
                          aria-pressed={isCompleted}
                          onClick={() => toggleWithMoment(block, isCompleted)}
                          title={t(language, isCompleted ? "markIncomplete" : "markComplete")}
                        >
                          {isCompleted ? <Check size={18} className={justDone === block.id ? "draw-check" : undefined} aria-hidden="true" /> : null}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
              {gaps.map((gap) => (
                <GapPill
                  key={`gap-${gap.start}`}
                  gap={gap}
                  usable={onFillGap ? offerGap(gap, currentMinute) : null}
                  top={layout.yForMinute(gap.start) + ROW_GUTTER / 2}
                  height={layout.yForMinute(gap.end) - layout.yForMinute(gap.start)}
                  language={language}
                  disabled={gapsDisabled}
                  onOpen={setOpenGap}
                />
              ))}
            </div>
            {nowIsVisible && (
              <div className="live-now-line" style={{ top: `${layout.yForMinute(currentMinute)}px` }}>
                <time>{t(language, "currentTime", { time: now.toLocaleTimeString(language === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" }) })}</time>
                <span />
              </div>
            )}
          </div>
        </div>
      </section>
      {nextGap && (
        <button type="button" className="live-add-fab" onClick={() => setOpenGap(nextGap)} disabled={gapsDisabled} aria-label={t(language, "addToDayFab")}>
          <Plus size={24} aria-hidden="true" />
        </button>
      )}
      {openGap && <GapSheet gap={openGap} language={language} onClose={() => setOpenGap(null)} onSubmit={async (entry) => { await onFillGap(entry); setOpenGap(null); }} />}
    </main>
  );
}

// The live day's secondary actions behind one "…" button (Structured keeps
// its timeline clear the same way).
function DayActionsMenu({ language, reviewed, estimate, onRescueDay, onReview, onEditPlan, onShareRoutine = null }) {
  return (
    <ActionMenu
      className="day-actions"
      label={t(language, "dayActions")}
      items={[
        { key: "edit", icon: GripVertical, label: t(language, "editDayPath"), onSelect: onEditPlan },
        { key: "review", icon: reviewed ? CheckCircle2 : ClipboardCheck, label: t(language, reviewed ? "reviewCompleted" : "reviewMyDay"), onSelect: onReview },
        { key: "rescue", icon: LifeBuoy, label: t(language, "rescueDay"), onSelect: onRescueDay },
        ...(onShareRoutine ? [{ key: "routine", icon: Share2, label: t(language, "blueprintShareMenu"), onSelect: onShareRoutine }] : []),
      ]}
      note={estimate ? <p className="day-actions-note"><Gauge size={15} aria-hidden="true" />{estimate}</p> : null}
    />
  );
}

// Free stretches (with their pill heights) and the day's load, recomputed
// only when the schedule or the day's end changes, not on every tick.
function useTimelineGaps(schedule, startMinutes, endMinutes) {
  return useMemo(() => {
    const model = dayGapModel(schedule, { dayEnd: endMinutes });
    // Free time between waking and Fajr is drawn as a pill too (it is not
    // one of the five stations, so it does not count in the capacity).
    const first = model.stations[0];
    const beforeFajr = first && startMinutes < first.start
      ? stationGaps(schedule, [{ id: "beforeFajr", from: "start", to: first.id, start: startMinutes, end: first.start }])[0].gaps
      : [];
    const gaps = [...beforeFajr, ...model.stations.flatMap((station) => station.gaps)].map((gap) => ({ ...gap, height: gapSlotHeight(gap.minutes) }));
    return { gaps, capacity: model.capacity };
  }, [schedule, startMinutes, endMinutes]);
}

// Prayers and their adhkar are drawn as a slim line, not a full card.
const compactRow = (block) => (isCompactBlock(block) ? COMPACT_ROW_HEIGHT : null);
// Live-day cards are capsules sized by the log of their minutes.
const capsuleRow = (block) => capsuleHeight(block.end - block.start);

// The part of a gap that can still be filled: ahead of now and before
// midnight (a reservation is a clock time on the plan's own date).
function offerGap(gap, from) {
  const end = Math.min(gap.end, 1440);
  return end > gap.start ? usableGap({ ...gap, end, minutes: end - gap.start }, from) : null;
}

// Hour lines outside the compressed free stretches (inside one, the pill
// shows its own range).
function visibleHourMarkers(startMinutes, endMinutes, gaps) {
  const markers = [];
  for (let minute = Math.ceil(startMinutes / 60) * 60; minute <= endMinutes; minute += 60) {
    if (!gaps.some((gap) => minute > gap.start && minute < gap.end)) markers.push(minute);
  }
  return markers;
}

function Stepper({ language, step }) {
  // Two steps (Structured): prepare the day, then see and approve the path.
  // The review screen only repeated the list already shown while preparing.
  const steps = [{ key: "prepareStep", at: 1 }, { key: "planStep", at: 3 }];
  const position = steps.findIndex((item) => item.at === step) + 1;
  return (
    <nav className="planner-stepper" aria-label={`${t(language, "step")} ${position} ${t(language, "of")} ${steps.length}`}>
      {steps.map(({ key, at }, index) => {
        const state = at < step ? "complete" : at === step ? "active" : "pending";
        return (
          <div className={`stepper-item ${state}`} key={key} aria-current={at === step ? "step" : undefined}>
            <span>{state === "complete" ? <Check size={14} /> : index + 1}</span>
            <strong>{t(language, key)}</strong>
          </div>
        );
      })}
    </nav>
  );
}

export default function Dashboard({
  user,
  isDemo,
  isShowcase = false,
  tasks,
  blocks,
  habits = [],
  habitLogs = [],
  reviews = [],
  preferences = [],
  dataLoading,
  dataReady,
  dataError,
  offlineSince = null,
  theme,
  language,
  onLanguageChange,
  onThemeChange,
  onExit,
  onAddTask,
  onUpdateTask,
  onAddBlock,
  onAddHabit,
  onUpdateHabit,
  onAddHabitLog,
  onUpdateHabitLog,
  onAddReview,
  onUpdateReview,
  onAddPreference,
  onUpdatePreference,
  onReload,
  onSyncDayPlan,
  onExportData,
  onSendFeedback = null,
  onDeleteAccount = null,
  onAccountDeleted = null,
  onCreateAccount = null,
  // Launch batch 1: the demo's own work, offered once after sign-in (App.jsx).
  carryOffer = null,
  // Launch L2: «ابدأ بقالب جاهز» opens Bakoor's own template like a link.
  onOpenStarter = null,
  onCarry = null,
  onCloseCarry = null,
  onAskZaid = null,
  onDeleteHabit = null,
  onDeleteTask = null,
  blueprint = null,
  onBlueprintDone = null,
}) {
  const [now, setNow] = useState(() => new Date());
  // Plans run on the selected city's clock (its IANA zone as the prayer
  // provider reports it), wherever the device clock is set. Until the city's
  // zone is known on this device, the device's zone is the best guess.
  // The location prayer times come from: the device's location (rounded
  // coordinates) when the person allowed it, else the typed city.
  const prayerLoc = useMemo(() => prayerLocation(preferences[0]), [preferences[0]?.location_source, preferences[0]?.latitude, preferences[0]?.longitude, preferences[0]?.city, preferences[0]?.country]);
  const { city: preferenceCity, country: preferenceCountry } = locationZoneKey(prayerLoc);
  const [knownZone, setKnownZone] = useState(() => storedCityZone(preferenceCity, preferenceCountry));
  useEffect(() => { setKnownZone(storedCityZone(preferenceCity, preferenceCountry)); }, [preferenceCity, preferenceCountry]);
  const planZone = resolvePlanZone(isShowcase ? "" : knownZone, deviceTimeZone());
  const zonedNow = useMemo(() => zonedClock(now, planZone), [now, planZone]);
  // The high-latitude rule for Fajr and Isha. The account's value wins, so
  // every device asks for the same times; this device keeps a copy as a
  // fallback (no account value yet, offline, or a failed save). A choice made
  // in this visit applies at once, before the account confirms it.
  const [localLatitudeRule, setLocalLatitudeRule] = useState(() => {
    try { return readLatitudeRule(window.localStorage); } catch { return null; }
  });
  const [chosenLatitudeRule, setChosenLatitudeRule] = useState(null);
  const accountLatitudeRule = preferences[0]?.latitude_adjustment_method;
  const latitudeRule = chosenLatitudeRule ?? effectiveLatitudeRule(preferences[0], localLatitudeRule);
  useEffect(() => {
    if (!validLatitudeAdjustment(accountLatitudeRule)) return;
    const account = Number(accountLatitudeRule);
    if (chosenLatitudeRule === account) setChosenLatitudeRule(null);
    if (localLatitudeRule !== account) {
      try { writeLatitudeRule(window.localStorage, account); } catch { /* fallback copy only */ }
      setLocalLatitudeRule(account);
    }
  }, [accountLatitudeRule]);
  // Asr school (standard / Hanafi): same pattern as the high-latitude rule.
  const [localAsrSchool, setLocalAsrSchool] = useState(() => {
    try { return readAsrSchool(window.localStorage); } catch { return null; }
  });
  const [chosenAsrSchool, setChosenAsrSchool] = useState(null);
  const accountAsrSchool = preferences[0]?.asr_school;
  const asrSchool = chosenAsrSchool ?? effectiveAsrSchool(preferences[0], localAsrSchool);
  useEffect(() => {
    if (!validAsrSchool(accountAsrSchool)) return;
    const account = Number(accountAsrSchool);
    if (chosenAsrSchool === account) setChosenAsrSchool(null);
    if (localAsrSchool !== account) {
      try { writeAsrSchool(window.localStorage, account); } catch { /* fallback copy only */ }
      setLocalAsrSchool(account);
    }
  }, [accountAsrSchool]);
  // Competitive batch C1: mosque minutes, Friday and Ramadan (src/lib/prayerRules.js).
  const [localPrayerRules, setLocalPrayerRules] = useState(() => { try { return readPrayerRules(window.localStorage); } catch { return null; } });
  const [chosenPrayerRules, setChosenPrayerRules] = useState(null);
  const prayerRules = useMemo(() => normalizeRules(chosenPrayerRules ?? preferences[0]?.prayer_rules ?? localPrayerRules), [chosenPrayerRules, preferences[0]?.prayer_rules, localPrayerRules]);
  // "Today" is the planning day the clock is in: a day that ends after
  // midnight (02:00) stays today until it ends, then the new date begins.
  const active = activeDay(zonedNow, preferences[0]?.day_start_time || "04:00", preferences[0]?.day_end_time || "23:00");
  const todayDate = active.date;
  const tomorrowDate = nextDateAfter(todayDate);
  const initialPreference = preferences[0];
  const [step, setStep] = useState(1);
  const [workspaceView, setWorkspaceView] = useState(initialPreference?.onboarding_complete === false ? "quickstart" : isShowcase ? "planner" : "now");
  const [planningDate, setPlanningDate] = useState(todayDate);
  // The clock the proposal is built from. It refreshes when the planning
  // session moves (date, step, view), not every tick, so a proposal being
  // reviewed or edited does not reshuffle under the person.
  const [planClock, setPlanClock] = useState(() => new Date());
  const [lateChoiceDate, setLateChoiceDate] = useState(() => readLateChoice());
  const [overdueDismissed, setOverdueDismissed] = useState(false);
  const [overdueBusy, setOverdueBusy] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState(() => variantForPlanningStyle(initialPreference?.planning_style));
  const [dayStart, setDayStart] = useState(initialPreference?.day_start_time || "04:00");
  const [dayEnd, setDayEnd] = useState(initialPreference?.day_end_time || "23:00");
  const [editing, setEditing] = useState(false);
  const [approved, setApproved] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [completedIds, setCompletedIds] = useState(() => new Set());
  const [actualByBlock, setActualByBlock] = useState({});
  const [recoveringBlock, setRecoveringBlock] = useState(null);
  const [rescueDayOpen, setRescueDayOpen] = useState(false);
  const [currentEnergy, setCurrentEnergy] = useState("medium");
  const [rescueSummary, setRescueSummary] = useState(null);
  const [acceptingSuggestion, setAcceptingSuggestion] = useState("");
  const [movingIds, setMovingIds] = useState(() => new Set());
  const [undoDrop, setUndoDrop] = useState(null);
  const [undoComplete, setUndoComplete] = useState(null);
  useEffect(() => prewarmFeedback(), []);
  const [nowOverdueOpen, setNowOverdueOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [habitCheckIn, setHabitCheckIn] = useState(null);
  const [actualTimeCheckIn, setActualTimeCheckIn] = useState(null);
  const [message, setMessage] = useState("");
  const [schedule, setSchedule] = useState([]);
  const [syncFailed, setSyncFailed] = useState(false);
  // The zone the shown saved plan was made in (travel keeps its instants).
  const [savedZone, setSavedZone] = useState("");
  const executionZone = savedPlanZone({ savedZone, planZone, date: planningDate });
  const savedPlanRef = useRef(null);
  // The account tab's card: today's prayers, this week's habits, days with Bakoor.
  const profileStats = useMemo(() => {
    const prayers = schedule.filter((block) => /^prayer-(Fajr|Dhuhr|Asr|Maghrib|Isha)$/.test(block.id));
    const week = weeklyStats(habits, habitLogs, todayDate);
    const created = user?.created_date ? Date.parse(user.created_date) : NaN;
    return {
      prayersDone: planningDate === todayDate && savedPlanRef.current ? prayers.filter((block) => completedIds.has(block.id)).length : null,
      prayersTotal: prayers.length || 5,
      habitRate: week.expected ? week.rate : null,
      days: Number.isFinite(created) ? Math.max(1, Math.floor((Date.now() - created) / 86400000) + 1) : null,
    };
  }, [schedule, completedIds, habits, habitLogs, todayDate, planningDate, user?.created_date]);
  // Habit and task changes of completion taps not yet confirmed by a save.
  const pendingExtras = useRef(null);
  const showNowAfterApproval = useRef(false);
  const fingerprintPrompted = useRef(false);
  const preference = preferences[0];
  const prayerData = usePrayerTimes({ ...prayerLoc, method: preference?.calculation_method ?? null, date: planningDate, sample: isShowcase, latitudeAdjustment: latitudeRule, asrSchool, offsets: prayerRules.offsets });
  // Remember the city's zone as soon as the provider reports it.
  useEffect(() => {
    if (prayerData.source !== "sample" && prayerData.confirmed && isValidTimeZone(prayerData.timezone)) setKnownZone((current) => (current === prayerData.timezone ? current : prayerData.timezone));
  }, [prayerData.source, prayerData.confirmed, prayerData.timezone]);
  const isArabic = language === "ar";
  const ContinueIcon = isArabic ? ArrowLeft : ArrowRight;
  const isFuturePlan = planningDate > todayDate;
  const reminderEnabled = preference?.evening_planning_enabled !== false;
  const reminderOffset = Number(preference?.evening_planning_offset_minutes ?? 30);
  // On the plan date's axis, so an Isha after midnight keeps its order.
  const reminderMinute = prayerData.canSchedule && prayerMinutes(prayerData.timings).Isha !== null ? prayerMinutes(prayerData.timings).Isha + reminderOffset : null;
  const reminderTime = reminderMinute !== null ? minutesToTime(reminderMinute) : "--:--";
  // The next day's prayer times, needed only when the day runs past midnight
  // and may reach the next Fajr (an empty city skips the request).
  const overnightDay = crossesMidnight(dayStart, dayEnd);
  // The next day's own times: its Fajr for a day that runs past midnight and
  // for the after-Isha reminder. Each date has its own times; one day's are
  // never reused for another.
  const nextPrayerData = usePrayerTimes({ ...prayerLoc, method: preference?.calculation_method ?? null, date: nextDateAfter(planningDate), sample: isShowcase, latitudeAdjustment: latitudeRule, asrSchool, offsets: prayerRules.offsets });
  // Planning needs the plan date's verified times, and the next day's too
  // when the day runs past midnight.
  const planTimesReady = prayerData.canSchedule && (!overnightDay || nextPrayerData.canSchedule);
  // Today's times for adhan reminders while another day is being planned.
  const otherDay = planningDate !== todayDate;
  const todayPrayerData = usePrayerTimes({ ...(otherDay ? prayerLoc : NO_LOCATION), method: preference?.calculation_method ?? null, date: todayDate, sample: isShowcase && otherDay, latitudeAdjustment: latitudeRule, asrSchool, offsets: prayerRules.offsets });
  const reminderPrayerData = otherDay ? todayPrayerData : prayerData;
  const notificationsSupported = typeof window !== "undefined" && "Notification" in window;
  const [notificationPermission, setNotificationPermission] = useState(() => (notificationsSupported ? window.Notification.permission : "denied"));
  const [prayerReminders, setPrayerReminders] = useState(() => {
    try { return readPrayerRemindersSetting(window.localStorage); } catch { return false; }
  });
  // Launch L2: the prayer reminder at the adhan or 5/10/15 minutes before it.
  const [prayerLead, setPrayerLead] = useState(() => { try { return readPrayerLead(window.localStorage); } catch { return 0; } });
  const changePrayerLead = (minutes) => { try { writePrayerLead(window.localStorage, minutes); } catch { /* this visit */ } setPrayerLead(Number(minutes) || 0); };

  const habitTasks = useMemo(
    () => buildHabitTasks(habits, habitLogs, planningDate, language),
    [habits, habitLogs, planningDate, language]
  );
  const planningTasks = useMemo(() => [...tasks, ...habitTasks], [tasks, habitTasks]);
  const profileBlocks = useMemo(
    () => buildProfileTimeBlocks(preference, prayerData.timings, planningDate, language),
    [preference, prayerData.timings, planningDate, language]
  );
  const planningBlocks = useMemo(() => [...blocks, ...profileBlocks], [blocks, profileBlocks]);
  // Recomputed only when tasks, blocks or the day change, not on every
  // 30-second clock tick.
  const activeTasks = useMemo(() => planningTasks.filter((task) => taskBelongsToDate(task, planningDate, todayDate)), [planningTasks, planningDate, todayDate]);
  const fixedBlocks = useMemo(() => planningBlocks.filter((block) => block.start_time && block.end_time && block.generated_by !== "zayd" && !block.source_task_id && (!block.scheduled_date || block.scheduled_date === planningDate)), [planningBlocks, planningDate]);
  const hasEntries = activeTasks.length + fixedBlocks.length > 0;
  // The end may be the next morning (a day from 14:00 to 02:00 is valid).
  const validDayBounds = validDayRange(dayStart, dayEnd);
  const reviewForDate = reviews.find((review) => review.review_date === planningDate);
  const tomorrowHasTasks = useMemo(() => tasks.some((task) => taskBelongsToDate(task, tomorrowDate, todayDate)), [tasks, tomorrowDate, todayDate]);
  const currentMinute = Math.floor(active.minute);
  const showEveningPrompt = prayerData.canSchedule && reminderEnabled && reminderMinute !== null && currentMinute >= reminderMinute && !tomorrowHasTasks && planningDate === todayDate && !executing;
  // After Isha (or with under an hour left) the app asks; it never moves the
  // person to tomorrow on its own. The answer is remembered for today only.
  const lateDay = lateDayState({ minute: currentMinute, timings: prayerData.canSchedule ? prayerData.timings : {}, dayEnd: dayEndMinutes(dayStart, dayEnd) });
  const showDayChoice = planningDate === todayDate && lateChoiceDate !== todayDate && (lateDay.late || showEveningPrompt);
  const planNotBefore = planningNotBefore(planningDate, zonedClock(planClock, planZone));
  // Hours the clock skips or repeats on the planning date (DST) in the city.
  const planClockChanges = useMemo(() => zoneClockChanges(planningDate, planZone, timeToMinutes(dayStart), dayEndMinutes(dayStart, dayEnd)), [planningDate, planZone, dayStart, dayEnd]);
  const overdue = useMemo(() => summarizeOverdue(tasks, todayDate), [tasks, todayDate]);
  const taskSuggestions = useMemo(
    () => planningDate === tomorrowDate ? buildTaskSuggestions(tasks, planningDate) : [],
    [planningDate, tasks, tomorrowDate]
  );
  // Preparing a future day: today's unfinished tasks are offered to move.
  const carryTasks = useMemo(
    () => planningDate > todayDate ? unfinishedBefore(tasks, planningDate) : [],
    [planningDate, tasks, todayDate]
  );
  const planRecommendation = useMemo(
    () => recommendPlanVariant({ profile: preference || {}, reviews, date: planningDate }),
    [preference, reviews, planningDate]
  );
  const proposalVariants = useMemo(() => buildDayPathVariants({
    tasks: planningTasks,
    blocks: planningBlocks,
    timings: prayerData.timings,
    dayStart,
    dayEnd,
    date: planningDate,
    language,
    profile: preference || {},
    notBefore: planNotBefore,
    today: todayDate,
    nextTimings: overnightDay && nextPrayerData.canSchedule ? nextPrayerData.timings : null,
    clockChanges: planClockChanges,
    prayerRules,
  }), [prayerRules, planningTasks, planningBlocks, prayerData.timings, dayStart, dayEnd, language, planningDate, preference, planNotBefore, todayDate, overnightDay, nextPrayerData.canSchedule, nextPrayerData.timings, planClockChanges]);
  const proposal = proposalVariants[selectedVariant] || proposalVariants.balanced;

  const executionCapacity = useMemo(() => {
    const scheduledMinutes = schedule
      .filter((block) => block.kind === "task")
      .reduce((sum, block) => sum + block.duration, 0);
    const availableMinutes = proposal.capacity?.availableMinutes || 0;
    const bufferMinutes = Math.max(0, availableMinutes - scheduledMinutes);
    const loadRatio = availableMinutes > 0 ? scheduledMinutes / availableMinutes : scheduledMinutes > 0 ? 1 : 0;
    const risk = rescueSummary?.unscheduled.length || loadRatio > 0.92
      ? "overloaded"
      : loadRatio > 0.72 || bufferMinutes < 90
        ? "tight"
        : "balanced";
    return { ...proposal.capacity, scheduledMinutes, bufferMinutes, loadRatio, risk };
  }, [proposal.capacity, rescueSummary, schedule]);

  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const localizeSavedBlocks = (items, sourceLanguage) => items.map((block) => {
    const task = taskById.get(block.sourceId);
    const prayerKey = block.kind === "prayer" ? PRAYER_KEYS[block.id.replace("prayer-", "")] : null;
    const title = prayerKey ? `${t(language, "prayer")} ${t(language, prayerKey)}`
      : block.id === "adhkar-morning" ? t(language, "morningAdhkarTitle")
      : block.id === "adhkar-evening" ? t(language, "eveningAdhkarTitle")
      : task ? localizeTitle(task.title, language) : localizeTitle(block.title, language);
    return { ...block, title, ...(sourceLanguage !== language ? { subtitle: "", placementReason: "", decision: undefined } : {}) };
  });

  const memory = useDayMemory({ date: planningDate, isDemo, isShowcase, userId: user?.id, ready: dataReady, onRestore: (record, { newerComing = false } = {}) => {
    savedPlanRef.current = record;
    // The screen already shows newer taps that are still on their way; this
    // earlier copy must not briefly undo them.
    if (newerComing && record) return;
    pendingExtras.current = null;
    setSavedZone(record?.snapshot?.timezone || "");
    if (!record) {
      setSchedule(proposal.schedule);
      setCompletedIds(new Set());
      setActualByBlock({});
      setApproved(false);
      setExecuting(false);
      return;
    }
    const snapshot = record.snapshot;
    setSchedule(localizeSavedBlocks(snapshot.schedule, snapshot.language));
    setDayStart(snapshot.day_start);
    setDayEnd(snapshot.day_end);
    setSelectedVariant(snapshot.variant);
    setCurrentEnergy(snapshot.energy || "medium");
    setCompletedIds(new Set(snapshot.completed_ids));
    setActualByBlock(snapshot.actual_by_block || {});
    setRescueSummary(snapshot.rescue_summary || null);
    setApproved(true);
    setEditing(false);
    setStep(3);
    setExecuting(planningDate <= todayDate);
    if (showNowAfterApproval.current && planningDate === todayDate) {
      showNowAfterApproval.current = false;
      setWorkspaceView("now");
    }
    setActualTimeCheckIn(null);
  } });
  // Why the day's buttons are locked, kept on screen (the status line sits at
  // the top of the page and scrolls away). A short save or load shows nothing;
  // one that runs on shows a waiting note, and a failure shows its reason.
  // A save on its way does not lock the day: changes wait in line behind it.
  const workspaceLocked = !dataReady || dataLoading || Boolean(dataError) || memory.loading || Boolean(memory.error) || memory.conflicts.length > 0;
  const lockFailed = Boolean(dataError) || (Boolean(memory.error) && !memory.loading && !memory.saving);
  const [lockLingering, setLockLingering] = useState(false);
  useEffect(() => {
    setLockLingering(false);
    if (!workspaceLocked || lockFailed) return undefined;
    const timer = setTimeout(() => setLockLingering(true), 4000);
    return () => clearTimeout(timer);
  }, [workspaceLocked, lockFailed]);
  const focus = usePersistentFocus({ scope: memory.scope, ready: dataReady, saved: memory.saved });
  const startFocus = (block) => {
    if (memory.loading || memory.saving || memory.error || !memory.saved || memory.conflicts.length) return;
    focus.start(block, planningDate, memory.saved.operation_id);
  };

  const syncSavedPlan = async () => {
    const record = savedPlanRef.current;
    if (!record) return;
    try { await onSyncDayPlan(record.snapshot, record.plan_date); setSyncFailed(false); }
    catch { setSyncFailed(true); }
  };
  useEffect(() => { syncSavedPlan(); }, [memory.saved?.operation_id]);
  useEffect(() => {
    if (savedPlanRef.current) setSchedule((current) => localizeSavedBlocks(current, savedPlanRef.current.snapshot.language));
  }, [language]);

  const persistDay = async (changes = {}, event = { type: "update" }) => {
    try {
      const snapshot = buildPlanSnapshot({ schedule, completedIds, actualByBlock, dayStart, dayEnd, variant: selectedVariant, energy: currentEnergy, language, timezone: savedPlanRef.current ? executionZone : planZone, tasks, previous: savedPlanRef.current?.snapshot, rescueSummary, ...changes });
      return await memory.save(snapshot, event);
    } catch { setMessage(t(language, "memoryError")); return null; }
  };

  useEffect(() => {
    if (!dataReady || dataLoading || fingerprintPrompted.current) return;
    fingerprintPrompted.current = true;
    // First run: the 3-screen quick start; the full fingerprint stays in
    // "My fingerprint" for refining later.
    if (!preference && !isDemo) {
      setWorkspaceView("quickstart");
      return;
    }
    if (preference?.onboarding_complete === false) setWorkspaceView("quickstart");
  }, [dataReady, dataLoading, isDemo, preference]);

  useEffect(() => {
    if (!preference) return;
    setDayStart(preference.day_start_time || "04:00");
    setDayEnd(preference.day_end_time || "23:00");
  }, [preference?.id]);

  // A new bedtime saved from the sleep calculator moves the end of a day that
  // is still being planned (an approved plan keeps its own bounds).
  useEffect(() => {
    if (!preference || savedPlanRef.current) return;
    setDayStart(preference.day_start_time || "04:00");
    setDayEnd(preference.day_end_time || "23:00");
  }, [preference?.day_start_time, preference?.day_end_time]);

  useEffect(() => {
    if (savedPlanRef.current) return;
    setSelectedVariant(planRecommendation.id);
    setApproved(false);
  }, [planningDate, planRecommendation.id]);

  useEffect(() => {
    if (savedPlanRef.current) return;
    setSchedule((current) => {
      if (executing) return current;
      return proposal.schedule;
    });
    setApproved(false);
    setEditing(false);
  }, [proposal]);

  useEffect(() => {
    if (!showEveningPrompt || !("Notification" in window) || window.Notification.permission !== "granted") return;
    const notificationKey = `bakoor-evening-notification-${tomorrowDate}`;
    if (window.sessionStorage.getItem(notificationKey)) return;
    window.sessionStorage.setItem(notificationKey, "true");
    serviceWorkerRegistration().then((registration) => showReminder(t(language, "eveningNotificationTitle"), t(language, "eveningNotificationBody"), { registration, tag: notificationKey }));
  }, [language, showEveningPrompt, tomorrowDate]);

  // Back online: the day plan shown from this device is reloaded from the
  // server, and editing comes back.
  const memoryOffline = memory.error?.code === "OFFLINE_READ_ONLY";
  useEffect(() => {
    if (!memoryOffline && !offlineSince) return undefined;
    const reloadPlan = () => { if (memoryOffline) memory.reload(); };
    window.addEventListener("online", reloadPlan);
    return () => window.removeEventListener("online", reloadPlan);
  }, [memoryOffline, offlineSince]);
  useEffect(() => {
    // The account came back online while a saved plan was shown.
    if (!offlineSince && memoryOffline && navigator.onLine) memory.reload();
  }, [offlineSince]);

  // Adhan reminders: the next prayer's reminder is scheduled while the app is
  // open; after it fires, the following one is scheduled.
  const [reminderTick, setReminderTick] = useState(0);
  useEffect(() => {
    if (!prayerReminders || notificationPermission !== "granted" || !reminderPrayerData.canSchedule) return undefined;
    let storage;
    try { storage = window.localStorage; } catch { storage = null; }
    const events = upcomingReminders({
      planDate: todayDate,
      timings: reminderPrayerData.timings,
      nextTimings: planningDate === tomorrowDate ? (prayerData.canSchedule ? prayerData.timings : null) : planningDate === todayDate && nextPrayerData.canSchedule ? nextPrayerData.timings : null,
      now: new Date(),
      zone: planZone,
      lead: prayerLead,
    });
    const next = nextUnsent(events, readSent(storage));
    if (!next) return undefined;
    const delay = Math.min(2147483000, Math.max(0, next.at.getTime() - Date.now()));
    const timer = window.setTimeout(async () => {
      markSent(storage, next.id);
      const prayer = t(language, PRAYER_KEYS[next.prayer]);
      const registration = await serviceWorkerRegistration();
      await showReminder(t(language, next.lead ? "prayerReminderSoonTitle" : "prayerReminderTitle", { prayer, minutes: next.lead }), t(language, next.lead ? "prayerReminderSoonBody" : "prayerReminderBody", { prayer, time: next.clock, minutes: next.lead }), { registration, tag: next.id });
      setReminderTick((value) => value + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [prayerReminders, prayerLead, notificationPermission, reminderPrayerData.canSchedule, reminderPrayerData.timings, todayDate, planningDate, tomorrowDate, prayerData.canSchedule, prayerData.timings, language, reminderTick, planZone, nextPrayerData.canSchedule, nextPrayerData.timings]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(""), 3200);
    return () => window.clearTimeout(timer);
  }, [message]);

  // A move from the day path (drag or arrow keys): the whole path as planned
  // by lib/moveTask.js, with «تراجع» for a few seconds.
  const [undoMove, setUndoMove] = useState(null);
  const moveBlock = (plan, block) => {
    if (memory.loading || memory.saving || memory.error || memory.conflicts.length) return;
    const before = schedule;
    setSchedule(plan.schedule);
    setUndoMove({
      before,
      at: Date.now(),
      text: t(language, plan.shifted.length ? "movedTaskPushed" : "movedTask", { title: block.title, time: minutesToTime(plan.start), count: plan.shifted.length }),
    });
  };
  const undoLastMove = () => {
    const pending = undoMove;
    if (!pending) return;
    setUndoMove(null);
    setSchedule(pending.before);
    setMessage(t(language, "moveUndone"));
  };
  useEffect(() => {
    if (!undoMove) return undefined;
    const timer = window.setTimeout(() => setUndoMove(null), 6000);
    return () => window.clearTimeout(timer);
  }, [undoMove]);
  useEffect(() => { if (approved || !editing) setUndoMove(null); }, [approved, editing]);

  // «قوالب»: sharing a routine, and adding one someone shared (#bp= link).
  const [routineShare, setRoutineShare] = useState(null);
  const [forkBusy, setForkBusy] = useState(false);
  const [forkError, setForkError] = useState("");
  const [undoFork, setUndoFork] = useState(null);
  const [forkSwitchTo, setForkSwitchTo] = useState(null);
  // Shown once the day can be read: after first-run setup (the city decides
  // where each item lands) and once the account's data has loaded.
  const forkOpen = Boolean(blueprint) && (isDemo || dataReady) && !["quickstart", "fingerprint", "welcome"].includes(workspaceView);
  // Where each (possibly edited) template item would land in this person's
  // day: the planner itself, run in memory with the items as habits. Called
  // again on every edit in the sheet.
  const previewFork = useCallback((items, date = planningDate) => {
    const candidates = previewHabits(items, language);
    // That day's own tasks and habits; the prayer times are the ones loaded
    // (a few minutes off for a day further away).
    const dayTasks = date === planningDate
      ? activeTasks
      : [...tasks.filter((task) => taskBelongsToDate(task, date, todayDate)), ...buildHabitTasks(habits, habitLogs, date, language)];
    const plan = prayerData.canSchedule
      ? buildDayPath({
          tasks: [...dayTasks, ...buildHabitTasks(candidates, [], date, language)],
          blocks: planningBlocks,
          timings: prayerData.timings,
          dayStart,
          dayEnd,
          date,
          language,
          profile: preference || {},
          notBefore: null,
          today: todayDate,
          prayerRules,
        })
      : null;
    const preview = forkPreview(items, { plan, existingHabits: habits, isDuplicate: taskDuplicatesHabit });
    // Without prayer times nothing can be placed yet: keep all but duplicates.
    return plan ? preview : preview.map((item) => (item.status === "outside" ? { ...item, status: "fits", on: true } : item));
  }, [language, prayerData.canSchedule, prayerData.timings, activeTasks, tasks, habitLogs, planningBlocks, dayStart, dayEnd, planningDate, preference, todayDate, habits, prayerRules]);
  // Weekly: habits on the chosen weekdays. One day: tasks on that date that
  // follow their prayers (they stay for that day only).
  const addBlueprint = async (items, when = { mode: "weekly", days: [0, 1, 2, 3, 4, 5, 6] }) => {
    setForkBusy(true);
    setForkError("");
    try {
      // «الأسبوع كما هو»: each item on its own days; «كل أسبوع»: the chosen days.
      const weekly = when.mode === "weekly" || when.mode === "week";
      const created = await Promise.all(items.map((item) => (weekly
        ? onAddHabit(habitFromItem(item, language, when.mode === "week" ? (Array.isArray(item.days) && item.days.length ? item.days : [0, 1, 2, 3, 4, 5, 6]) : when.days))
        : onAddTask(taskFromItem(item, when.date, language)))));
      setUndoFork({ type: weekly ? "habit" : "task", ids: created.map((record) => record?.id).filter(Boolean), at: Date.now() });
      // Show that day in «يومي» (as soon as the day memory allows a switch).
      if (!weekly && when.date !== planningDate && (when.date === todayDate || when.date === tomorrowDate)) setForkSwitchTo(when.date);
      feedback("success");
      if (onBlueprintDone) onBlueprintDone();
    } catch (issue) {
      setForkError(issue?.message && issue.name === "OfflineError" ? issue.message : t(language, "blueprintAddError"));
    } finally {
      setForkBusy(false);
    }
  };
  const undoLastFork = async () => {
    const pending = undoFork;
    if (!pending) return;
    setUndoFork(null);
    try {
      for (const id of pending.ids) await (pending.type === "task" ? onDeleteTask : onDeleteHabit)?.(id);
      setMessage(t(language, "blueprintUndone"));
    } catch {
      setMessage(t(language, "blueprintAddError"));
    }
  };
  useEffect(() => {
    if (!undoFork) return undefined;
    const timer = window.setTimeout(() => setUndoFork(null), 7000);
    return () => window.clearTimeout(timer);
  }, [undoFork]);

  const proposalRef = useRef(proposal);
  proposalRef.current = proposal;
  const followProposalRef = useRef(false);
  useEffect(() => {
    if (!followProposalRef.current) return;
    if (step !== 3 || editing || approved || savedPlanRef.current) { followProposalRef.current = false; return; }
    setSchedule(proposal.schedule);
  }, [proposal, step, editing, approved]);

  const resetProposal = (announce = true) => {
    setSchedule(savedPlanRef.current ? localizeSavedBlocks(savedPlanRef.current.snapshot.schedule, savedPlanRef.current.snapshot.language) : proposal.schedule);
    setEditing(false);
    setApproved(false);
    setMessage(announce ? t(language, "resetDone") : "");
  };

  // Travel: when the person chose the location service and the browser
  // already has their permission, the position is checked quietly on opening
  // (never a new prompt). Moving to another city updates the saved location,
  // so prayer times follow; approved plans keep their own zone.
  const travelChecked = useRef(false);
  useEffect(() => {
    if (travelChecked.current || isShowcase || !dataReady || preference?.location_source !== "gps") return;
    travelChecked.current = true;
    (async () => {
      if (await locationPermissionState() !== "granted") return;
      try {
        const moved = travelledTo(preference, await requestDeviceLocation({ timeout: 10000 }));
        if (!moved) return;
        await savePreference(moved);
        setMessage(t(language, "locationTravelUpdated"));
      } catch { /* the saved location stays in use */ }
    })();
  }, [dataReady, preference?.location_source, isShowcase]);

  const changeLatitudeRule = async (value) => {
    if (!validLatitudeAdjustment(value)) return;
    const rule = Number(value);
    try { writeLatitudeRule(window.localStorage, rule); } catch { /* kept for this visit */ }
    setLocalLatitudeRule(rule);
    setChosenLatitudeRule(rule);
    try { await savePreference({ latitude_adjustment_method: rule }); }
    catch { setMessage(t(language, "latitudeRuleLocalOnly")); }
  };

  const changePrayerRules = async (next) => {
    const rules = normalizeRules(next);
    try { writePrayerRules(window.localStorage, rules); } catch { /* kept for this visit */ }
    setLocalPrayerRules(rules);
    setChosenPrayerRules(rules);
    try { await savePreference({ prayer_rules: rules }); }
    catch { setMessage(t(language, "prayerRulesLocalOnly")); }
  };

  const changeAsrSchool = async (value) => {
    if (!validAsrSchool(value)) return;
    const school = Number(value);
    try { writeAsrSchool(window.localStorage, school); } catch { /* kept for this visit */ }
    setLocalAsrSchool(school);
    setChosenAsrSchool(school);
    try { await savePreference({ asr_school: school }); }
    catch { setMessage(t(language, "asrSchoolLocalOnly")); }
  };

  const savePreference = async (changes) => {
    if (preference?.id) return onUpdatePreference(preference.id, changes);
    return onAddPreference({
      display_name: user?.full_name || user?.name || user?.email || t(language, "bakoorUser"),
      language,
      city: "",
      country: "",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      theme,
      onboarding_complete: false,
      evening_planning_enabled: true,
      evening_planning_offset_minutes: 30,
      ...changes,
    });
  };

  // AUDIT.md A-18: leaving «بصمة يومك» through the header or the bottom tabs
  // with an unsaved location asks first (the screen registers the check).
  const fingerprintGuard = useRef(null);
  const leaveBypass = useRef(false);
  const guardFingerprintLeave = (event) => {
    if (leaveBypass.current) { leaveBypass.current = false; return; }
    if (workspaceView !== "fingerprint" || !fingerprintGuard.current) return;
    const button = event.target.closest("button");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    Promise.resolve(fingerprintGuard.current()).then((leave) => {
      if (!leave) return;
      leaveBypass.current = true;
      button.click();
    });
  };

  const saveFingerprint = async (payload) => {
    fingerprintPrompted.current = true;
    // The very first profile is followed by the one-time welcome (sleep goal
    // and starting awrad), which then opens the first day.
    const firstTime = !preference?.onboarding_complete;
    await savePreference(payload);
    // Saved. Anything below only prepares the path: a failure there must not
    // be reported as "could not save", so it is logged and the default kept.
    setDayStart(payload.day_start_time || "04:00");
    setDayEnd(payload.day_end_time || "23:00");
    try { setSelectedVariant(recommendPlanVariant({ profile: payload, reviews, date: todayDate }).id); }
    catch (issue) { console.error("[Bakoor] plan variant after fingerprint save failed", issue); }
    setPlanningDate(todayDate);
    setStep(1);
    setExecuting(false);
    if (firstTime) { setWorkspaceView("welcome"); return; }
    setWorkspaceView("planner");
    if (savedPlanRef.current && planningDate === todayDate) {
      try { await memory.reload(); }
      catch (issue) { console.error("[Bakoor] day reload after fingerprint save failed", issue); }
    }
    setMessage(t(language, "fingerprintSaved"));
  };

  // Quick start finished: one save for the whole profile (place, day limits,
  // sleep), then the chosen intention, then today's proposed path. The
  // profile is saved once only: `preference` here is still the value from
  // before the save, so a second savePreference would create a duplicate.
  const finishQuickStart = async ({ profile, habits: newHabits }) => {
    fingerprintPrompted.current = true;
    await savePreference(profile);
    for (const habit of newHabits) {
      try { await onAddHabit(habit); }
      catch (issue) { logSaveError("quick start habit", issue); setMessage(t(language, "welcomeSaveError")); }
    }
    setDayStart(profile.day_start_time || "04:00");
    setDayEnd(profile.day_end_time || "23:00");
    try { setSelectedVariant(recommendPlanVariant({ profile, reviews, date: todayDate }).id); }
    catch (issue) { console.error("[Bakoor] plan variant after quick start failed", issue); }
    setPlanningDate(todayDate);
    setExecuting(false);
    setWorkspaceView("planner");
    if (savedPlanRef.current) {
      try { await memory.reload(); } catch (issue) { console.error("[Bakoor] day reload after quick start failed", issue); }
      return;
    }
    followProposalRef.current = true;
    setSchedule(proposalRef.current.schedule);
    setEditing(false);
    setApproved(false);
    setStep(3);
    setMessage(t(language, "welcomeDone"));
  };

  // Welcome finished: add the chosen awrad/habits, keep the sleep goal, then
  // show today's proposed path straight away (prayers, adhkar, habits).
  const finishWelcome = async ({ sleepMinutes, habits: newHabits }) => {
    for (const habit of newHabits) await onAddHabit(habit);
    await savePreference({ sleep_duration_minutes: sleepMinutes });
    setPlanningDate(todayDate);
    setExecuting(false);
    setWorkspaceView("planner");
    if (savedPlanRef.current) { await memory.reload(); return; }
    // The habits just added reach the proposal on a later render, so the shown
    // path follows the proposal until the person edits or approves it.
    followProposalRef.current = true;
    setSchedule(proposalRef.current.schedule);
    setEditing(false);
    setApproved(false);
    setStep(3);
    setMessage(t(language, "welcomeDone"));
  };

  const skipWelcome = () => {
    setWorkspaceView("planner");
    setStep(1);
    setMessage(t(language, "fingerprintSaved"));
  };

  const openPlanner = () => {
    setWorkspaceView("planner");
    if (savedPlanRef.current) memory.reload();
    else { setStep(1); setExecuting(false); }
  };

  const approvePlan = async () => {
    if (!planTimesReady || dataError) { setMessage(t(language, "prayerApprovalBlocked")); return; }
    showNowAfterApproval.current = !isFuturePlan;
    const record = await persistDay({}, { type: "approve" });
    if (record) { setMessage(t(language, isFuturePlan ? "tomorrowApproved" : "approvedDone")); return; }
    // Not saved: the whole day is now locked until it is. Say so where the
    // person is looking (the toast) and bring the status with Retry into view.
    setMessage(t(language, "approveNotSaved"));
    window.setTimeout(() => document.querySelector(".memory-status.memory-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  const switchPlanningDate = (date) => {
    if (memory.saving || (!memory.durable && memory.pendingEntries.length)) return;
    savedPlanRef.current = null;
    setPlanningDate(date);
    setSelectedVariant("balanced");
    setStep(1);
    setExecuting(false);
    setApproved(false);
    setEditing(false);
    setCompletedIds(new Set());
    setActualByBlock({});
    setRescueSummary(null);
  };

  useEffect(() => {
    if (!forkSwitchTo || memory.saving || (!memory.durable && memory.pendingEntries.length)) return;
    // Like the week strip: «الآن» is always today, so another day opens in «يومي».
    if (forkSwitchTo !== planningDate) switchPlanningDate(forkSwitchTo);
    if (forkSwitchTo !== todayDate) setWorkspaceView("planner");
    setForkSwitchTo(null);
  }, [forkSwitchTo, memory.saving, memory.durable, memory.pendingEntries.length, planningDate]);

  const openNow = () => {
    if (memory.saving) return;
    if (planningDate !== todayDate) switchPlanningDate(todayDate);
    else if (savedPlanRef.current) memory.reload();
    setWorkspaceView("now");
  };

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    if (workspaceView === "now" && planningDate !== todayDate && !memory.saving) switchPlanningDate(todayDate);
  }, [workspaceView, planningDate, todayDate, memory.saving]);

  // Re-read the clock whenever the planning session moves on.
  useEffect(() => { setPlanClock(new Date()); }, [planningDate, step, workspaceView, todayDate]);

  // At midnight, a planner still showing the day that just ended moves to the
  // new day, unless something is being saved or waits to be saved.
  const previousToday = useRef(todayDate);
  useEffect(() => {
    const endedDay = previousToday.current;
    previousToday.current = todayDate;
    if (endedDay === todayDate || planningDate !== endedDay) return;
    if (memory.saving || (!memory.durable && memory.pendingEntries.length)) return;
    switchPlanningDate(todayDate);
  }, [todayDate]);

  const chooseLateDay = (choice) => {
    writeLateChoice(todayDate);
    setLateChoiceDate(todayDate);
    if (choice === "tomorrow") {
      setWorkspaceView("planner");
      switchPlanningDate(tomorrowDate);
    }
  };

  // Overdue tasks: keep today, move to tomorrow, or drop. One task or the
  // "keep only what matters" sweep.
  const resolveOverdue = async (decisions) => {
    if (!decisions.length) return;
    setOverdueBusy(true);
    try {
      const dropped = [];
      for (const { task, action } of decisions) {
        const changes = action === "drop"
          ? { status: "cancelled" }
          : { status: "planned", scheduled_date: action === "tomorrow" ? tomorrowDate : todayDate, start_time: "", end_time: "" };
        await onUpdateTask(task.id, changes);
        if (action === "drop") dropped.push({ id: task.id, title: localizeTitle(task.title, language), status: task.status || "planned" });
      }
      // "Drop" is undoable for a few seconds.
      if (dropped.length) setUndoDrop({ items: dropped, at: Date.now() });
    } catch {
      setMessage(t(language, "overdueSaveError"));
    } finally {
      setOverdueBusy(false);
    }
  };

  const keepEssentialOverdue = async () => {
    const overdueIds = new Set(overdue.tasks.map((task) => task.id));
    const otherMinutes = planningTasks
      .filter((task) => !overdueIds.has(task.id) && taskBelongsToDate(task, todayDate))
      .reduce((sum, task) => sum + Math.max(5, Number(task.duration_minutes || 30)), 0);
    const freeMinutes = Math.max(0, (proposalVariants.full.capacity?.availableMinutes || 0) - otherMinutes);
    const { keep, keepMinimum, release } = pickOverdueToKeep(overdue.tasks, freeMinutes);
    await resolveOverdue([
      ...keep.map((task) => ({ task, action: "today" })),
      ...release.map((task) => ({ task, action: "tomorrow" })),
    ]);
    const done = t(language, "keepEssentialDone", { keep: keep.length, release: release.length });
    setMessage(keepMinimum.length ? `${done} ${t(language, "keepEssentialMinimum", { count: keepMinimum.length })}` : done);
  };

  const undoLastDrop = async () => {
    const pending = undoDrop;
    if (!pending) return;
    setUndoDrop(null);
    try {
      for (const item of pending.items) await onUpdateTask(item.id, { status: item.status === "cancelled" ? "planned" : item.status });
      setMessage(t(language, "dropUndone", { title: pending.items.map((item) => item.title).join("، ") }));
    } catch {
      setMessage(t(language, "overdueSaveError"));
    }
  };

  useEffect(() => {
    if (!undoDrop) return undefined;
    const timer = window.setTimeout(() => setUndoDrop(null), 7000);
    return () => window.clearTimeout(timer);
  }, [undoDrop]);

  useEffect(() => {
    if (!undoComplete) return undefined;
    const timer = window.setTimeout(() => setUndoComplete(null), 5000);
    return () => window.clearTimeout(timer);
  }, [undoComplete]);

  // Moves unfinished tasks to the day being planned (or another date, as
  // «احصد يومك» does for tomorrow) by changing their date.
  const moveTasksToPlanningDate = async (items, date = planningDate) => {
    if (!items.length) return;
    setMovingIds(new Set(items.map((task) => task.id)));
    let moved = 0;
    try {
      for (const task of items) {
        await onUpdateTask(task.id, { status: task.status === "in_progress" ? "in_progress" : "planned", scheduled_date: date, start_time: "", end_time: "" });
        moved += 1;
      }
      setMessage(t(language, "carryMoved", { count: moved }));
    } catch {
      setMessage(t(language, "carryError"));
    } finally {
      setMovingIds(new Set());
    }
  };

  // Adhan reminders are a setting of this device (stored locally), since
  // notification permission is per browser too.
  const togglePrayerReminders = async () => {
    if (!notificationsSupported) return;
    let storage;
    try { storage = window.localStorage; } catch { storage = null; }
    if (prayerReminders) {
      writePrayerRemindersSetting(storage, false);
      setPrayerReminders(false);
      setMessage(t(language, "prayerRemindersDisabled"));
      return;
    }
    let permission = window.Notification.permission;
    if (permission === "default") permission = await window.Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission !== "granted") { setMessage(t(language, "prayerRemindersDenied")); return; }
    writePrayerRemindersSetting(storage, true);
    setPrayerReminders(true);
    setMessage(t(language, "prayerRemindersEnabled"));
  };

  const toggleEveningReminder = async () => {
    const nextValue = !reminderEnabled;
    if (nextValue && "Notification" in window && window.Notification.permission === "default") {
      await window.Notification.requestPermission();
    }
    try {
      await savePreference({ evening_planning_enabled: nextValue });
      setMessage(t(language, nextValue ? "reminderEnabled" : "reminderDisabled"));
    } catch {
      setMessage(t(language, "preferenceSaveError"));
    }
  };

  const acceptSuggestion = async (suggestion) => {
    // Never a second record of a task that is still open: move that one.
    const open = carryTasks.find((task) => (task.recurrence_key || normalizeRecurrenceKey(task.title)) === suggestion.key);
    if (open) { await moveTasksToPlanningDate([open]); return; }
    setAcceptingSuggestion(suggestion.key);
    const source = suggestion.source;
    try {
      await onAddTask({
        title: source.title,
        description: source.description || "",
        status: "planned",
        category: source.category || "personal",
        priority: source.priority || "important",
        difficulty: source.difficulty || "medium",
        energy_required: source.energy_required || "medium",
        scheduled_date: planningDate,
        duration_minutes: suggestion.suggestedDuration,
        minimum_version: source.minimum_version || "",
        minimum_duration_minutes: source.minimum_duration_minutes || undefined,
        is_deep_work: Boolean(source.is_deep_work),
        suggested_from_task_id: source.id,
        recurrence_key: suggestion.key,
      });
      setMessage(t(language, "suggestionAdded", { title: localizeTitle(source.title, language) }));
    } catch {
      setMessage(t(language, "suggestionAddError"));
    } finally {
      setAcceptingSuggestion("");
    }
  };

  const submitDailyReview = async (payload, planTomorrow) => {
    const reviewPayload = { ...payload, review_date: planningDate };
    if (reviewForDate?.id) await onUpdateReview(reviewForDate.id, reviewPayload);
    else await onAddReview(reviewPayload);
    setReviewOpen(false);
    setMessage(t(language, "reviewSaved"));
    if (planTomorrow) { setWorkspaceView("planner"); switchPlanningDate(tomorrowDate); }
  };

  // `taskFinished` (after a shortened version): the person said the whole
  // task is done, so it is marked completed instead of carrying a remainder.
  const setBlockCompleted = async (id, completed, minutes, taskFinished = false) => {
    const next = new Set(completedIds);
    const actual = { ...actualByBlock };
    if (completed) {
      next.add(id);
      if (minutes !== undefined) actual[id] = minutes;
    } else { next.delete(id); delete actual[id]; }
    const block = schedule.find((item) => item.id === id);
    // Taps still on their way carry their own habit and task changes.
    const base = pendingExtras.current || { habitResults: savedPlanRef.current?.snapshot.habit_results || {}, overrides: savedPlanRef.current?.snapshot.task_overrides || {} };
    const habitResults = { ...base.habitResults };
    if (!completed && block?.sourceHabitId && habitResults[block.sourceHabitId]) habitResults[block.sourceHabitId] = { ...habitResults[block.sourceHabitId], actual_amount: 0, actual_duration_minutes: 0, completed_target: false, used_minimum: false };
    const overrides = { ...base.overrides };
    const sourceId = block?.kind === "task" ? block.sourceId : null;
    if (sourceId && completed && taskFinished) overrides[sourceId] = { status: "completed" };
    else if (sourceId && !completed && overrides[sourceId]?.status === "completed") delete overrides[sourceId];
    // Felt at the tap, not after the save: the save is local first and its
    // own error banner covers a failure.
    const moment = completed ? completionMoment(id, next, schedule.filter((item) => item.kind === "prayer").map((item) => item.id)) : null;
    if (moment) feedback(moment);
    // Shown at the tap (optimistic); the save follows after the next paint
    // and, if it fails, the change stays on this device with Retry shown.
    pendingExtras.current = { habitResults, overrides };
    setCompletedIds(next);
    setActualByBlock(actual);
    if (completed && block) setUndoComplete({ id, title: block.title, at: Date.now(), moment });
    const record = await persistDay({ completedIds: next, actualByBlock: actual, habitResults, taskOverrides: overrides }, { type: completed ? "complete" : "reopen", block_id: id });
    if (!record && completed) setUndoComplete((current) => (current?.id === id ? null : current));
    if (!completed) setUndoComplete((current) => (current?.id === id ? null : current));
    return record;
  };

  // A free-time pill filled from the bottom sheet: saved as a reservation
  // (like "Reserve time myself"). An approved day gets it in place at once;
  // a proposal picks it up when the path is rebuilt from the reservations.
  const fillGap = async ({ title, start, end }) => {
    if (!(end > start) || end > 1440) throw new Error(t(language, "endAfterStart"));
    const created = await onAddBlock({
      title,
      block_type: "fixed",
      scheduled_date: planningDate,
      start_time: minutesToTime(start),
      end_time: minutesToTime(end),
      duration_minutes: end - start,
      is_locked: true,
      generated_by: "user",
      color_key: "amber",
      linked_task_id: "",
      linked_task_title: "",
      relative_offset_minutes: 0,
    });
    if (created && savedPlanRef.current) {
      const block = reservationBlock(created, language, start, end);
      const next = [...schedule.filter((item) => item.id !== block.id), block].sort((a, b) => a.start - b.start);
      setSchedule(next);
      await persistDay({ schedule: next }, { type: "add_block", block_id: block.id });
    }
    feedback("success");
    setMessage(t(language, "gapFilled", { title }));
  };

  const undoLastComplete = () => {
    const last = undoComplete;
    setUndoComplete(null);
    if (last) setBlockCompleted(last.id, false);
  };

  // A prayer is marked prayed only once its time has come (AUDIT.md A-22).
  const notYetDue = (block) => {
    const onAxis = minuteOnPlanDate(planningDate, zonedClock(new Date(), executionZone));
    if (!prayerNotDue(block, { planDate: planningDate, today: todayDate, nowMinute: onAxis })) return false;
    setMessage(t(language, "prayerNotYet", { prayer: block.title, time: minutesToTime(block.start % (24 * 60)) }));
    feedback("reject");
    return true;
  };
  const toggleComplete = (blockOrId) => {
    if (memory.loading || memory.error || memory.conflicts.length) return;
    const id = typeof blockOrId === "string" ? blockOrId : blockOrId.id;
    const block = typeof blockOrId === "string" ? schedule.find((item) => item.id === id) : blockOrId;
    if (!block) return;
    if (completedIds.has(id)) {
      setBlockCompleted(id, false);
      return;
    }
    if (notYetDue(block)) return;
    if (block.sourceHabitId) {
      const habit = habits.find((item) => item.id === block.sourceHabitId);
      if (habit) {
        setHabitCheckIn({ habit, blockId: id, defaultDuration: block.duration, logDate: planningDate });
        return;
      }
    }
    if (block.kind === "task" && block.sourceId && !actualByBlock[id]) {
      setActualTimeCheckIn(block);
      return;
    }
    setBlockCompleted(id, true);
  };

  // Routine mode: each step is finished through the same paths as the
  // timeline (a habit as full or minimum, a task with the minutes it took).
  const [routine, setRoutine] = useState(null);
  // Week strip: Gregorian or Hijri (per device), and the prayers of each day
  // kept on this device so past days show their dots.
  const [calendar, setCalendar] = useState(() => readCalendar());
  const changeCalendar = (value) => { setCalendar(value); writeCalendar(value); };
  const weekStorage = isShowcase ? window.sessionStorage : window.localStorage;
  // Launch L2: days in a row with all five prayers (this device's record).
  const [streak, setStreak] = useState(0);
  useEffect(() => {
    if (savedPlanRef.current && memory.scope) recordPrayerDay(weekStorage, memory.scope, planningDate, donePrayers(completedIds));
    setStreak(memory.scope ? fivePrayerStreak(weekStorage, memory.scope, todayDate) : 0);
  }, [completedIds, planningDate, memory.scope, memory.saved?.operation_id, todayDate]);
  // Launch L2, «احصد يومك»: today's plan after Isha.
  const harvest = useMemo(() => (planningDate === todayDate ? dayHarvest(schedule, completedIds, tasks, todayDate) : null), [schedule, completedIds, tasks, planningDate, todayDate]);
  // Launch L2: «كيف كان أسبوعك الأول؟», once, from the account's 7th day.
  const [weekOneOpen, setWeekOneOpen] = useState(() => { try { return askWeekOne({ createdDate: user?.created_date, storage: window.localStorage, userId: user?.id, isDemo }); } catch { return false; } });
  const weekOne = weekOneOpen && onSendFeedback ? {
    onSend: async (choice, note) => {
      await onSendFeedback(weekOneRecord({ choice, label: t(language, `weekOne_${choice}`), note, language }));
      try { closeWeekOne(window.localStorage, user?.id, "answered"); } catch { /* asked again later */ }
    },
    onClose: () => { try { if (!window.localStorage.getItem(`bakoor-week-one-v1:${user?.id}`)) closeWeekOne(window.localStorage, user?.id, "closed"); } catch { /* this visit */ } setWeekOneOpen(false); },
  } : null;
  const prayersFor = (date) => {
    if (date === planningDate && savedPlanRef.current) return donePrayers(completedIds);
    const kept = prayerDay(weekStorage, memory.scope, date);
    if (kept) return kept;
    const cached = readCachedPlan(weekStorage, memory.scope, date);
    return cached?.snapshot ? donePrayers(cached.snapshot.completed_ids) : null;
  };
  const selectStripDay = (date) => {
    switchPlanningDate(date);
    if (workspaceView === "now" && date !== todayDate) setWorkspaceView("planner");
  };
  // «شارك يومك» once all five prayers of today are done (hidden for good from Settings).
  const [shareOpen, setShareOpen] = useState(false);
  const canShareDay = planningDate === todayDate && Boolean(savedPlanRef.current) && readShareEnabled() && allPrayersDone(schedule, completedIds);
  const startRoutine = (offer) => setRoutine({ steps: offer.steps, title: routineTitle(language, offer) });
  const completeRoutineStep = async (block, { minutes, how }) => {
    const kind = routineStepKind(block);
    const habit = kind === "habit" ? habits.find((item) => item.id === block.sourceHabitId) : null;
    if (habit) {
      const quick = habitQuickAmounts(habit);
      feedback("success");
      return submitHabitResult(buildHabitResultPayload({ habit, logDate: planningDate, actualAmount: how === "minimum" ? quick.minimum : quick.full, durationMinutes: minutes }));
    }
    if (kind === "task") return completeTaskWithActual(block, minutes, true);
    if (notYetDue(block)) return null;
    return setBlockCompleted(block.id, true);
  };

  const completeTaskWithActual = async (block, actualMinutes, taskFinished = false) => {
    const record = await setBlockCompleted(block.id, true, actualMinutes, taskFinished);
    if (record) {
      const ratio = actualMinutes / Math.max(1, block.duration);
      const resultKey = ratio > 1.2 ? "estimateUnder" : ratio < 0.8 ? "estimateOver" : "estimateAccurate";
      setMessage(t(language, resultKey));
    }
    return record;
  };

  const completeFocusSession = async (blockId, actualMinutes) => {
    const block = schedule.find((item) => item.id === blockId);
    if (block?.sourceHabitId) {
      const habit = habits.find((item) => item.id === block.sourceHabitId);
      if (habit) setHabitCheckIn({ habit, blockId, defaultDuration: actualMinutes, logDate: planningDate });
      return;
    }
    if (block) await completeTaskWithActual(block, actualMinutes);
  };

  const recoverySuggestions = recoveringBlock
    ? buildRecoverySuggestions(recoveringBlock, schedule, dayEndMinutes(dayStart, dayEnd), planningDate, executionZone)
    : null;

  const recoverTask = async (choice) => {
    if (!recoveringBlock || !recoverySuggestions) return;
    if (choice === "tomorrow") {
      try {
        const changes = {
          status: "deferred",
          scheduled_date: nextDateAfter(planningDate),
          start_time: "",
          end_time: "",
        };
        const record = await persistDay({ schedule: schedule.filter((block) => block.sourceId !== recoveringBlock.sourceId || completedIds.has(block.id)), taskOverrides: { ...savedPlanRef.current?.snapshot.task_overrides, [recoveringBlock.sourceId]: changes } }, { type: "defer", block_id: recoveringBlock.id });
        if (!record) return;
        setMessage(planningDate === todayDate
          ? t(language, "movedTomorrow", { title: recoveringBlock.title })
          : t(language, "movedToDate", { title: recoveringBlock.title, date: formatDate(language, changes.scheduled_date) }));
      } catch {
        setMessage(t(language, "recoveryError"));
      } finally {
        setRecoveringBlock(null);
      }
      return;
    }

    const nextStart = choice === "afterPrayer" ? recoverySuggestions.afterPrayer : recoverySuggestions.nearest;
    if (nextStart === null) return;
    const updatedSchedule = schedule.map((block) => block.id === recoveringBlock.id
      ? {
        ...block,
        start: nextStart,
        end: nextStart + block.duration,
        recovered: true,
        placementReason: t(language, "reasonRecovered"),
      }
      : block
    ).sort((a, b) => a.start - b.start);
    const record = await persistDay({ schedule: updatedSchedule }, { type: "reschedule", block_id: recoveringBlock.id });
    if (!record) return;
    setMessage(t(language, "recoveredAt", { title: recoveringBlock.title, time: minutesToTime(nextStart) }));
    setRecoveringBlock(null);
  };

  const rescueDay = async ({ energy, useMinimum }) => {
    const onAxis = minuteOnPlanDate(planningDate, zonedClock(new Date(), executionZone));
    const end = dayEndMinutes(dayStart, dayEnd);
    const result = rescueRemainingDay({
      schedule,
      tasks: planningTasks,
      completedIds,
      currentMinute: Number.isFinite(onAxis) ? Math.max(0, Math.floor(onAxis)) : end,
      dayStart: timeToMinutes(dayStart),
      dayEnd: end,
      currentEnergy: energy,
      useMinimum,
      language,
    });
    const record = await persistDay({ schedule: result.schedule, energy, rescueSummary: result }, { type: "rescue" });
    if (!record) return;
    setRescueDayOpen(false);
    setMessage(t(language, "rescueApplied", { count: result.changedCount, minimum: result.minimumCount }));
  };

  const submitHabitResult = async (payload) => {
    const matching = payload.log_date === planningDate ? schedule.filter((block) => block.sourceHabitId === payload.habit_id) : [];
    if (savedPlanRef.current && matching.length) {
      const done = new Set(completedIds);
      const actual = { ...actualByBlock };
      const habit = habits.find((item) => item.id === payload.habit_id);
      // A partial result is saved, but the habit stays open in the day's plan.
      const countsAsDone = habitLogCountsAsDone(payload, habit);
      matching.forEach((block, index) => {
        if (countsAsDone) {
          done.add(block.id);
          actual[block.id] = index === 0 ? Number(payload.actual_duration_minutes || 0) : 0;
        } else {
          done.delete(block.id);
          delete actual[block.id];
        }
      });
      const record = await persistDay({ completedIds: done, actualByBlock: actual, habitResults: { ...savedPlanRef.current.snapshot.habit_results, [payload.habit_id]: payload } }, { type: "habit_result", block_id: matching[0].id });
      if (!record) throw new Error("PLAN_NOT_SAVED");
      setMessage(t(language, "habitResultSaved"));
      return;
    }
    const existing = habitLogs.find((log) => log.habit_id === payload.habit_id && log.log_date === payload.log_date);
    if (existing?.id) await onUpdateHabitLog(existing.id, payload);
    else await onAddHabitLog(payload);
    setMessage(t(language, "habitResultSaved"));
  };


  return (
    <div className={`planner-app ${workspaceView === "now" ? "is-now" : workspaceView === "planner" ? "is-planning" : ""}`} dir={isArabic ? "rtl" : "ltr"}>
      <header className="planner-topbar">
        <button type="button" className="brand-home" onClickCapture={guardFingerprintLeave} onClick={openNow} aria-label={t(language, "goHome")}><BakoorLogo language={language} /></button>
        <div className="planner-date">
          {workspaceView === "now" ? <Focus size={18} /> : workspaceView === "planner" ? <CalendarDays size={18} /> : workspaceView === "habits" ? <Repeat2 size={18} /> : workspaceView === "sleep" ? <BedDouble size={18} /> : workspaceView === "settings" ? <SettingsIcon size={18} /> : <Fingerprint size={18} />}
          <span><strong>{t(language, workspaceView === "now" ? "navNow" : workspaceView === "planner" ? (planningDate === todayDate ? "todayPath" : "tomorrowPath") : workspaceView === "habits" ? "navHabits" : workspaceView === "sleep" ? "navSleep" : workspaceView === "settings" ? "settingsTitle" : ["welcome", "quickstart"].includes(workspaceView) ? "welcomeKicker" : "fingerprintShort")}</strong><small>{["now", "planner"].includes(workspaceView) ? formatDate(language, planningDate) : workspaceView === "habits" ? t(language, "weeklyContinuity") : workspaceView === "sleep" ? t(language, "sleepKicker") : workspaceView === "settings" ? t(language, "settingsKicker") : t(language, "fingerprintKicker")}</small></span>
        </div>
        <div className="planner-top-actions">
          {prayerLoc.latitude !== null || preference?.city
            ? <span className="location-pill" data-source={prayerLoc.latitude !== null ? "gps" : "manual"}><MapPin size={14} /> {prayerLoc.latitude !== null ? t(language, "myLocation") : preference.city}</span>
            : <button type="button" className="location-pill location-missing" onClick={() => setWorkspaceView("fingerprint")}><MapPin size={14} /> {t(language, "setCity")}</button>}
        </div>
      </header>

      {isDemo && <div className="planner-demo-banner">{t(language, isShowcase ? "showcaseBanner" : "demoBanner")}</div>}
      <nav className="workspace-nav" aria-label={t(language, "planningSession")} onClickCapture={guardFingerprintLeave}>
        <button type="button" data-view="now" className={workspaceView === "now" ? "active" : ""} aria-current={workspaceView === "now" ? "page" : undefined} onClick={openNow}><span className="nav-icon"><Focus size={22} aria-hidden="true" /></span><span className="nav-label">{t(language, "navNow")}</span></button>
        <button type="button" data-view="planner" className={workspaceView === "planner" ? "active" : ""} aria-current={workspaceView === "planner" ? "page" : undefined} onClick={() => setWorkspaceView("planner")}><span className="nav-icon"><CalendarDays size={22} aria-hidden="true" /></span><span className="nav-label">{t(language, "navDayShort")}</span></button>
        <button type="button" data-view="habits" className={workspaceView === "habits" ? "active" : ""} aria-current={workspaceView === "habits" ? "page" : undefined} onClick={() => setWorkspaceView("habits")}><span className="nav-icon"><Repeat2 size={22} aria-hidden="true" /></span><span className="nav-label">{t(language, "navHabitsShort")}</span></button>
        {/* «حسابي»: the profile card and every setting (like other apps' account tab).
            Sleep and the day profile also open from here. */}
        <button type="button" data-view="settings" className={`settings-open ${["settings", "sleep", "fingerprint"].includes(workspaceView) ? "active" : ""}`} aria-current={workspaceView === "settings" ? "page" : undefined} onClick={() => setWorkspaceView("settings")}><span className="nav-icon"><UserRound size={22} aria-hidden="true" /></span><span className="nav-label">{t(language, "navAccount")}</span></button>
      </nav>
      {offlineSince && <div className="memory-status memory-offline" role="status"><TriangleAlert size={18} /><span>{t(language, "offlineBanner", { time: new Date(offlineSince).toLocaleString(isArabic ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }) })}</span></div>}
      {dataError && <div className="memory-status memory-error" role="alert"><TriangleAlert size={18} /><span>{dataError}</span><button type="button" onClick={onReload}><RotateCcw size={15} />{t(language, "reload")}</button></div>}
      {["planner", "now"].includes(workspaceView) && <PrayerDataStatus prayerData={prayerData} language={language} planZone={planZone} planZoneCity={prayerLoc.latitude !== null ? t(language, "myLocation") : preference?.city || ""} executionZone={savedZone ? executionZone : planZone} clockChanges={planClockChanges} onOpenSettings={() => setWorkspaceView("fingerprint")} />}
      <DayMemoryStatus memory={memory} language={language} syncFailed={syncFailed} onSync={syncSavedPlan} />
      {memory.pendingDates.length > 0 && <div className="memory-status memory-other-days"><span>{t(language, "memoryOtherDays")}</span>{memory.pendingDates.map((date) => <button type="button" key={date} disabled={memory.saving || !memory.durable} onClick={() => { setWorkspaceView("planner"); switchPlanningDate(date); }}><CalendarDays size={16} /><time>{date}</time></button>)}</div>}
      {!focus.active && <FocusRecovery focus={focus} language={language} canResume={canResumeFocus(focus.recovery, memory.saved, todayDate)} disabled={memory.loading || memory.saving || Boolean(memory.error) || memory.conflicts.length > 0 || !dataReady || Boolean(dataError)} />}
      {workspaceLocked && memory.conflicts.length === 0 && (lockFailed || lockLingering) && <div className="workspace-lock-bar" role={lockFailed ? "alert" : "status"}>
        {lockFailed ? <TriangleAlert size={18} /> : <Loader2 size={18} className="spin" />}
        <span><strong>{t(language, !lockFailed ? "lockedWaiting" : memory.error?.code === "OFFLINE_READ_ONLY" ? "memoryOffline" : "lockedTitle")}</strong>{lockFailed && memory.error?.code !== "OFFLINE_READ_ONLY" && <small dir="ltr">{dataError || (memory.error.code === "PENDING_PLAN" ? t(language, "lockedPending") : describeSaveError(memory.error).detail)}</small>}</span>
        {lockFailed && <button type="button" onClick={() => (dataError ? onReload() : memory.retry())}><RotateCcw size={15} />{t(language, "memoryRetry")}</button>}
      </div>}
      <fieldset className="memory-workspace" disabled={workspaceLocked}>
      {/* Not on the proposal step: its header already names the day, and the
          path itself should start on the first screen. */}
      {(workspaceView === "now" || (workspaceView === "planner" && (executing || step !== 3))) && (
        <WeekStrip
          language={language}
          today={todayDate}
          tomorrow={tomorrowDate}
          selected={planningDate}
          calendar={calendar}
          prayersFor={prayersFor}
          onSelect={selectStripDay}
          onCalendarChange={changeCalendar}
        />
      )}
      {["planner", "now"].includes(workspaceView) && showDayChoice && (
        <div className="evening-planning-prompt late-day-choice" role="group" aria-label={t(language, "lateDayTitle")}>
          <span><Sunset size={17} /><strong>{t(language, "lateDayTitle")}</strong><small>{t(language, lateDay.afterIsha ? "lateDayAfterIsha" : lateDay.shortDay ? "lateDayShort" : "eveningPromptDescription")}</small></span>
          <div className="late-day-actions">
            <button type="button" className="late-day-today" onClick={() => chooseLateDay("today")}><Sun size={16} />{t(language, "lateDayFinishToday")}</button>
            <button type="button" className="late-day-tomorrow" onClick={() => chooseLateDay("tomorrow")}>{t(language, "lateDayPrepareTomorrow")} {isArabic ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}</button>
          </div>
        </div>
      )}
      <SectionBoundary language={language} resetKey={workspaceView} onClose={workspaceView === "now" ? null : () => setWorkspaceView("now")}>
      <Suspense fallback={<div className="memory-status" role="status"><Loader2 size={16} className="spin" />{t(language, "loading")}</div>}>
      {workspaceView === "now" ? (
        <NowView
          planDate={planningDate}
          schedule={schedule}
          completedIds={completedIds}
          approved={memory.saved?.plan_date === todayDate && planningDate === todayDate}
          dayStart={dayStart}
          dayEnd={dayEnd}
          prayerData={prayerData}
          language={language}
          onFocus={startFocus}
          onToggleComplete={toggleComplete}
          onRecover={setRecoveringBlock}
          onOpenDay={() => { setWorkspaceView("planner"); setExecuting(true); }}
          onPlan={openPlanner}
          onSleep={() => setWorkspaceView("sleep")}
          onReview={() => setReviewOpen(true)}
          onStartRoutine={memory.loading || memory.error || memory.conflicts.length ? null : startRoutine}
          onShareDay={canShareDay ? () => setShareOpen(true) : null}
          bedtime={preference?.sleep_start_time || ""}
          zone={executionZone}
          harvest={harvest}
          onMoveToTomorrow={memory.loading || memory.error ? null : (items) => moveTasksToPlanningDate(items, tomorrowDate)}
          streak={streak}
          weekOne={weekOne}
          installCard={isShowcase ? null : <InstallCard language={language} today={todayDate} />}
          waiting={
            planningDate === todayDate && overdue.count > 0 ? (
              nowOverdueOpen ? (
                <OverdueReview
                  language={language}
                  overdue={overdue}
                  busy={overdueBusy}
                  onResolve={resolveOverdue}
                  onKeepEssential={keepEssentialOverdue}
                  onDismiss={() => setNowOverdueOpen(false)}
                />
              ) : (
                <button type="button" className="now-waiting" onClick={() => setNowOverdueOpen(true)}>
                  <CalendarDays size={17} />
                  <span>{t(language, "nowWaiting", { count: overdue.count })}</span>
                  <strong>{t(language, "nowWaitingOpen")}</strong>
                </button>
              )
            ) : null
          }
        />
      ) : workspaceView === "sleep" ? (
        <SleepCalculator
          key={preference?.id || "sleep"}
          preference={preference}
          language={language}
          sample={isShowcase}
          zone={planZone}
          latitudeRule={latitudeRule}
          asrSchool={asrSchool}
          onSave={savePreference}
          onAddNap={({ date, start, end, minutes, title }) => onAddBlock({
            title,
            block_type: "fixed",
            scheduled_date: date,
            start_time: start,
            end_time: end,
            duration_minutes: minutes,
            is_locked: true,
            generated_by: "user",
            color_key: "amber",
            linked_task_id: "",
            linked_task_title: "",
            relative_offset_minutes: 0,
          })}
          onOpenPlanner={() => setWorkspaceView("planner")}
        />
      ) : workspaceView === "fingerprint" ? (
        <DayFingerprint
          key={preference?.id || "new-fingerprint"}
          preference={preference}
          language={language}
          prayerTimes={prayerData.confirmed ? prayerData.timings : {}}
          latitudeRule={latitudeRule}
          onLatitudeRuleChange={changeLatitudeRule}
          asrSchool={asrSchool}
          onAsrSchoolChange={changeAsrSchool}
          prayerRules={prayerRules}
          onPrayerRulesChange={changePrayerRules}
          onSave={saveFingerprint}
          onSaveLocation={async (changes) => { await savePreference(changes); setMessage(t(language, "locationSavedNote")); }}
          registerLeaveGuard={(guard) => { fingerprintGuard.current = guard; }}
          onOpenPlanner={openPlanner}
        />
      ) : workspaceView === "quickstart" ? (
        <QuickStart
          key={preference?.id || "new-quickstart"}
          language={language}
          preference={preference}
          habits={habits}
          onFinish={finishQuickStart}
        />
      ) : workspaceView === "welcome" ? (
        <WelcomeSetup
          language={language}
          preference={preference}
          habits={habits}
          fajr={nextPrayerData.confirmed ? nextPrayerData.timings.Fajr || "" : ""}
          onFinish={finishWelcome}
          onSkip={skipWelcome}
        />
      ) : workspaceView === "settings" ? (
        <SettingsView
          language={language}
          theme={theme}
          user={user}
          isDemo={isDemo}
          isShowcase={isShowcase}
          preference={preference}
          asrSchool={asrSchool}
          latitudeRule={latitudeRule}
          reminderEnabled={reminderEnabled}
          reminderTime={reminderTime}
          prayerReminders={prayerReminders}
          prayerReminderLead={prayerLead}
          onPrayerReminderLeadChange={changePrayerLead}
          notificationsBlocked={notificationPermission === "denied"}
          onLanguageChange={onLanguageChange}
          onThemeChange={onThemeChange}
          onAsrSchoolChange={changeAsrSchool}
          prayerRules={prayerRules}
          onPrayerRulesChange={changePrayerRules}
          onLatitudeRuleChange={changeLatitudeRule}
          onToggleReminder={toggleEveningReminder}
          onTogglePrayerReminders={notificationsSupported ? togglePrayerReminders : null}
          onExportData={onExportData}
          onEditProfile={() => setWorkspaceView("fingerprint")}
          onOpenSleep={() => setWorkspaceView("sleep")}
          calendar={calendar}
          onCalendarChange={changeCalendar}
          onSaveProfile={(changes) => savePreference(changes)}
          onSendFeedback={onSendFeedback}
          onDeleteAccount={onDeleteAccount}
          onAccountDeleted={onAccountDeleted}
          onCreateAccount={onCreateAccount}
          stats={profileStats}
          onExit={onExit}
        />
      ) : workspaceView === "habits" ? (
        <HabitsView
          habits={habits}
          logs={habitLogs}
          language={language}
          today={todayDate}
          onAddHabit={onAddHabit}
          onUpdateHabit={onUpdateHabit}
          onOpenStarter={onOpenStarter}
          onShareHabits={habits.some((habit) => habit.active !== false) ? (day = null) => setRoutineShare({ day: Number.isInteger(day) ? day : null }) : null}
          zaid={zaidEnabled() ? {
            isDemo,
            scope: isShowcase ? "showcase" : isDemo ? "demo" : user?.id || "account",
            context: zaidContext({ language, timings: reminderPrayerData.confirmed ? reminderPrayerData.timings : null, habits }),
            onAsk: onAskZaid,
            onUndoBook: onDeleteHabit,
            onCreateAccount: isDemo ? onCreateAccount : null,
          } : null}
          onCheckIn={(habit, logDate = todayDate) => {
            if (planningDate !== todayDate) switchPlanningDate(todayDate);
            setHabitCheckIn({ habit, logDate, defaultDuration: habit.duration_minutes });
          }}
          onOpenPlanner={openPlanner}
        />
      ) : !executing ? (
        <>
          <Stepper language={language} step={step} />
          <main className="planner-main wizard-main">
            {step !== 3 && <section className="wizard-intro">
              <h1>{t(language, "prepareDayTitle")}</h1>
            </section>}
            {/* Today/tomorrow is chosen in the week strip above. */}

            {dataError && <div className="planner-alert" role="alert">{dataError} <button type="button" onClick={onReload}>{t(language, "reload")}</button></div>}

            {step === 1 && (
              <>
                {planningDate === todayDate && overdue.count > 0 && !overdueDismissed && (
                  <OverdueReview
                    language={language}
                    overdue={overdue}
                    busy={overdueBusy}
                    onResolve={resolveOverdue}
                    onKeepEssential={keepEssentialOverdue}
                    onDismiss={() => setOverdueDismissed(true)}
                  />
                )}
                <div className="prepare-layout">
                  <TaskComposer language={language} targetDate={planningDate} tasks={tasks} blocks={blocks} prayerTimings={prayerData.canSchedule ? prayerData.timings : null} prayerRules={prayerRules} onAddTask={onAddTask} onAddBlock={onAddBlock} onUpdateTask={onUpdateTask} />
                  <DaySetupPanel
                    language={language}
                    dayStart={dayStart}
                    dayEnd={dayEnd}
                    onDayStartChange={setDayStart}
                    onDayEndChange={setDayEnd}
                    prayerData={prayerData}
                  />
                </div>
                <details className="planning-details"><summary><BrainCircuit size={18} />{t(language, "planningHelperTitle")}<ChevronDown size={16} /></summary><section className="planning-helper" aria-label={t(language, "planningHelperTitle")}>
                  <BrainCircuit size={21} /><div><strong>{t(language, "planningHelperTitle")}</strong><p>{t(language, !activeTasks.length ? "planningHelperEmpty" : !planTimesReady ? "planningHelperWaiting" : proposalVariants.full.unscheduled.length ? "planningHelperFull" : "planningHelperReady", { count: activeTasks.length, minutes: Math.round(proposalVariants.full.capacity?.bufferMinutes || 0) })}</p></div>
                  <button type="button" onClick={() => setWorkspaceView("sleep")}><BedDouble size={17} />{t(language, "navSleep")}</button>
                </section></details>
                <CarryOverTasks language={language} tasks={carryTasks} busyIds={movingIds} onMove={moveTasksToPlanningDate} />
                <TaskSuggestions language={language} suggestions={taskSuggestions} acceptingKey={acceptingSuggestion} onAccept={acceptSuggestion} />
                <footer className="wizard-actions prepare-actions">
                  <span>{activeTasks.length + fixedBlocks.length} {t(language, "blocks")}</span>
                  <button className="planner-primary" type="button" disabled={!hasEntries || !validDayBounds || !planTimesReady} onClick={() => { resetProposal(false); setStep(3); }}>
                    {t(language, "buildProposal")} <ContinueIcon size={18} />
                  </button>
                </footer>
              </>
            )}


            {step === 3 && (
              <DayPlanPanel
                language={language}
                targetDate={planningDate}
                schedule={schedule}
                proposal={proposal}
                variants={proposalVariants}
                recommendation={planRecommendation}
                selectedVariant={selectedVariant}
                isFuture={isFuturePlan}
                dayStart={dayStart}
                dayEnd={dayEnd}
                editing={editing}
                approved={approved}
                dataLoading={dataLoading || memory.saving}
                canApprove={planTimesReady && !dataError}
                onMove={moveBlock}
                onMessage={setMessage}
                onApprove={approvePlan}
                onVariantChange={(variant) => {
                  if (completedIds.size) { setMessage(t(language, "memoryKeepProgress")); return; }
                  setSelectedVariant(variant); setSchedule(proposalVariants[variant].schedule); setApproved(false); setEditing(false);
                }}
                onToggleEditing={() => { setEditing((value) => !value); setApproved(false); }}
                onReset={() => resetProposal()}
                onBack={() => setStep(1)}
                onPrepareTomorrow={() => { writeLateChoice(todayDate); setLateChoiceDate(todayDate); switchPlanningDate(tomorrowDate); }}
                onFillGap={fillGap}
              />
            )}
          </main>
        </>
      ) : (
        <ExecutionView
          onShareRoutine={() => setRoutineShare("day")}
          schedule={schedule}
          planDate={planningDate}
          capacity={executionCapacity}
          dayStart={dayStart}
          dayEnd={dayEnd}
          language={language}
          completedIds={completedIds}
          actualByBlock={actualByBlock}
          currentEnergy={currentEnergy}
          rescueSummary={rescueSummary}
          reviewed={Boolean(reviewForDate)}
          onToggleComplete={toggleComplete}
          onFocus={startFocus}
          onRecover={setRecoveringBlock}
          onRescueDay={() => setRescueDayOpen(true)}
          onReview={() => setReviewOpen(true)}
          onEditPlan={() => { setExecuting(false); setStep(3); }}
          onFillGap={fillGap}
          onStartRoutine={startRoutine}
          gapsDisabled={memory.loading || Boolean(memory.error) || memory.conflicts.length > 0}
          zone={executionZone}
        />
      )}

      </Suspense>
      </SectionBoundary>
      {undoDrop ? (
        <div className="planner-toast undo-toast" role="status">
          <span>{t(language, "droppedWithUndo", { title: undoDrop.items.map((item) => item.title).join("، ") })}</span>
          <button type="button" onClick={undoLastDrop}><RotateCcw size={15} />{t(language, "undo")}</button>
        </div>
      ) : undoComplete && !routine ? (
        <div className="planner-toast undo-toast completion-toast" role="status" key={undoComplete.at}>
          <span><Check size={16} className="draw-check" aria-hidden="true" />{t(language, undoComplete.moment === "allPrayers" ? "allPrayersWithUndo" : undoComplete.moment === "prayerDone" ? "prayerDoneWithUndo" : "completedWithUndo", { title: undoComplete.title })}</span>
          {undoComplete.moment === "allPrayers" && canShareDay && <button type="button" onClick={() => { setUndoComplete(null); setShareOpen(true); }}><Share2 size={15} aria-hidden="true" />{t(language, "shareDay")}</button>}
          <button type="button" onClick={undoLastComplete}><RotateCcw size={15} />{t(language, "undo")}</button>
        </div>
      ) : undoFork ? (
        <div className="planner-toast undo-toast fork-toast" role="status" key={undoFork.at}>
          <span>{t(language, "blueprintAdded", { items: habitCount(undoFork.ids.length, language) })}</span>
          <button type="button" onClick={undoLastFork}><RotateCcw size={15} />{t(language, "undo")}</button>
        </div>
      ) : undoMove ? (
        <div className="planner-toast undo-toast move-toast" role="status" key={undoMove.at}>
          <span>{undoMove.text}</span>
          <button type="button" onClick={undoLastMove}><RotateCcw size={15} />{t(language, "undo")}</button>
        </div>
      ) : message && !routine && <div className="planner-toast" role="status"><Check size={16} /> {message}</div>}
      {focus.active && (
        <FocusSession
          key={focus.active.run_id}
          block={focus.active.block}
          session={focus.active}
          language={language}
          storageError={focus.error}
          onCheckpoint={focus.checkpoint}
          onClose={focus.suspend}
          onComplete={completeFocusSession}
        />
      )}
      {actualTimeCheckIn && (
        <ActualTimeDialog
          block={actualTimeCheckIn}
          language={language}
          onClose={() => setActualTimeCheckIn(null)}
          onSave={async (actualMinutes, taskFinished) => {
            const block = actualTimeCheckIn;
            setActualTimeCheckIn(null);
            await completeTaskWithActual(block, actualMinutes, taskFinished);
          }}
          onSkip={(taskFinished) => {
            setBlockCompleted(actualTimeCheckIn.id, true, undefined, taskFinished);
            setActualTimeCheckIn(null);
          }}
        />
      )}
      {recoveringBlock && recoverySuggestions && (
        <RecoveryDialog
          block={recoveringBlock}
          language={language}
          suggestions={recoverySuggestions}
          onClose={() => setRecoveringBlock(null)}
          onSelect={recoverTask}
        />
      )}
      {rescueDayOpen && (
        <RescueDayDialog
          schedule={schedule}
          completedIds={completedIds}
          currentEnergy={currentEnergy}
          language={language}
          onClose={() => setRescueDayOpen(false)}
          onApply={rescueDay}
        />
      )}
      {reviewOpen && (
        <DailyReviewDialog
          language={language}
          schedule={schedule}
          completedIds={completedIds}
          actualByBlock={actualByBlock}
          existingReview={reviewForDate}
          onClose={() => setReviewOpen(false)}
          onSubmit={submitDailyReview}
        />
      )}
      <SectionBoundary sheet language={language} onClose={() => { setRoutineShare(null); setShareOpen(false); setRoutine(null); if (forkOpen && onBlueprintDone) onBlueprintDone(); }}>
      <Suspense fallback={<SheetFallback language={language} />}>
      {routineShare && <BlueprintShareSheet language={language} schedule={routineShare === "day" ? schedule : null} initialDay={routineShare === "day" ? null : routineShare.day} habits={habits} author={profileName({ isDemo, preference, user, guest: "" })} planDay={weekdayOf(planningDate)} weekStartsOn={language === "en" ? 0 : 6} onClose={() => setRoutineShare(null)} />}
      {forkOpen && (
        <BlueprintForkSheet
          language={language}
          blueprint={blueprint}
          previewFor={previewFork}
          today={todayDate}
          tomorrow={tomorrowDate}
          weekStartsOn={language === "en" ? 0 : 6}
          busy={forkBusy}
          error={forkError}
          onAdd={addBlueprint}
          onClose={() => { if (onBlueprintDone) onBlueprintDone(); }}
        />
      )}
      {shareOpen && <ShareDaySheet language={language} planDate={planningDate} schedule={schedule} completedIds={completedIds} onClose={() => setShareOpen(false)} />}
      {routine && (
        <RoutinePlayer
          steps={routine.steps}
          title={routine.title}
          language={language}
          habitsById={new Map(habits.map((habit) => [habit.id, habit]))}
          onCompleteStep={completeRoutineStep}
          onClose={() => setRoutine(null)}
        />
      )}
      </Suspense>
      </SectionBoundary>
      {carryOffer && onCarry && <DemoCarrySheet language={language} offer={carryOffer} onCarry={onCarry} onDecline={onCloseCarry} />}
      {habitCheckIn && (
        <HabitCheckInDialog
          habit={habitCheckIn.habit}
          logDate={habitCheckIn.logDate}
          today={todayDate}
          defaultDuration={habitCheckIn.defaultDuration}
          existingLog={(habitCheckIn.logDate === planningDate && savedPlanRef.current?.snapshot.habit_results?.[habitCheckIn.habit.id]?.actual_amount > 0
            ? savedPlanRef.current.snapshot.habit_results[habitCheckIn.habit.id]
            : null) || habitLogs.find((log) => log.habit_id === habitCheckIn.habit.id && log.log_date === habitCheckIn.logDate)}
          language={language}
          onClose={() => setHabitCheckIn(null)}
          onSubmit={submitHabitResult}
        />
      )}
      </fieldset>
    </div>
  );
}
