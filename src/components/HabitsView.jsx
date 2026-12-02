import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  CalendarCheck2,
  Check,
  CircleCheckBig,
  Dumbbell,
  Gauge,
  HeartHandshake,
  Loader2,
  Minimize2,
  MoonStar,
  Pause,
  Pencil,
  Play,
  Plus,
  Share2,
  Repeat2,
  Sparkles,
  Target,
  Timer,
  X,
  Zap,
} from "lucide-react";
import { getLocalDate, habitBelongsToDate } from "@/lib/dayPath";
import { buildHabitResultPayload, canUpdateHabitResult, clearedHabitResult, habitLogCountsAsDone, habitOutcome, habitQuickAmounts, initialCheckInAmount } from "@/lib/habitOutcome";
import { habitWeekDots, habitWeekResult, missedYesterday, weeklyStats } from "@/lib/habitStats";
import ActionMenu from "@/components/ActionMenu";
import SheetFallback from "@/components/SheetFallback";
import SectionBoundary from "@/components/SectionBoundary";
import { localizeTitle, t } from "@/lib/i18n";
import { STARTER_TEMPLATES } from "@/lib/starterTemplates";
import { habitCount } from "@/lib/blueprint";
import { availableLibraryItems, habitFromLibrary } from "@/lib/habitLibrary";

// AUDIT.md A-09: Zaid (switched off) and «أسبوعي» load on first use.
const ZaidSheet = lazy(() => import("@/components/ZaidSheet"));
const ZaidMark = lazy(() => import("@/components/ZaidSheet").then((module) => ({ default: module.ZaidMark })));
const WeeklyRoutine = lazy(() => import("@/components/WeeklyRoutine"));

// Ready-made awrad and habits, one tap each. Items already added disappear.
export function HabitLibrary({ language, habits = [], onAddHabit, compact = false }) {
  const [busyKey, setBusyKey] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const items = availableLibraryItems(habits);
  if (!items.length && !notice) return null;
  const add = async (item) => {
    setBusyKey(item.key);
    setError("");
    setNotice("");
    try {
      await onAddHabit(habitFromLibrary(item));
      setNotice(t(language, "habitLibraryAdded", { title: localizeTitle(item.title, language), anchor: t(language, `habitAnchor_${item.preferred_anchor}`) }));
    } catch {
      setError(t(language, "habitLibraryError"));
    } finally {
      setBusyKey("");
    }
  };
  return (
    <section className={`habit-library ${compact ? "compact" : ""}`} aria-labelledby="habit-library-title">
      <header>
        <span className="habit-library-icon"><Sparkles size={18} /></span>
        <div><h2 id="habit-library-title">{t(language, "habitLibraryTitle")}</h2><p>{t(language, "habitLibraryDescription")}</p></div>
      </header>
      {["wird", "habit"].map((group) => {
        const groupItems = items.filter((item) => item.group === group);
        if (!groupItems.length) return null;
        return (
          <div className="habit-library-group" key={group} role="group" aria-label={t(language, `habitLibraryGroup_${group}`)}>
            <small>{t(language, `habitLibraryGroup_${group}`)}</small>
            <div>
              {groupItems.map((item) => {
                const Icon = categoryIcon(item.category);
                return (
                  <button type="button" key={item.key} className="habit-library-chip" data-key={item.key} disabled={Boolean(busyKey)} onClick={() => add(item)}>
                    {busyKey === item.key ? <Loader2 className="spin" size={15} /> : <Icon size={15} />}
                    <span><strong>{localizeTitle(item.title, language)}</strong><small>{item.amount} {formatHabitUnit(language, item.unit)} · {t(language, `habitAnchor_${item.preferred_anchor}`)}</small></span>
                    <Plus size={15} className="habit-library-plus" />
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {notice && <p className="habit-library-notice" role="status"><Check size={14} />{notice}</p>}
      {error && <p className="habit-form-error" role="alert">{error}</p>}
    </section>
  );
}

const CATEGORY_OPTIONS = [
  { value: "worship", icon: MoonStar },
  { value: "health", icon: Dumbbell },
  { value: "knowledge", icon: BookOpen },
  { value: "family", icon: HeartHandshake },
  { value: "personal", icon: Activity },
];

const UNIT_OPTIONS = ["minutes", "pages", "hizb", "repetitions", "rakahs", "kilometers"];
const ANCHOR_OPTIONS = ["flexible", "after_fajr", "morning", "after_dhuhr", "after_asr", "after_maghrib", "after_isha"];
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const ENERGY_OPTIONS = ["low", "medium", "high"];


function formatHabitUnit(language, unit) {
  return t(language, `habitUnit_${unit}`);
}

function categoryIcon(category) {
  return CATEGORY_OPTIONS.find((option) => option.value === category)?.icon || Activity;
}


// Builds a new habit, or edits one when `habit` is given. For a habit
// measured in minutes the target already is the time, so the form does not
// ask for the duration (or the minimum's duration) a second time.
function HabitComposer({ language, habit = null, presetDays = null, onAdd, onClose }) {
  const editing = Boolean(habit);
  const [title, setTitle] = useState(habit?.title || "");
  const [category, setCategory] = useState(habit?.category || "personal");
  const [amount, setAmount] = useState(habit?.amount ?? 30);
  const [unit, setUnit] = useState(habit?.unit || "minutes");
  const [duration, setDuration] = useState(habit?.duration_minutes ?? 30);
  const [minimumAmount, setMinimumAmount] = useState(habit?.minimum_amount ?? 5);
  const [minimumDuration, setMinimumDuration] = useState(habit?.minimum_duration_minutes ?? 5);
  const [energy, setEnergy] = useState(habit?.energy_required || "low");
  const [anchor, setAnchor] = useState(habit?.preferred_anchor || "flexible");
  const [days, setDays] = useState(Array.isArray(habit?.repeat_days) && habit.repeat_days.length ? habit.repeat_days.map(Number) : presetDays || WEEKDAYS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const timeIsTarget = unit === "minutes";

  const toggleDay = (day) => {
    setDays((current) => current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!title.trim() || Number(amount) <= 0 || !days.length) {
      setError(t(language, "habitFormError"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const target = Number(amount);
      const minimum = Math.min(target, Math.max(1, Number(minimumAmount)));
      // 240 minutes is the most a habit's duration may be (Base44 schema).
      const minutes = timeIsTarget ? Math.min(240, Math.max(5, Math.round(target))) : Number(duration);
      const fields = {
        title: title.trim(),
        category,
        amount: target,
        unit,
        duration_minutes: minutes,
        energy_required: energy,
        minimum_amount: minimum,
        minimum_unit: unit,
        minimum_duration_minutes: Math.min(minutes, Math.max(5, timeIsTarget ? Math.round(minimum) : Number(minimumDuration))),
        preferred_anchor: anchor,
        repeat_days: days,
        frequency_per_week: days.length,
      };
      // Editing keeps the habit's history fields (active, counts) as they are.
      await onAdd(editing ? fields : { ...fields, completed_today: false, completion_count: 0, active: true });
      onClose();
    } catch {
      setError(t(language, "habitSaveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="habit-composer" aria-labelledby="habit-composer-title">
      <header>
        <div><span className="section-kicker">{t(language, "measurableHabit")}</span><h2 id="habit-composer-title">{t(language, editing ? "habitEditTitle" : "buildHabitTitle")}</h2></div>
        <button type="button" className="planner-icon-button" onClick={onClose} title={t(language, "close")}><X size={18} /></button>
      </header>
      <form onSubmit={submit}>
        <label className="planner-field habit-title-field">
          <span>{t(language, "habitName")}</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t(language, "habitNamePlaceholder")} autoFocus />
        </label>

        <fieldset className="habit-category-fieldset">
          <legend>{t(language, "habitCategory")}</legend>
          <div>
            {CATEGORY_OPTIONS.map((option) => {
              const Icon = option.icon;
              return <button key={option.value} type="button" className={category === option.value ? "active" : ""} aria-pressed={category === option.value} onClick={() => setCategory(option.value)}><Icon size={16} />{t(language, `habitCategory_${option.value}`)}</button>;
            })}
          </div>
        </fieldset>

        <div className="habit-measure-grid">
          <label className="planner-field">
            <span>{t(language, "habitTarget")}</span>
            <input type="number" min="1" max="1000" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </label>
          <label className="planner-field">
            <span>{t(language, "habitUnit")}</span>
            <select value={unit} onChange={(event) => setUnit(event.target.value)}>{UNIT_OPTIONS.map((value) => <option value={value} key={value}>{formatHabitUnit(language, value)}</option>)}</select>
          </label>
          {!timeIsTarget && <label className="planner-field">
            <span>{t(language, "habitTimeNeeded")}</span>
            <select value={duration} onChange={(event) => setDuration(event.target.value)}>{[...new Set([5, 10, 15, 20, 30, 45, 60, 90, 120, Number(duration)])].sort((a, b) => a - b).map((value) => <option value={value} key={value}>{t(language, "minutes", { value })}</option>)}</select>
          </label>}
        </div>

        <fieldset className="habit-energy-fieldset">
          <legend>{t(language, "habitEnergy")}</legend>
          <div>
            {ENERGY_OPTIONS.map((value) => (
              <button key={value} type="button" className={energy === value ? "active" : ""} aria-pressed={energy === value} onClick={() => setEnergy(value)}>
                <span>{[1, 2, 3].map((item) => <Zap size={14} key={item} className={item <= ENERGY_OPTIONS.indexOf(value) + 1 ? "on" : ""} />)}</span>{t(language, value)}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="habit-rhythm-grid">
          <label className="planner-field">
            <span>{t(language, "habitAnchor")}</span>
            <select value={anchor} onChange={(event) => setAnchor(event.target.value)}>{ANCHOR_OPTIONS.map((value) => <option value={value} key={value}>{t(language, `habitAnchor_${value}`)}</option>)}</select>
          </label>
          <div className="habit-days-field">
            <span>{t(language, "repeatOn")}</span>
            <div>{WEEKDAYS.map((day) => <button key={day} type="button" className={days.includes(day) ? "active" : ""} aria-pressed={days.includes(day)} onClick={() => toggleDay(day)}>{t(language, `weekday_${day}`)}</button>)}</div>
          </div>
        </div>

        <div className="habit-minimum-band">
          <span className="habit-minimum-icon"><Minimize2 size={17} /></span>
          <div><strong>{t(language, "habitMinimumTitle")}</strong><small>{t(language, "habitMinimumDescription")}</small></div>
          <label className="planner-field"><span>{t(language, "habitMinimumAmount")}</span><input type="number" min="1" max={Math.max(1, Number(amount))} value={minimumAmount} onChange={(event) => setMinimumAmount(event.target.value)} /></label>
          {!timeIsTarget && <label className="planner-field"><span>{t(language, "habitMinimumTime")}</span><select value={minimumDuration} onChange={(event) => setMinimumDuration(event.target.value)}>{[...new Set([5, 10, 15, 20, 30, Number(minimumDuration)])].sort((a, b) => a - b).map((value) => <option value={value} key={value}>{t(language, "minutes", { value })}</option>)}</select></label>}
        </div>

        <div className="habit-preview">
          <Sparkles size={17} />
          <span><small>{t(language, "habitWillAppearAs")}</small><strong>{title.trim() || t(language, "habitPreviewFallback")} · {amount} {formatHabitUnit(language, unit)}</strong></span>
        </div>
        {error && <p className="habit-form-error" role="alert">{error}</p>}
        <button className="planner-primary habit-save-button" type="submit" disabled={saving}>{saving ? <Loader2 className="spin" size={18} /> : editing ? <Check size={18} /> : <Plus size={18} />}{t(language, editing ? "saveHabitChanges" : "addHabit")}</button>
      </form>
    </section>
  );
}

export function HabitCheckInDialog({ habit, logDate = getLocalDate(), today: todayDate = getLocalDate(), existingLog, defaultDuration, language, onClose, onSubmit }) {
  const [amount, setAmount] = useState(() => initialCheckInAmount(existingLog));
  const [duration, setDuration] = useState(existingLog?.actual_duration_minutes ?? defaultDuration ?? habit.duration_minutes ?? 20);
  const [note, setNote] = useState(existingLog?.note || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const amountInput = useRef(null);
  const target = Number(habit.amount || 1);
  const quick = habitQuickAmounts(habit);
  const title = localizeTitle(habit.title, language);
  const actual = Number(amount || 0);
  const outcome = habitOutcome({ actual_amount: actual }, habit);
  const status = outcome === "none" ? "none" : outcome;
  const unitLabel = formatHabitUnit(language, habit.unit);
  const chooseSome = () => {
    if (actual >= quick.minimum) setAmount("");
    window.requestAnimationFrame(() => amountInput.current?.focus());
  };

  const save = async (payload) => {
    setSaving(true);
    setError("");
    try {
      await onSubmit(payload);
      onClose();
    } catch {
      setError(t(language, "habitResultSaveError"));
    } finally {
      setSaving(false);
    }
  };
  const submit = (event) => {
    event.preventDefault();
    if (actual <= 0) return;
    save(buildHabitResultPayload({ habit, logDate, actualAmount: actual, durationMinutes: duration, note }));
  };
  // A result logged by mistake can be taken back (the day returns to "not logged").
  const canClear = Number(existingLog?.actual_amount || 0) > 0;
  const isPastDay = logDate < todayDate;

  return (
    <div className="recovery-backdrop" role="presentation">
      <section className="recovery-dialog habit-checkin-dialog" role="dialog" aria-modal="true" aria-labelledby="habit-checkin-title">
        <header>
          <div><span className="section-kicker">{isPastDay ? t(language, "habitLogFor", { date: t(language, "habitYesterday") }) : t(language, "habitActualResult")}</span><h2 id="habit-checkin-title">{title}</h2><p>{t(language, "habitCheckInDescription")}</p></div>
          <button className="focus-close" type="button" onClick={onClose} title={t(language, "close")}><X size={20} /></button>
        </header>
        <form className="habit-checkin-form" onSubmit={submit}>
          <div className="habit-quick-results" role="group" aria-label={t(language, "habitChooseResult")}>
            <button type="button" className={status === "full" ? "active" : ""} aria-pressed={status === "full"} onClick={() => setAmount(quick.full)}>{t(language, "habitQuickFull")}<small>{quick.full} {unitLabel}</small></button>
            {quick.hasDistinctMinimum && <button type="button" className={status === "minimum" && actual === quick.minimum ? "active" : ""} aria-pressed={status === "minimum" && actual === quick.minimum} onClick={() => setAmount(quick.minimum)}>{t(language, "habitQuickMinimum")}<small>{quick.minimum} {unitLabel}</small></button>}
            <button type="button" className={status === "partial" ? "active" : ""} aria-pressed={status === "partial"} onClick={chooseSome}>{t(language, "habitQuickSome")}<small>{t(language, "habitActualAmount")}</small></button>
          </div>
          {status === "none" ? <p className="habit-checkin-hint">{t(language, "habitPickResultFirst")}</p> : <div className={`habit-result-status ${status}`}>
            {status === "full" ? <CircleCheckBig size={20} /> : status === "minimum" ? <Minimize2 size={20} /> : <Gauge size={20} />}
            <span><strong>{t(language, `habitResult_${status}`)}</strong><small>{t(language, "habitResultTarget", { value: target, unit: unitLabel })}</small></span>
          </div>}
          <div className="habit-checkin-grid">
            <label className="planner-field"><span>{t(language, "habitActualAmount")}</span><div className="habit-amount-input"><input ref={amountInput} type="number" min="0" step="any" inputMode="decimal" value={amount} placeholder="0" onChange={(event) => setAmount(event.target.value)} /><em>{unitLabel}</em></div></label>
            <label className="planner-field"><span>{t(language, "habitActualTime")}</span><div className="habit-amount-input"><input type="number" min="0" max="1440" value={duration} onChange={(event) => setDuration(event.target.value)} /><em>{t(language, "minuteShort")}</em></div></label>
          </div>
          <label className="planner-field"><span>{t(language, "habitNoteOptional")}</span><input value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder={t(language, "habitNotePlaceholder")} /></label>
          {error && <p className="habit-form-error" role="alert">{error}</p>}
          <button className="planner-primary habit-checkin-save" type="submit" disabled={saving || actual <= 0}>{saving ? <Loader2 className="spin" size={18} /> : <Check size={18} />}{t(language, existingLog ? "updateHabitResult" : "saveHabitResult")}</button>
          {canClear && <button className="planner-secondary habit-checkin-clear" type="button" disabled={saving} onClick={() => save(clearedHabitResult(habit, logDate))}><X size={16} />{t(language, "habitClearResult")}</button>}
        </form>
      </section>
    </div>
  );
}

// "today" is the plan's today (the city's date), passed in by the dashboard.
// Launch L2: «ابدأ بقالب جاهز» — Bakoor's own templates (src/lib/starterTemplates.js),
// three first, the rest on request. A tap opens the usual template sheet
// (choose the day or every week, edit, add). Hidden for good with «إخفاء».
const STARTERS_HIDDEN_KEY = "bakoor-starters-hidden-v1";
const FIRST_STARTERS = ["bukoor", "light-wird", "after-work"];
export function StarterTemplates({ language, onOpen }) {
  const [hidden, setHidden] = useState(() => { try { return window.localStorage.getItem(STARTERS_HIDDEN_KEY) === "1"; } catch { return false; } });
  const [all, setAll] = useState(false);
  if (hidden) return null;
  const ordered = [...STARTER_TEMPLATES].sort((a, b) => (FIRST_STARTERS.indexOf(a.id) + 1 || 99) - (FIRST_STARTERS.indexOf(b.id) + 1 || 99));
  const shown = all ? ordered : ordered.slice(0, 3);
  const hide = () => { try { window.localStorage.setItem(STARTERS_HIDDEN_KEY, "1"); } catch { /* this visit */ } setHidden(true); };
  return (
    <section className="starter-templates" aria-labelledby="starter-templates-title">
      <header>
        <h2 id="starter-templates-title">{t(language, "startersTitle")}</h2>
        <button type="button" className="text-button" onClick={hide}>{t(language, "startersHide")}</button>
      </header>
      <ul>
        {shown.map((template) => (
          <li key={template.id}>
            <button type="button" className="starter-template" onClick={() => onOpen(template)}>
              <strong>{template.name}</strong>
              <small>{template.blurb || ""}</small>
              <span className="starter-template-count">{habitCount(template.items.length, language)}</span>
            </button>
          </li>
        ))}
      </ul>
      {!all && ordered.length > 3 && <button type="button" className="text-button starter-templates-more" onClick={() => setAll(true)}>{t(language, "startersAll", { count: ordered.length })}</button>}
    </section>
  );
}

export default function HabitsView({ habits = [], logs = [], language, today: todayDate = null, onAddHabit, onUpdateHabit, onCheckIn, onOpenPlanner, onShareHabits = null, zaid = null, onOpenStarter = null }) {
  const [composerOpen, setComposerOpen] = useState(false);
  // «عاداتي» (today's list) or «أسبوعي» (the week, day by day).
  const [view, setView] = useState("list");
  const [presetDays, setPresetDays] = useState(null);
  // «زيد» builds a new habit by talking; the form stays one tap away.
  const [zaidOpen, setZaidOpen] = useState(false);
  const zaidReady = Boolean(zaid && (zaid.isDemo || zaid.onAsk));
  const [editingHabit, setEditingHabit] = useState(null);
  const today = todayDate || getLocalDate();
  const stats = useMemo(() => weeklyStats(habits, logs, today), [habits, logs, today]);
  const todayLogs = new Map(logs.filter((log) => log.log_date === today && Number(log.actual_amount) > 0).map((log) => [log.habit_id, log]));
  const isDoneToday = (habit) => habitLogCountsAsDone(todayLogs.get(habit.id), habit);
  // A short celebration on the card that just reached its minimum or full
  // target (not on first render, and not for results that were already there).
  const doneKey = habits.filter(isDoneToday).map((habit) => habit.id).sort().join("|");
  const previousDone = useRef(null);
  const [celebrating, setCelebrating] = useState(null);
  useEffect(() => {
    const done = new Set(doneKey ? doneKey.split("|") : []);
    if (previousDone.current) {
      const fresh = [...done].find((id) => !previousDone.current.has(id));
      if (fresh) {
        const log = todayLogs.get(fresh);
        const habit = habits.find((item) => item.id === fresh);
        setCelebrating({ id: fresh, full: habitOutcome(log, habit) === "full" });
      }
    }
    previousDone.current = done;
  }, [doneKey]);
  useEffect(() => {
    if (!celebrating) return undefined;
    const timer = window.setTimeout(() => setCelebrating(null), 2600);
    return () => window.clearTimeout(timer);
  }, [celebrating]);
  const dueToday = habits.filter((habit) => habitBelongsToDate(habit, today));
  const completedToday = dueToday.filter(isDoneToday).length;
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const openComposer = (day = null) => { setEditingHabit(null); setPresetDays(Number.isInteger(day) ? [day] : null); setComposerOpen(true); };
  // Copies a day's own habits (not the every-day ones, already there) to
  // other weekdays by adding those days to each habit.
  const copyDay = async (from, toDays) => {
    let changed = 0;
    for (const habit of habits.filter((item) => item.active !== false)) {
      const days = Array.isArray(habit.repeat_days) && habit.repeat_days.length ? habit.repeat_days.map(Number) : WEEKDAYS;
      if (!days.includes(from) || days.length === 7) continue;
      const next = [...new Set([...days, ...toDays])].sort((a, b) => a - b);
      if (next.length === days.length) continue;
      await onUpdateHabit(habit.id, { repeat_days: next, frequency_per_week: next.length });
      changed += 1;
    }
    return changed;
  };
  const openNewHabit = () => (zaidReady ? setZaidOpen(true) : openComposer());

  // A list, not cards (Things 3 / Fabulous): a result circle, the name with
  // one line of detail, the week as seven dots, and a "…" menu for the rest.
  return (
    <main className="planner-main habits-main is-list">
      <section className="habits-head">
        <h1>{t(language, "habitsTitle")}</h1>
        {onShareHabits && <button type="button" className="planner-icon-button habits-share" onClick={onShareHabits} aria-label={t(language, "blueprintShareHabits")} title={t(language, "blueprintShareHabits")}><Share2 size={20} aria-hidden="true" /></button>}
        <button type="button" className="planner-primary habits-add" onClick={openNewHabit}><Plus size={18} aria-hidden="true" />{t(language, "newHabit")}</button>
      </section>
      {zaidReady && (
        <button type="button" className="zaid-entry" onClick={() => setZaidOpen(true)}>
          <Suspense fallback={<span className="zaid-mark-slot" aria-hidden="true" />}><ZaidMark size={40} /></Suspense>
          <span><strong>{t(language, "zaidEntry")}</strong><small>{t(language, "zaidEntryHint")}</small></span>
        </button>
      )}
      {zaidOpen && zaidReady && (
        <SectionBoundary sheet language={language} onClose={() => setZaidOpen(false)}>
        <Suspense fallback={<SheetFallback language={language} />}>
        <ZaidSheet
          language={language}
          isDemo={zaid.isDemo}
          scope={zaid.scope}
          today={today}
          context={zaid.context}
          onAsk={zaid.onAsk}
          onBook={(record) => onAddHabit(record)}
          onUndoBook={zaid.onUndoBook}
          onOpenDay={onOpenPlanner}
          onManual={() => { setZaidOpen(false); openComposer(); }}
          onCreateAccount={zaid.onCreateAccount}
          onClose={() => setZaidOpen(false)}
        />
        </Suspense>
        </SectionBoundary>
      )}
      {habits.length > 0 && (
        <div className="gap-sheet-durations habits-views" role="tablist" aria-label={t(language, "habitsTitle")}>
          {["list", "week"].map((value) => <button type="button" role="tab" key={value} aria-selected={view === value} className={view === value ? "active" : ""} onClick={() => setView(value)}>{t(language, value === "list" ? "habitsViewList" : "habitsViewWeek")}</button>)}
        </div>
      )}
      {habits.length > 0 && view === "list" && <p className="habits-summary">{t(language, "habitsSummaryLine", { done: completedToday, total: dueToday.length, rate: stats.rate })}</p>}

      {composerOpen && !editingHabit && <HabitComposer key={presetDays ? presetDays.join() : "all"} language={language} presetDays={presetDays} onAdd={onAddHabit} onClose={() => setComposerOpen(false)} />}
      {editingHabit && <HabitComposer key={editingHabit.id} language={language} habit={editingHabit} onAdd={(changes) => onUpdateHabit(editingHabit.id, changes)} onClose={() => setEditingHabit(null)} />}

      {onOpenStarter && language === "ar" && habits.filter((habit) => habit.active !== false).length < 3 && view === "list" && <StarterTemplates language={language} onOpen={onOpenStarter} />}
      {habits.length > 0 && view === "week" ? (
        <SectionBoundary language={language} onClose={() => setView("list")}>
        <Suspense fallback={<div className="memory-status" role="status"><Loader2 size={16} className="spin" aria-hidden="true" />{t(language, "loading")}</div>}>
        <WeeklyRoutine
          language={language}
          habits={habits}
          today={today}
          weekStartsOn={language === "en" ? 0 : 6}
          onAddForDay={(day) => openComposer(day)}
          onCopyDay={copyDay}
          onShare={(day) => onShareHabits?.(day)}
        />
        </Suspense>
        </SectionBoundary>
      ) : habits.length === 0 ? (
        <section className="habit-list-section" aria-label={t(language, "habitsAndAwrad")}>
          <div className="habits-empty"><Repeat2 size={28} /><strong>{t(language, "noHabitsTitle")}</strong><p>{t(language, "noHabitsDescription")}</p><HabitLibrary language={language} habits={habits} onAddHabit={onAddHabit} compact /><button className="planner-secondary" type="button" onClick={openComposer}><Pencil size={16} />{t(language, "buildOwnHabit")}</button></div>
        </section>
      ) : (
        <ul className="habit-rows" aria-label={t(language, "habitsAndAwrad")}>
          {habits.map((habit) => {
            const title = localizeTitle(habit.title, language);
            const log = todayLogs.get(habit.id);
            const logDone = habitLogCountsAsDone(log, habit);
            const paused = habit.active === false;
            const due = habitBelongsToDate(habit, today);
            const unit = formatHabitUnit(language, habit.unit);
            const week = habitWeekResult(habit, logs, stats.dates);
            const dots = habitWeekDots(habit, logs, stats.dates);
            const lateDate = !paused ? missedYesterday(habit, logs, today) : null;
            const canCheck = !paused && (due || canUpdateHabitResult(log));
            const meta = paused
              ? t(language, "habitPaused")
              : log
                ? t(language, "habitLoggedLine", { value: log.actual_amount, unit: formatHabitUnit(language, log.actual_unit || habit.unit), result: t(language, `habitResult_${habitOutcome(log, habit)}`) })
                : [`${habit.amount} ${unit}`, t(language, `habitAnchor_${habit.preferred_anchor || "flexible"}`), ...(due ? [] : [t(language, "notScheduledToday")])].join(" · ");
            return (
              <li className={`habit-row ${paused ? "is-paused" : ""} ${logDone ? "is-done" : log ? "is-partial" : ""} ${celebrating?.id === habit.id ? "just-completed" : ""}`} key={habit.id}>
                {celebrating?.id === habit.id && <span className="habit-celebrate" role="status"><CircleCheckBig size={15} />{t(language, celebrating.full ? "habitCelebrateFull" : "habitCelebrateMinimum")}</span>}
                <button
                  type="button"
                  className="habit-check"
                  disabled={!canCheck}
                  aria-pressed={logDone}
                  aria-label={t(language, log ? "habitUpdateAria" : "habitCheckAria", { title })}
                  onClick={() => onCheckIn(habit)}
                >
                  {logDone ? <Check size={16} className="draw-check" aria-hidden="true" /> : log ? <Gauge size={14} aria-hidden="true" /> : null}
                </button>
                <div className="habit-row-copy">
                  <strong>{title}</strong>
                  <small>{meta}</small>
                </div>
                <span className="habit-week-dots" role="img" aria-label={t(language, "habitWeekDotsAria", { done: week.completed, expected: week.expected })}>
                  {dots.map((dot) => <i key={dot.date} className={`is-${dot.state}`} />)}
                </span>
                <ActionMenu
                  className="habit-row-menu"
                  label={t(language, "habitActions", { title })}
                  items={[
                    ...(lateDate ? [{ key: "late", icon: CalendarCheck2, label: t(language, "habitLogYesterday"), onSelect: () => onCheckIn(habit, lateDate) }] : []),
                    { key: "edit", icon: Pencil, label: t(language, "editHabit"), onSelect: () => { setComposerOpen(false); setEditingHabit(habit); } },
                    { key: "pause", icon: paused ? Play : Pause, label: t(language, paused ? "activateHabit" : "pauseHabit"), onSelect: () => onUpdateHabit(habit.id, { active: paused }) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}

      {habits.length > 0 && (
        <div className="habits-discover">
          <button type="button" className="planner-secondary" aria-expanded={discoverOpen} onClick={() => setDiscoverOpen((value) => !value)}><Sparkles size={16} aria-hidden="true" />{t(language, "habitsDiscover")}</button>
          {discoverOpen && <HabitLibrary language={language} habits={habits} onAddHabit={onAddHabit} />}
        </div>
      )}
    </main>
  );
}
