import { useEffect, useState } from "react";
import { Check, Minus, Plus, RotateCcw, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { OFFSET_LIMIT, OFFSET_PRAYERS } from "@/lib/prayerRules";

// Competitive batch C1: «مواقيت مسجدك» — minutes to add to (or take from)
// each calculated adhan, so the day follows the person's own mosque. Saved
// once, on «تم».
export default function PrayerOffsetsSheet({ language, offsets, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({ ...offsets }));
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const step = (key, by) => setDraft((current) => ({ ...current, [key]: Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, (current[key] || 0) + by)) }));
  const label = (value) => (value > 0 ? `+${value}` : String(value));
  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="gap-sheet prayer-offsets-sheet" role="dialog" aria-modal="true" aria-labelledby="prayer-offsets-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <div>
            <h2 id="prayer-offsets-title">{t(language, "offsetsTitle")}</h2>
            <p>{t(language, "offsetsLead")}</p>
          </div>
          <button type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        <ul className="prayer-offsets">
          {OFFSET_PRAYERS.map((key) => (
            <li key={key}>
              <strong>{t(language, `prayer${key}`)}</strong>
              <div className="prayer-offset-stepper" role="group" aria-label={t(language, `prayer${key}`)}>
                <button type="button" onClick={() => step(key, -1)} disabled={draft[key] <= -OFFSET_LIMIT} aria-label={t(language, "offsetEarlier", { prayer: t(language, `prayer${key}`) })}><Minus size={18} aria-hidden="true" /></button>
                <output aria-live="polite"><bdi dir="ltr">{label(draft[key] || 0)}</bdi> {t(language, "offsetUnit")}</output>
                <button type="button" onClick={() => step(key, 1)} disabled={draft[key] >= OFFSET_LIMIT} aria-label={t(language, "offsetLater", { prayer: t(language, `prayer${key}`) })}><Plus size={18} aria-hidden="true" /></button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="text-button prayer-offsets-reset" onClick={() => setDraft(Object.fromEntries(OFFSET_PRAYERS.map((key) => [key, 0])))}><RotateCcw size={15} aria-hidden="true" />{t(language, "offsetsReset")}</button>
        <button type="button" className="planner-primary" onClick={() => { onSave(draft); onClose(); }}><Check size={18} aria-hidden="true" />{t(language, "noteDone")}</button>
      </section>
    </div>
  );
}
