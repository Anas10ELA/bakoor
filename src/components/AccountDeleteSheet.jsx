import { useEffect, useState } from "react";
import { Check, Download, Loader2, LogOut, Trash2, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { ACCOUNT_DELETE_SCREEN, noteErrorKey, notePayload } from "@/lib/feedbackNote";
import { deleteOrRequest, deletionErrorKey } from "@/lib/accountDeletion";

// «احذف حسابي» inside the app (Google Play asks for an in-app way). Behind
// «أفهم أن الحذف نهائي», «احذف حسابي الآن» runs the delete-account function
// (src/lib/accountDeletion.js): the account and all its data go at once,
// then this device is signed out. Until that function is deployed, the same
// button sends the old request through the Feedback table (screen
// "account-delete"), deleted by hand within 30 days.
export { ACCOUNT_DELETE_SCREEN };

export function deleteRequestRecord(language) {
  return notePayload({ message: t(language, "deleteRequestMessage"), category: "other", language, screen: ACCOUNT_DELETE_SCREEN }).record;
}

export default function AccountDeleteSheet({ language, onDelete, onSend, onExport, onSignOut, onDeleted, onClose }) {
  const [understood, setUnderstood] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null); // "deleted" | "requested"
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState("");
  // Once the account is gone there is nothing to go back to: closing leaves.
  const close = () => (sent === "deleted" ? onDeleted?.() : onClose());
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape" && !sending) close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const send = async () => {
    if (!understood || sending) return;
    setSending(true);
    setError("");
    try {
      setSent(await deleteOrRequest({ run: onDelete, request: () => onSend(deleteRequestRecord(language)) }));
    } catch (issue) {
      setError(t(language, issue?.code === "UNAVAILABLE" || !onDelete ? noteErrorKey(issue) : deletionErrorKey(issue)));
    } finally {
      setSending(false);
    }
  };

  const download = async () => {
    if (!onExport || exporting) return;
    setExporting(true);
    setExported("");
    try {
      const summary = await onExport();
      setExported(t(language, "exportDone", { count: summary?.count ?? 0 }));
    } catch (issue) {
      setExported(t(language, issue?.code === "OFFLINE" ? "exportOffline" : "exportFailed"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget && !sending) close(); }}>
      <section className="gap-sheet account-delete-sheet" role="dialog" aria-modal="true" aria-labelledby="account-delete-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <h2 id="account-delete-title">{t(language, sent === "deleted" ? "deleteDoneTitle" : sent ? "deleteSentTitle" : "deleteTitle")}</h2>
          <button type="button" className="planner-icon-button" onClick={close} disabled={sending} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        {sent === "deleted" ? (
          <>
            <p className="note-sheet-done account-delete-done" role="status"><Check size={20} aria-hidden="true" />{t(language, "deleteDoneBody")}</p>
            <button type="button" className="planner-primary" onClick={() => onDeleted?.()}>{t(language, "deleteDoneLeave")}</button>
          </>
        ) : sent ? (
          <>
            <p className="note-sheet-done" role="status"><Check size={20} aria-hidden="true" />{t(language, "deleteSentBody")}</p>
            {onSignOut && <button type="button" className="planner-primary" onClick={onSignOut}><LogOut size={18} aria-hidden="true" />{t(language, "deleteSignOut")}</button>}
            <button type="button" className="planner-secondary" onClick={onClose}>{t(language, "noteDone")}</button>
          </>
        ) : (
          <>
            <p className="note-sheet-lead">{t(language, "deleteBody")}</p>
            {onExport && (
              <div className="account-delete-export">
                <button type="button" className="planner-secondary" onClick={download} disabled={exporting}>
                  {exporting ? <Loader2 size={17} className="spin" aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}{t(language, "deleteExportFirst")}
                </button>
                {exported && <small role="status">{exported}</small>}
              </div>
            )}
            <label className="account-delete-confirm">
              <input type="checkbox" name="account-delete-understood" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} />
              <span>{t(language, "deleteUnderstood")}</span>
            </label>
            {error && <p className="gap-sheet-error" role="alert">{error}</p>}
            <button type="button" className="planner-primary account-delete-send" onClick={send} disabled={!understood || sending} aria-busy={sending}>
              {sending ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}{t(language, sending ? "deleteWorking" : "deleteSend")}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
