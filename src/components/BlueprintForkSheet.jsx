import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, Check, ChevronDown, CornerDownLeft, Loader2, Minus, Pencil, Plus, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { ALL_DAYS, ANCHOR_ORDER, BLUEPRINT_TITLE_MAX, WEEKDAY_NAMES, addDays, blueprintSummary, habitCount, isWeekBlueprint, itemDays, itemsOnDay, nextDateOn, weekdayOf } from "@/lib/blueprint";

const pad = (n) => String(n).padStart(2, "0");
const clock = (minute) => `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;
const STEP = 5;
const namesFor = (language) => WEEKDAY_NAMES[language === "en" ? "en" : "ar"];
const orderFrom = (weekStartsOn) => [...ALL_DAYS.slice(weekStartsOn), ...ALL_DAYS.slice(0, weekStartsOn)];

// One item of the template: what it is, where it lands in this person's day,
// and — opened with «عدّل» — its name, its prayer and its minutes (and, in a
// week template, its days), so the friend makes it fit before adding it.
function ForkItem({ language, item, on, open, busy, week, weekStartsOn, onToggle, onOpen, onChange }) {
  const editorId = `fork-edit-${item.id}`;
  const names = namesFor(language);
  const days = itemDays(item);
  return (
    <li className={`blueprint-item is-${item.status} ${on ? "is-on" : ""} ${open ? "is-open" : ""}`}>
      <div className="blueprint-item-row">
        <button type="button" className="blueprint-check" role="checkbox" aria-checked={on} aria-label={t(language, "blueprintInclude", { title: item.title })} disabled={busy} onClick={onToggle}>
          {on ? <Check size={16} aria-hidden="true" /> : null}
        </button>
        <span className="blueprint-item-copy">
          <strong>{item.title}</strong>
          <small>
            {t(language, `habitAnchor_${item.anchor}`)}
            {item.start !== null ? <> · <bdi dir="ltr">{clock(item.start)}</bdi></> : null}
            {" · "}{t(language, "zaidMinutes", { value: item.minutes })}
            {week ? ` · ${days ? orderFrom(weekStartsOn).filter((d) => days.includes(d)).map((d) => names[d]).join("، ") : t(language, "weekEveryDay")}` : ""}
          </small>
          {item.status !== "fits" && (
            <em className="blueprint-status">
              {item.status === "moved" && <CornerDownLeft size={14} aria-hidden="true" />}
              {t(language, `blueprintStatus_${item.status}`, { title: item.duplicateOf || "" })}
            </em>
          )}
        </span>
        <button type="button" className="blueprint-edit-toggle" aria-expanded={open} aria-controls={editorId} disabled={busy} onClick={onOpen}>
          {open ? <ChevronDown size={18} aria-hidden="true" /> : <Pencil size={16} aria-hidden="true" />}
          <span>{t(language, open ? "blueprintEditDone" : "blueprintEdit")}</span>
        </button>
      </div>
      {open && (
        <div className="blueprint-editor" id={editorId}>
          <label className="gap-sheet-field">
            <span>{t(language, "blueprintEditTitle")}</span>
            <input name={`fork-title-${item.id}`} maxLength={BLUEPRINT_TITLE_MAX} value={item.title} onChange={(event) => onChange({ title: event.target.value })} onBlur={(event) => { if (!event.target.value.trim()) onChange({ title: item.original }); }} />
          </label>
          <div className="blueprint-editor-group" role="radiogroup" aria-label={t(language, "blueprintEditPrayer")}>
            <span>{t(language, "blueprintEditPrayer")}</span>
            <div className="blueprint-anchors">
              {ANCHOR_ORDER.map((anchor) => (
                <button type="button" key={anchor} role="radio" aria-checked={item.anchor === anchor} className={item.anchor === anchor ? "active" : ""} onClick={() => onChange({ anchor })}>
                  {t(language, `blueprintAnchorShort_${anchor}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="blueprint-editor-group">
            <span id={`${editorId}-minutes`}>{t(language, "blueprintEditMinutes")}</span>
            <div className="blueprint-stepper" role="group" aria-labelledby={`${editorId}-minutes`}>
              <button type="button" aria-label={t(language, "blueprintLess")} disabled={item.minutes <= 5} onClick={() => onChange({ minutes: Math.max(5, item.minutes - STEP) })}><Minus size={18} aria-hidden="true" /></button>
              <output aria-live="polite">{t(language, "zaidMinutes", { value: item.minutes })}</output>
              <button type="button" aria-label={t(language, "blueprintMore")} disabled={item.minutes >= 240} onClick={() => onChange({ minutes: Math.min(240, item.minutes + STEP) })}><Plus size={18} aria-hidden="true" /></button>
            </div>
          </div>
          {week && (
            <div className="blueprint-editor-group">
              <span>{t(language, "blueprintEditDays")}</span>
              <div className="blueprint-anchors blueprint-days" role="group" aria-label={t(language, "blueprintEditDays")}>
                {orderFrom(weekStartsOn).map((value) => {
                  const current = days || ALL_DAYS;
                  const pressed = current.includes(value);
                  return (
                    <button type="button" key={value} aria-pressed={pressed} className={pressed ? "active" : ""} onClick={() => {
                      const next = pressed ? current.filter((d) => d !== value) : [...current, value];
                      if (next.length) onChange({ days: next.length === 7 ? undefined : next });
                    }}>{names[value]}</button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

// When to apply it. A one-day template: today, tomorrow, another day, or
// every week on chosen weekdays. A week template: the week as it is (each item
// on its days), or one of its days for today, tomorrow or another day.
function WhenPicker({ language, today, week, mode, date, days, weekStartsOn, onMode, onDate, onDays }) {
  const names = namesFor(language);
  const others = Array.from({ length: 7 }, (_, index) => addDays(today, index + 2));
  const modes = week ? ["week", "today", "tomorrow", "date"] : ["today", "tomorrow", "date", "weekly"];
  return (
    <div className="blueprint-when">
      <div className="blueprint-editor-group" role="radiogroup" aria-label={t(language, "blueprintWhen")}>
        <span>{t(language, "blueprintWhen")}</span>
        <div className="gap-sheet-durations blueprint-when-modes">
          {modes.map((value) => (
            <button type="button" key={value} role="radio" aria-checked={mode === value} className={mode === value ? "active" : ""} onClick={() => onMode(value)}>{t(language, `blueprintWhen_${value}`)}</button>
          ))}
        </div>
      </div>
      {mode === "date" && (
        <div className="blueprint-anchors blueprint-days" role="radiogroup" aria-label={t(language, "blueprintWhen_date")}>
          {others.map((value) => (
            <button type="button" key={value} role="radio" aria-checked={date === value} className={date === value ? "active" : ""} onClick={() => onDate(value)}>
              {names[weekdayOf(value)]} <bdi dir="ltr">{Number(value.slice(8))}</bdi>
            </button>
          ))}
        </div>
      )}
      {mode === "weekly" && (
        <div className="blueprint-anchors blueprint-days" role="group" aria-label={t(language, "blueprintWhen_weekly")}>
          {orderFrom(weekStartsOn).map((value) => (
            <button type="button" key={value} aria-pressed={days.includes(value)} className={days.includes(value) ? "active" : ""} onClick={() => onDays(days.includes(value) ? days.filter((d) => d !== value) : [...days, value])}>{names[value]}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// A routine someone shared (#bp= link). The friend sees each item where it
// would land in their own day, edits any of them (the preview follows at
// once), unticks what they don't want, and adds the rest with one gold
// button. A week template is read day by day. Nothing already there changes.
export default function BlueprintForkSheet({ language, blueprint, previewFor, today, tomorrow, weekStartsOn = 6, busy = false, error = "", onAdd, onClose }) {
  const names = namesFor(language);
  const order = orderFrom(weekStartsOn);
  const week = useMemo(() => isWeekBlueprint(blueprint.items), [blueprint]);
  const [draft, setDraft] = useState(() => blueprint.items.map((item) => ({ ...item, original: item.title })));
  const [mode, setMode] = useState(week ? "week" : "today");
  const [otherDate, setOtherDate] = useState(() => addDays(today, 2));
  const [days, setDays] = useState(() => (Number.isInteger(blueprint.day) ? [blueprint.day] : [...ALL_DAYS]));
  // In a week template: which of its days is shown (and applied, for one day).
  const [stripDay, setStripDay] = useState(() => {
    const todayDay = weekdayOf(today);
    return itemsOnDay(blueprint.items, todayDay).length ? todayDay : order.find((day) => itemsOnDay(blueprint.items, day).length) ?? todayDay;
  });
  const visible = useMemo(() => draft.map((item, index) => ({ item, index })).filter(({ item }) => !week || itemsOnDay([item], stripDay).length), [draft, week, stripDay]);
  // The day the preview shows: the chosen date, or the next date of the
  // shown/weekly day.
  const targetDate = mode === "today" ? today
    : mode === "tomorrow" ? tomorrow
      : mode === "date" ? otherDate
        : mode === "week" ? nextDateOn(today, [stripDay])
          : nextDateOn(today, days.length ? days : ALL_DAYS);
  const preview = useMemo(() => {
    const result = previewFor(visible.map(({ item }) => item), targetDate);
    // Ids follow the item's place in the whole template, not in this day.
    return result.map((entry, k) => ({ ...entry, id: `bp-${visible[k].index}` }));
  }, [visible, previewFor, targetDate]);
  // Everything is chosen at first, except duplicates and «no room» the first
  // time they are seen; after that the person decides.
  const [chosen, setChosen] = useState(() => new Set(blueprint.items.map((_, index) => `bp-${index}`)));
  const seen = useRef(new Set());
  useEffect(() => {
    const fresh = preview.filter((item) => !seen.current.has(item.id));
    if (!fresh.length) return;
    fresh.forEach((item) => seen.current.add(item.id));
    const off = fresh.filter((item) => !item.on).map((item) => item.id);
    if (off.length) setChosen((current) => { const next = new Set(current); off.forEach((id) => next.delete(id)); return next; });
  }, [preview]);
  const [open, setOpen] = useState(null);
  const closeButton = useRef(null);
  useEffect(() => {
    closeButton.current?.focus({ preventScroll: true });
    const onKey = (event) => { if (event.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);
  const summary = useMemo(() => blueprintSummary(draft), [draft]);
  const tidy = (item) => ({ ...item, title: String(item.title).trim() || item.original });
  // The whole week adds every chosen item (each on its days); one day adds
  // the chosen items of the shown day.
  const selected = mode === "week"
    ? draft.map((item, index) => ({ ...item, id: `bp-${index}` })).filter((item) => chosen.has(item.id)).map(tidy)
    : preview.filter((item) => chosen.has(item.id)).map(tidy);
  const edited = draft.some((item, index) => item.title !== blueprint.items[index].title || item.anchor !== blueprint.items[index].anchor || item.minutes !== blueprint.items[index].minutes || String(itemDays(item)) !== String(itemDays(blueprint.items[index])));
  const toggle = (id) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const change = (index, changes) => {
    setDraft((current) => current.map((item, i) => {
      if (i !== index) return item;
      const next = { ...item, ...changes };
      if ("days" in changes && !changes.days) delete next.days;
      return next;
    }));
    // Editing an item means wanting it.
    setChosen((current) => new Set(current).add(`bp-${index}`));
  };
  const reset = () => { setDraft(blueprint.items.map((item) => ({ ...item, original: item.title }))); setOpen(null); };
  const addLabel = mode === "week" ? "blueprintAddWeek" : mode === "weekly" ? "blueprintAddWeekly" : mode === "today" ? "blueprintAdd" : "blueprintAddOn";

  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="gap-sheet blueprint-sheet blueprint-fork" role="dialog" aria-modal="true" aria-labelledby="blueprint-fork-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <div>
            <small className="blueprint-eyebrow">{blueprint.author ? t(language, "blueprintMadeBy", { author: blueprint.author }) : t(language, "blueprintForkEyebrow")}</small>
            <h2 id="blueprint-fork-title">{blueprint.name || t(language, "blueprintUntitled")}</h2>
            <p>{week ? t(language, "blueprintWeekLine", { items: habitCount(summary.count, language) }) : t(language, "blueprintForkLine", { items: habitCount(summary.count, language), minutes: summary.minutes })}</p>
          </div>
          <button ref={closeButton} type="button" className="planner-icon-button" onClick={onClose} disabled={busy} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        <WhenPicker language={language} today={today} week={week} mode={mode} date={otherDate} days={days} weekStartsOn={weekStartsOn} onMode={setMode} onDate={setOtherDate} onDays={setDays} />
        {week && (
          <div className="blueprint-editor-group">
            <span>{t(language, mode === "week" ? "blueprintWeekShow" : "blueprintWeekPick")}</span>
            <div className="week-routine-days blueprint-week-days" role="tablist" aria-label={t(language, "blueprintWeekPick")}>
              {order.map((value) => {
                const count = itemsOnDay(draft, value).length;
                return (
                  <button type="button" role="tab" key={value} aria-selected={stripDay === value} aria-label={`${names[value]}، ${count ? habitCount(count, language) : t(language, "weekNoHabits")}`} className={`${stripDay === value ? "active" : ""} ${count ? "" : "is-empty"}`} disabled={!count} onClick={() => { setStripDay(value); setOpen(null); }}>
                    <span>{names[value]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <p className="blueprint-hint">{t(language, week ? (mode === "week" ? "blueprintForkHintWeek" : "blueprintForkHintWeekDay") : mode === "weekly" ? "blueprintForkHintWeekly" : "blueprintForkHint", { day: names[stripDay] })}</p>
        <ul className="blueprint-items" aria-label={t(language, "blueprintItemsLabel")}>
          {preview.map((item) => {
            const index = Number(item.id.slice(3));
            return (
              <ForkItem
                key={item.id}
                language={language}
                item={item}
                on={chosen.has(item.id)}
                open={open === item.id}
                busy={busy}
                week={week}
                weekStartsOn={weekStartsOn}
                onToggle={() => toggle(item.id)}
                onOpen={() => setOpen((current) => (current === item.id ? null : item.id))}
                onChange={(changes) => change(index, changes)}
              />
            );
          })}
        </ul>
        {edited && <button type="button" className="text-button blueprint-reset" onClick={reset} disabled={busy}>{t(language, "blueprintResetEdits")}</button>}
        {error && <p className="gap-sheet-error" role="alert">{error}</p>}
        <div className="share-actions">
          <button type="button" className="planner-primary blueprint-add" disabled={!selected.length || busy || (mode === "weekly" && !days.length)} onClick={() => onAdd(selected, mode === "week" ? { mode: "week" } : mode === "weekly" ? { mode, days } : { mode: "date", date: targetDate })}>
            {busy ? <Loader2 className="spin" size={17} /> : <ArrowDownToLine size={17} aria-hidden="true" />}{t(language, addLabel, { count: selected.length, day: names[weekdayOf(targetDate)] })}
          </button>
        </div>
        <p className="blueprint-note">{t(language, mode === "week" || mode === "weekly" ? "blueprintForkNote" : "blueprintForkNoteDay")}</p>
      </section>
    </div>
  );
}
