import { CalendarDays } from "lucide-react";
import { t } from "@/lib/i18n";
import { PRAYER_KEYS, dayCell, monthTitle, weekDates, weekStartsOn } from "@/lib/weekStrip";

// The week at a glance (Bakoor's own take on a habit tracker's date strip):
// seven days, the chosen one in a gold capsule, today with a ring, and under
// each day five dots — its five prayers, gold when prayed. The title switches
// between the Gregorian and Hijri calendars. Only today and tomorrow can be
// opened (Bakoor plans those two); other days just show their dots.
export default function WeekStrip({ language, today, tomorrow, selected, calendar = "gregorian", prayersFor, onSelect, onCalendarChange }) {
  const week = weekDates(today, weekStartsOn(language));
  // On the week's last day, slide one day so tomorrow can still be opened.
  const dates = week.includes(tomorrow) ? week : [...week.slice(1), tomorrow];
  const isHijri = calendar === "hijri";
  return (
    <section className="week-strip" aria-label={t(language, "weekStripLabel")}>
      <header className="week-strip-head">
        <button
          type="button"
          className="week-strip-title"
          onClick={() => onCalendarChange(isHijri ? "gregorian" : "hijri")}
          aria-label={t(language, isHijri ? "weekStripToGregorian" : "weekStripToHijri")}
        >
          <CalendarDays size={20} aria-hidden="true" />
          <strong>{monthTitle(dates, language, calendar)}</strong>
          <small>{t(language, isHijri ? "calendarHijri" : "calendarGregorian")}</small>
        </button>
      </header>
      <ol className="week-strip-days">
        {dates.map((date) => {
          const { weekday, day } = dayCell(date, language, calendar);
          const done = prayersFor(date);
          const canOpen = date === today || date === tomorrow;
          const isSelected = date === selected;
          const label = [
            `${weekday} ${day}`,
            date === today ? t(language, "today") : date === tomorrow ? t(language, "tomorrow") : "",
            done ? t(language, "weekStripPrayers", { done: done.length }) : "",
          ].filter(Boolean).join("، ");
          return (
            <li key={date}>
              <button
                type="button"
                className={`week-day ${isSelected ? "is-selected" : ""} ${date === today ? "is-today" : ""} ${date < today ? "is-past" : ""}`}
                aria-pressed={canOpen ? isSelected : undefined}
                aria-current={date === today ? "date" : undefined}
                aria-label={label}
                aria-disabled={!canOpen || undefined}
                data-when={date === today ? "today" : date === tomorrow ? "tomorrow" : undefined}
                onClick={() => { if (canOpen && !isSelected) onSelect(date); }}
              >
                <span className="week-day-name">{weekday}</span>
                <span className="week-day-number">{day}</span>
                <span className="week-day-dots" aria-hidden="true">
                  {PRAYER_KEYS.map((key) => <i key={key} className={done?.includes(key) ? "is-done" : ""} />)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
