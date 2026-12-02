import { useState } from "react";
import { ArrowDownToLine, Check, Loader2, X } from "lucide-react";
import { localizeTitle, t } from "@/lib/i18n";
import { carryCount } from "@/lib/demoCarry";

// Launch batch 1: once, after signing in, what the visitor built in the demo
// on this device — «انقلها إلى حسابي» or «لا، ابدأ من جديد».
export default function DemoCarrySheet({ language, offer, onCarry, onDecline }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const items = [...offer.habits, ...offer.tasks, ...offer.blocks].map(({ record }) => localizeTitle(record.title, language));
  const parts = [
    offer.habits.length && t(language, "demoCarryHabits", { count: offer.habits.length }),
    offer.tasks.length && t(language, "demoCarryTasks", { count: offer.tasks.length }),
    offer.blocks.length && t(language, "demoCarryBlocks", { count: offer.blocks.length }),
  ].filter(Boolean);

  const carry = async () => {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      await onCarry(offer);
      setDone(true);
    } catch (issue) {
      setError(t(language, issue?.code === "OFFLINE" || issue?.name === "OfflineError" ? "demoCarryOffline" : "demoCarryError"));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="gap-sheet-layer">
      <section className="gap-sheet demo-carry-sheet" role="dialog" aria-modal="true" aria-labelledby="demo-carry-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <div>
            <h2 id="demo-carry-title">{t(language, done ? "demoCarryDoneTitle" : "demoCarryTitle")}</h2>
            <p>{done ? t(language, "demoCarryDoneBody", { count: carryCount(offer) }) : t(language, "demoCarryLead", { what: parts.join(t(language, "listComma")) })}</p>
          </div>
          {done && <button type="button" className="planner-icon-button" onClick={onDecline} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>}
        </header>
        {!done && (
          <ul className="demo-carry-list">
            {items.slice(0, 6).map((title, index) => <li key={`${title}-${index}`}>{title}</li>)}
            {items.length > 6 && <li className="demo-carry-more">{t(language, "demoCarryMore", { count: items.length - 6 })}</li>}
          </ul>
        )}
        {error && <p className="gap-sheet-error" role="alert">{error}</p>}
        {done ? (
          <button type="button" className="planner-primary" onClick={onDecline}><Check size={18} aria-hidden="true" />{t(language, "noteDone")}</button>
        ) : (
          <div className="demo-carry-actions">
            <button type="button" className="planner-primary" onClick={carry} disabled={working} aria-busy={working}>
              {working ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <ArrowDownToLine size={18} aria-hidden="true" />}{t(language, working ? "demoCarryWorking" : error ? "demoCarryRetry" : "demoCarryAccept")}
            </button>
            <button type="button" className="planner-secondary" onClick={onDecline} disabled={working}>{t(language, "demoCarryDecline")}</button>
          </div>
        )}
      </section>
    </div>
  );
}
