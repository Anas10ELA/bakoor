import { memo, useEffect, useRef, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { minutesToTime } from "@/lib/dayPath";
import { freeDurationText, gapDurations } from "@/lib/dayGaps";

// A small ring that fills as the day's blocks are done (Things 3's project
// ring). Decorative: the text beside it says the same in words.
function DayRing({ value }) {
  const circumference = 2 * Math.PI * 9;
  return (
    <svg className="capacity-ring" viewBox="0 0 22 22" aria-hidden="true">
      <circle className="ring-track" cx="11" cy="11" r="9" />
      <circle className="ring-fill" cx="11" cy="11" r="9" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - Math.min(100, Math.max(0, value)) / 100)} />
    </svg>
  );
}

// Top ribbon: how full the day is, between Fajr and the end of the day.
// On the live day it also carries the day's progress (the bar then fills
// with what is done) and its status, replacing three separate panels.
export const CapacityRibbon = memo(function CapacityRibbon({ capacity, language, progress = null, status = null, summary = "" }) {
  if (!capacity?.totalMinutes) return null;
  const { busyPercent, freePercent, gapMinutes } = capacity;
  const donePercent = progress?.total ? Math.round((progress.done / progress.total) * 100) : null;
  const filled = donePercent ?? busyPercent;
  return (
    <div className={`capacity-ribbon ${progress ? "has-progress" : ""}`}>
      {progress && (
        <div className="capacity-ribbon-head">
          <span className="capacity-progress">
            <DayRing value={donePercent ?? 0} />
            <strong>{t(language, "progressLabel", { done: progress.done, total: progress.total })}</strong>
          </span>
          {status && <span className={`capacity-status is-${status.tone}`}>{status.text}</span>}
        </div>
      )}
      {!progress && summary && <div className="capacity-ribbon-head is-summary"><strong>{summary}</strong></div>}
      <div className="capacity-ribbon-text" aria-label={t(language, "capacityAria", { busy: busyPercent, free: freePercent })}>
        <span><b>{t(language, "capacityBusy")}</b> {busyPercent}%</span>
        <span><b>{t(language, "capacityFree")}</b> {freePercent}%</span>
        {gapMinutes > 0 && <small>{t(language, "capacityUsable", { value: freeDurationText(gapMinutes, language) })}</small>}
      </div>
      <span className="capacity-ribbon-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={filled} aria-label={progress ? t(language, "dayProgress") : t(language, "capacityBusy")}><span style={{ transform: `scaleX(${filled / 100})` }} /></span>
    </div>
  );
});

// One free stretch on the timeline, drawn at its compressed height. A past
// stretch (or one too short to use any more) stays as a quiet marker.
export const GapPill = memo(function GapPill({ gap, usable, top, height, language, disabled, onOpen }) {
  // The slot already holds the 8px gutter: 4 above (in `top`) and 4 below.
  const style = { top: `${top}px`, height: `${Math.max(16, height - 8)}px` };
  const range = `${minutesToTime(gap.start)}–${minutesToTime(gap.end)}`;
  if (!usable) {
    return <div className="gap-pill is-past" style={style} aria-hidden="true"><span>{freeDurationText(gap.minutes, language)}</span></div>;
  }
  return (
    <button
      type="button"
      className="gap-pill"
      style={style}
      disabled={disabled}
      onClick={() => onOpen(usable)}
      aria-label={t(language, "gapPillAria", { value: freeDurationText(usable.minutes, language), range: `${minutesToTime(usable.start)}–${minutesToTime(usable.end)}` })}
    >
      <Plus size={15} aria-hidden="true" />
      <strong>{t(language, "gapFree", { value: freeDurationText(usable.minutes, language) })}</strong>
      {height >= 52 && <small dir="ltr">{range}</small>}
    </button>
  );
});

// Bottom sheet: name what goes in the gap; it is placed at the gap's start
// for the chosen length, never past the gap's end.
export function GapSheet({ gap, language, onClose, onSubmit }) {
  const durations = gapDurations(gap.minutes);
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(durations.includes(30) ? 30 : durations[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (event) => {
    event.preventDefault();
    if (!title.trim()) { setError(t(language, "gapTitleRequired")); input.current?.focus(); return; }
    setSaving(true);
    setError("");
    try {
      await onSubmit({ title: title.trim(), start: gap.start, end: gap.start + minutes });
    } catch (failure) {
      setError(failure?.message || t(language, "blockError"));
      setSaving(false);
    }
  };

  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="gap-sheet" role="dialog" aria-modal="true" aria-labelledby="gap-sheet-title" onSubmit={submit}>
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <div>
            <h2 id="gap-sheet-title">{t(language, "gapSheetTitle")}</h2>
            <p>{t(language, "gapSheetSubtitle", { value: freeDurationText(gap.minutes, language) })} <span dir="ltr">{minutesToTime(gap.start)}–{minutesToTime(gap.end)}</span></p>
          </div>
          <button type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        <label className="gap-sheet-field">
          <span>{t(language, "gapSheetWhat")}</span>
          <input ref={input} name="gap-title" autoComplete="off" enterKeyHint="done" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} placeholder={t(language, "gapSheetPlaceholder")} />
        </label>
        <fieldset className="gap-sheet-durations">
          <legend>{t(language, "gapSheetHowLong")}</legend>
          {durations.map((value) => (
            <button type="button" key={value} className={value === minutes ? "active" : ""} aria-pressed={value === minutes} onClick={() => setMinutes(value)}>
              {value === gap.minutes && durations.length > 1 ? t(language, "gapWhole") : freeDurationText(value, language)}
            </button>
          ))}
        </fieldset>
        <p className="gap-sheet-when"><span dir="ltr">{minutesToTime(gap.start)} – {minutesToTime(gap.start + minutes)}</span></p>
        {error && <p className="gap-sheet-error" role="alert">{error}</p>}
        <button type="submit" className="planner-primary" disabled={saving}>
          {saving ? <Loader2 size={17} className="spin" /> : <Plus size={17} />}{t(language, "gapSheetAdd")}
        </button>
      </form>
    </div>
  );
}
