import { useMemo, useState } from "react";
import { Copy, Loader2, Plus, Share2 } from "lucide-react";
import { localizeTitle, t } from "@/lib/i18n";
import { ALL_DAYS, ANCHOR_ORDER, WEEKDAY_NAMES, habitCount, itemDays, weekdayOf } from "@/lib/blueprint";

// «روتيني الأسبوعي»: the week day by day. Each day shows the habits that
// repeat on it, by prayer; a day can get its own habit, be copied to other
// days, or be shared — and so can the whole week. Habits stay the single
// source (their repeat_days), so the list, the day plan and this view agree.
export default function WeeklyRoutine({ language, habits, today, weekStartsOn = 6, onAddForDay, onCopyDay, onShare }) {
  const names = WEEKDAY_NAMES[language === "en" ? "en" : "ar"];
  const order = [...ALL_DAYS.slice(weekStartsOn), ...ALL_DAYS.slice(0, weekStartsOn)];
  const todayDay = weekdayOf(today);
  const [day, setDay] = useState(todayDay);
  const [copyOpen, setCopyOpen] = useState(false);
  const [targets, setTargets] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const active = useMemo(() => habits.filter((habit) => habit.active !== false), [habits]);
  const onDay = (value) => active.filter((habit) => {
    const days = Array.isArray(habit.repeat_days) && habit.repeat_days.length ? habit.repeat_days.map(Number) : ALL_DAYS;
    return days.includes(value);
  });
  const dayHabits = onDay(day);
  const minutes = dayHabits.reduce((sum, habit) => sum + (Number(habit.duration_minutes) || 0), 0);
  const groups = ANCHOR_ORDER.map((anchor) => ({ anchor, habits: dayHabits.filter((habit) => (habit.preferred_anchor || "flexible") === anchor) })).filter((group) => group.habits.length);
  const daysLine = (habit) => {
    const days = itemDays({ days: habit.repeat_days });
    return days ? order.filter((value) => days.includes(value)).map((value) => names[value]).join("، ") : t(language, "weekEveryDay");
  };

  const choose = (value) => { setDay(value); setCopyOpen(false); setTargets([]); setNotice(""); };
  const copy = async () => {
    if (!targets.length) return;
    setBusy(true);
    setNotice("");
    try {
      const changed = await onCopyDay(day, targets);
      const list = order.filter((value) => targets.includes(value)).map((value) => names[value]).join("، ");
      setNotice(changed ? t(language, "weekCopied", { day: names[day], targets: list }) : t(language, "weekCopyNothing"));
      setCopyOpen(false);
      setTargets([]);
    } catch {
      setNotice(t(language, "weekCopyError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="week-routine" aria-labelledby="week-routine-title">
      <div className="week-routine-days" role="tablist" aria-label={t(language, "habitsViewWeek")}>
        {order.map((value) => {
          const count = onDay(value).length;
          return (
            <button type="button" role="tab" key={value} aria-selected={day === value} aria-label={`${names[value]}، ${count ? habitCount(count, language) : t(language, "weekNoHabits")}`} className={`${day === value ? "active" : ""} ${value === todayDay ? "is-today" : ""} ${count ? "" : "is-empty"}`} onClick={() => choose(value)}>
              <span>{names[value]}</span>
            </button>
          );
        })}
      </div>

      <header className="week-routine-head">
        <div>
          <h2 id="week-routine-title">{t(language, "weekRoutineTitle", { day: names[day] })}</h2>
          <p>{dayHabits.length ? t(language, "weekRoutineCount", { items: habitCount(dayHabits.length, language), minutes }) : t(language, "weekRoutineEmpty", { day: names[day] })}</p>
        </div>
      </header>

      {groups.length > 0 && (
        <ol className="week-routine-groups">
          {groups.map((group) => (
            <li key={group.anchor}>
              <h3>{t(language, `habitAnchor_${group.anchor}`)}</h3>
              <ul>
                {group.habits.map((habit) => (
                  <li key={habit.id}>
                    <strong>{localizeTitle(habit.title, language)}</strong>
                    <small>{t(language, "zaidMinutes", { value: habit.duration_minutes || 0 })} · {daysLine(habit)}</small>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      <div className="week-routine-actions">
        <button type="button" className="planner-secondary week-add" onClick={() => onAddForDay(day)}><Plus size={17} aria-hidden="true" />{t(language, "weekAddForDay", { day: names[day] })}</button>
        <button type="button" className="planner-secondary week-copy-open" disabled={!dayHabits.length} aria-expanded={copyOpen} onClick={() => { setCopyOpen((open) => !open); setNotice(""); }}><Copy size={17} aria-hidden="true" />{t(language, "weekCopy")}</button>
      </div>
      {copyOpen && (
        <div className="week-copy">
          <p>{t(language, "weekCopyHint", { day: names[day] })}</p>
          <div className="blueprint-anchors blueprint-days" role="group" aria-label={t(language, "weekCopy")}>
            {order.filter((value) => value !== day).map((value) => (
              <button type="button" key={value} aria-pressed={targets.includes(value)} className={targets.includes(value) ? "active" : ""} onClick={() => setTargets((current) => (current.includes(value) ? current.filter((d) => d !== value) : [...current, value]))}>{names[value]}</button>
            ))}
          </div>
          <button type="button" className="planner-primary week-copy-go" disabled={!targets.length || busy} onClick={copy}>{busy ? <Loader2 className="spin" size={17} /> : <Copy size={17} aria-hidden="true" />}{t(language, "weekCopyAction", { count: targets.length })}</button>
        </div>
      )}
      {notice && <p className="share-notice" role="status">{notice}</p>}

      {active.length > 0 && (
        <div className="week-routine-share">
          <button type="button" className="text-button week-share-day" disabled={!dayHabits.length} onClick={() => onShare(day)}><Share2 size={16} aria-hidden="true" />{t(language, "weekShareDay", { day: names[day] })}</button>
          <button type="button" className="text-button week-share-week" onClick={() => onShare(null)}><Share2 size={16} aria-hidden="true" />{t(language, "weekShareWeek")}</button>
        </div>
      )}
    </section>
  );
}
