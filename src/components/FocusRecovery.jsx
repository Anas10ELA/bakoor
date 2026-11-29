import { Play, Square, Timer, TriangleAlert } from "lucide-react";
import { recoveredTimer } from "@/lib/focusMemory";
import { formatCountdown } from "@/lib/countdown";
import { t } from "@/lib/i18n";

export default function FocusRecovery({ focus, language, canResume, disabled }) {
  if (!focus.recovery && !focus.error) return null;
  const record = focus.recovery;
  return <section className="focus-recovery" aria-label={t(language, "savedFocusTitle")}>
    {focus.error && <p className="focus-storage-error" role="alert"><TriangleAlert size={18} />{t(language, focus.error.code === "FOCUS_CHANGED" ? "focusChanged" : "focusStorageError")}</p>}
    {record && <>
      <div className="focus-recovery-copy"><Timer size={20} /><div><span>{t(language, "savedFocusTitle")}</span><strong>{record.block.title}</strong><small>{record.plan_date} · <time dir="ltr">{formatCountdown(recoveredTimer(record).elapsedMs / 1000)}</time> · {t(language, "savedFocusTime")}</small></div></div>
      {!canResume && !disabled && <p>{t(language, "focusPlanChanged")}</p>}
      <div className="focus-recovery-actions">
        <button type="button" className="planner-primary" disabled={disabled || !canResume} onClick={focus.resume}><Play size={17} />{t(language, "resumeSavedFocus")}</button>
        <button type="button" className="planner-secondary" onClick={() => focus.discard()} title={t(language, "endSavedFocusHint")}><Square size={16} />{t(language, "endSavedFocus")}</button>
      </div>
    </>}
  </section>;
}
