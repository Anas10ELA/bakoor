import { Check, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import { describeSaveError } from "@/lib/saveError";

export default function DayMemoryStatus({ memory, language, syncFailed, onSync }) {
  const { loading, saving, error, conflicts, saved, drafts, pendingEntries, durable, reload, retry, resolve } = memory;
  if (conflicts.length) return <section className="memory-conflict" role="alert">
    <header><TriangleAlert size={20} /><div><h2>{t(language, "memoryConflict")}</h2><p>{t(language, "memoryConflictBody")}</p></div></header>
    <div className="memory-versions">{[...conflicts, ...drafts].map((record, index) => <article key={record.operation_id}>
      <h3>{record.unsaved ? t(language, "memoryThisDevice") : t(language, "memoryVersion", { value: record.revision || index + 1 })}</h3>
      <p>{t(language, "memoryProgress", { done: record.snapshot.completed_ids.length, total: record.snapshot.schedule.length })}</p>
      <details><summary>{t(language, "memoryPreview")}</summary><ul>{record.snapshot.schedule.map((block) => <li key={block.id}><time dir="ltr">{String(Math.floor(block.start / 60)).padStart(2, "0")}:{String(block.start % 60).padStart(2, "0")}</time><span>{block.title}</span>{record.snapshot.completed_ids.includes(block.id) && <Check size={14} />}</li>)}</ul></details>
      <button type="button" className="planner-secondary" disabled={saving} onClick={() => resolve(record)}><Check size={16} />{t(language, "memoryUseVersion")}</button>
    </article>)}</div>
  </section>;
  if (loading || saving) return <div className="memory-status" role="status"><Loader2 size={16} className="spin" />{t(language, loading ? "memoryLoading" : "memorySaving")}</div>;
  if (error?.code === "OFFLINE_READ_ONLY") return <div className="memory-status memory-offline" role="status"><TriangleAlert size={18} /><span>{t(language, "memoryOffline")}</span><button type="button" onClick={reload}><RefreshCw size={15} />{t(language, "memoryRetry")}</button></div>;
  // The server's own reason (status and message), so a failure can be told
  // apart from a pending local copy; not shown for the "pending" marker itself.
  const detail = error && error.code !== "PENDING_PLAN" ? describeSaveError(error).detail : "";
  if (error) return <div className="memory-status memory-error" role="alert"><TriangleAlert size={18} /><span>{t(language, pendingEntries.length ? durable ? "memoryPendingLocal" : "memoryNotDurable" : error.code === "ACCOUNT_CHANGED" ? "memoryAccountChanged" : "memoryError")}{detail && <small dir="ltr" style={{ display: "block", opacity: 0.8, marginTop: 4, wordBreak: "break-word" }}>{detail}</small>}</span><button type="button" onClick={retry}><RefreshCw size={15} />{t(language, "memoryRetry")}</button><button type="button" onClick={reload}>{t(language, "memoryReload")}</button>
    {pendingEntries.length > 0 && <details className="memory-pending-preview"><summary>{t(language, "memoryPreview")}</summary>{pendingEntries.map((entry) => <ul key={entry.request.operation_id}>{entry.request.snapshot.schedule.map((block) => <li key={block.id}>{block.title}</li>)}</ul>)}</details>}
  </div>;
  if (syncFailed) return <div className="memory-status memory-error" role="alert"><TriangleAlert size={18} /><span>{t(language, "memorySyncError")}</span><button type="button" onClick={onSync}><RefreshCw size={15} />{t(language, "memoryRetry")}</button></div>;
  return saved ? <div className="memory-status" role="status"><Check size={16} />{t(language, "memorySaved")}</div> : null;
}
