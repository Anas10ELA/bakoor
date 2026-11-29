import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Clock3, Keyboard, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { formatTime, from12, minuteOptions, pad, parseTime, to12 } from "@/lib/timeWheel";

// A time field that opens a wheel picker (in the spirit of modern alarm apps):
// hour and minute wheels that snap, a ص/م switch, one big «تم». The value in
// and out is "HH:MM" (24 h), exactly like <input type="time">, so callers
// only change `onChange={(value) => ...}`. «اكتب الوقت» falls back to the
// system field for anyone who prefers typing (and for screen readers).

const ITEM = 48;
function Wheel({ values, value, onChange, label, format = pad }) {
  const ref = useRef(null);
  const settle = useRef(null);
  const index = Math.max(0, values.indexOf(value));
  useLayoutEffect(() => {
    const node = ref.current;
    if (node && Math.round(node.scrollTop / ITEM) !== index) node.scrollTop = index * ITEM;
  }, [index]);
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const node = ref.current;
      if (!node) return;
      const next = Math.min(values.length - 1, Math.max(0, Math.round(node.scrollTop / ITEM)));
      if (values[next] !== value) onChange(values[next]);
    }, 90);
  };
  useEffect(() => () => clearTimeout(settle.current), []);
  const move = (delta) => {
    const next = Math.min(values.length - 1, Math.max(0, index + delta));
    ref.current?.scrollTo({ top: next * ITEM, behavior: "smooth" });
    onChange(values[next]);
  };
  return (
    <div
      ref={ref}
      className="time-wheel"
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuetext={format(value)}
      onScroll={onScroll}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
        if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
      }}
    >
      <div className="time-wheel-pad" aria-hidden="true" />
      {values.map((item, position) => (
        <button
          type="button"
          tabIndex={-1}
          key={item}
          className={`time-wheel-item ${position === index ? "is-selected" : ""} ${Math.abs(position - index) === 1 ? "is-near" : ""}`}
          onClick={() => move(position - index)}
          aria-hidden="true"
        >
          {format(item)}
        </button>
      ))}
      <div className="time-wheel-pad" aria-hidden="true" />
    </div>
  );
}

export function TimeWheelSheet({ value, title, language, step = 5, onDone, onClose }) {
  const start = parseTime(value);
  const [hours, setHours] = useState(start.hours);
  const [minutes, setMinutes] = useState(start.minutes);
  const [typing, setTyping] = useState(false);
  const first = useRef(null);
  const { hour12, pm } = to12(hours);
  useEffect(() => {
    first.current?.querySelector(".time-wheel")?.focus({ preventScroll: true });
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const setHour12 = (next) => setHours(from12(next, pm));
  const setPm = (next) => setHours(from12(hour12, next));
  const result = formatTime(hours, minutes);
  return (
    <div className="gap-sheet-layer time-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="gap-sheet time-sheet" role="dialog" aria-modal="true" aria-labelledby="time-sheet-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <h2 id="time-sheet-title">{title || t(language, "timePickerTitle")}</h2>
          <button type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        {typing ? (
          <label className="planner-field time-typing">
            <span>{t(language, "timePickerType")}</span>
            <input type="time" value={result} onChange={(event) => { const next = parseTime(event.target.value); setHours(next.hours); setMinutes(next.minutes); }} autoFocus />
          </label>
        ) : (
          <div className="time-wheels" dir="ltr" ref={first}>
            <span className="time-wheel-band" aria-hidden="true" />
            <Wheel values={[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]} value={hour12} onChange={setHour12} label={t(language, "timePickerHours")} format={(item) => String(item)} />
            <span className="time-wheel-colon" aria-hidden="true">:</span>
            <Wheel values={minuteOptions(step, minutes)} value={minutes} onChange={setMinutes} label={t(language, "timePickerMinutes")} />
          </div>
        )}
        <div className="time-meridiem" role="group" aria-label={t(language, "timePickerPeriod")}>
          {[false, true].map((value) => (
            <button key={String(value)} type="button" className={pm === value ? "active" : ""} aria-pressed={pm === value} onClick={() => setPm(value)}>
              {t(language, value ? "timePickerPm" : "timePickerAm")}
            </button>
          ))}
        </div>
        <button type="button" className="planner-primary time-done" onClick={() => onDone(result)}>
          <Check size={20} aria-hidden="true" />{t(language, "timePickerDone")} <span dir="ltr">{`${hour12}:${pad(minutes)}`}</span> {t(language, pm ? "timePickerPm" : "timePickerAm")}
        </button>
        <button type="button" className="time-type-toggle" onClick={() => setTyping((v) => !v)}>
          {typing ? <Clock3 size={16} aria-hidden="true" /> : <Keyboard size={16} aria-hidden="true" />}{t(language, typing ? "timePickerWheels" : "timePickerType")}
        </button>
      </section>
    </div>
  );
}

// The field itself: looks like an input, shows the time with ص/م.
export default function TimeField({ value, onChange, language = "ar", title = "", disabled = false, step = 5, className = "", id }) {
  const [open, setOpen] = useState(false);
  const { hours, minutes } = parseTime(value);
  const { hour12, pm } = to12(hours);
  const hasValue = /^\d{1,2}:\d{2}/.test(String(value || ""));
  return (
    <>
      <button
        type="button"
        id={id}
        className={`time-field ${className}`}
        disabled={disabled}
        data-value={hasValue ? formatTime(hours, minutes) : ""}
        onClick={() => setOpen(true)}
      >
        <Clock3 size={17} aria-hidden="true" />
        <span dir="ltr">{hasValue ? `${hour12}:${pad(minutes)}` : "--:--"}</span>
        {hasValue && <small>{t(language, pm ? "timePickerPm" : "timePickerAm")}</small>}
      </button>
      {open && <TimeWheelSheet value={value} title={title} language={language} step={step} onClose={() => setOpen(false)} onDone={(next) => { setOpen(false); onChange(next); }} />}
    </>
  );
}
