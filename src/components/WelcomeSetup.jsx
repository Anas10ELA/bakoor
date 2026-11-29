import { useState } from "react";
import { ArrowLeft, ArrowRight, BedDouble, Check, Loader2, MoonStar, Sparkles } from "lucide-react";
import { HABIT_LIBRARY, SLEEP_GOALS, WELCOME_DEFAULTS, habitFromLibrary, libraryItemAdded } from "@/lib/habitLibrary";
import { localizeTitle, t } from "@/lib/i18n";

// Shown once, right after the first profile is saved: a sleep goal and the
// awrad/habits to start with, all by tapping. "Start my day" saves them and
// opens today's proposed path (prayers, adhkar, the chosen habits, sleep).
export default function WelcomeSetup({ language, preference, habits = [], fajr = "", onFinish, onSkip }) {
  const isArabic = language === "ar";
  const [sleepMinutes, setSleepMinutes] = useState(() => {
    const saved = Number(preference?.sleep_duration_minutes);
    return SLEEP_GOALS.includes(saved) ? saved : 480;
  });
  const [chosen, setChosen] = useState(() => WELCOME_DEFAULTS.filter((key) => !libraryItemAdded(HABIT_LIBRARY.find((item) => item.key === key), habits)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const StartIcon = isArabic ? ArrowLeft : ArrowRight;
  const toggle = (key) => setChosen((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]);

  const finish = async () => {
    setSaving(true);
    setError("");
    try {
      const newHabits = HABIT_LIBRARY.filter((item) => chosen.includes(item.key) && !libraryItemAdded(item, habits)).map(habitFromLibrary);
      await onFinish({ sleepMinutes, habits: newHabits });
    } catch {
      setError(t(language, "welcomeSaveError"));
      setSaving(false);
    }
  };

  return (
    <main className="planner-main welcome-main">
      <section className="welcome-card" aria-labelledby="welcome-title">
        <header>
          <span className="welcome-mark"><Sparkles size={22} /></span>
          <div>
            <span className="section-kicker">{t(language, "welcomeKicker")}</span>
            <h1 id="welcome-title">{t(language, "welcomeTitle")}</h1>
            <p>{t(language, "welcomeDescription")}</p>
          </div>
        </header>

        <fieldset className="welcome-step">
          <legend><BedDouble size={18} />{t(language, "welcomeSleepTitle")}</legend>
          <p>{fajr ? t(language, "welcomeSleepHintFajr", { time: fajr }) : t(language, "welcomeSleepHint")}</p>
          <div className="welcome-options">
            {SLEEP_GOALS.map((minutes) => (
              <button type="button" key={minutes} className={sleepMinutes === minutes ? "active" : ""} aria-pressed={sleepMinutes === minutes} onClick={() => setSleepMinutes(minutes)}>
                <strong>{t(language, "welcomeSleepHours", { value: minutes / 60 })}</strong>
                {sleepMinutes === minutes && <Check size={15} />}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="welcome-step">
          <legend><MoonStar size={18} />{t(language, "welcomeHabitsTitle")}</legend>
          <p>{t(language, "welcomeHabitsHint")}</p>
          <div className="welcome-options welcome-habits">
            {HABIT_LIBRARY.map((item) => {
              const added = libraryItemAdded(item, habits);
              const active = added || chosen.includes(item.key);
              return (
                <button type="button" key={item.key} data-key={item.key} className={active ? "active" : ""} aria-pressed={active} disabled={added} onClick={() => toggle(item.key)}>
                  <span><strong>{localizeTitle(item.title, language)}</strong><small>{t(language, `habitAnchor_${item.preferred_anchor}`)}</small></span>
                  {active && <Check size={15} />}
                </button>
              );
            })}
          </div>
        </fieldset>

        {error && <p className="habit-form-error" role="alert">{error}</p>}
        <footer className="welcome-actions">
          <button type="button" className="planner-secondary" onClick={onSkip} disabled={saving}>{t(language, "welcomeSkip")}</button>
          <button type="button" className="planner-primary welcome-start" onClick={finish} disabled={saving}>
            {saving ? <Loader2 className="spin" size={18} /> : <StartIcon size={18} />}{t(language, "welcomeStart")}
          </button>
        </footer>
      </section>
    </main>
  );
}
