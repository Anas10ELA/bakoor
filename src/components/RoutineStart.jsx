import { Play } from "lucide-react";
import { t } from "@/lib/i18n";

// The button that offers the routine when one starts now or soon: «ابدأ
// روتين الصباح · 3 خطوات · 35 د».
export function routineTitle(language, offer) {
  return t(language, `routine_${offer?.station || "any"}`);
}

export function RoutineStartButton({ offer, language, onStart }) {
  if (!offer) return null;
  return (
    <button type="button" className="routine-start" onClick={() => onStart(offer)}>
      <span className="routine-start-icon" aria-hidden="true"><Play size={18} /></span>
      <span className="routine-start-copy">
        <strong>{t(language, "routineStart", { title: routineTitle(language, offer) })}</strong>
        <small>{t(language, "routineMeta", { count: offer.steps.length, minutes: offer.minutes })}</small>
      </span>
    </button>
  );
}
