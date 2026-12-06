import { useEffect, useState } from "react";
import { Check, Download, Loader2, LogOut, Trash2, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { ACCOUNT_DELETE_SCREEN, noteErrorKey, notePayload } from "@/lib/feedbackNote";

// Launch batch 1: «احذف حسابي» inside the app (Google Play asks for an in-app
// way to ask for deletion). It sends one request to the operator through the
// Feedback table (screen "account-delete"); the operator deletes the account
// and all its data within 30 days (AUDIT.md, the deletion steps). Nothing is
// deleted from here, so a mistaken tap loses nothing.
export { ACCOUNT_DELETE_SCREEN };

export function deleteRequestRecord(language) {
  return notePayload({ message: t(language, "deleteRequestMessage"), category: "other", language, screen: ACCOUNT_DELETE_SCREEN }).record;
}

export default function AccountDeleteSheet({ language, onSend, onExport, onSignOut, onClose }) {
  const [understood, setUnderstood] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState("");
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape" && !sending) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, sending]);

  const send = async () => {
    if (!understood || sending) return;
    setSending(true);
    setError("");
    try {
      await onSend(deleteRequestRecord(language));
      setSent(true);
    } catch (issue) {
      setError(t(language, noteErrorKey(issue)));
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
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget && !sending) onClose(); }}>
      <section className="gap-sheet account-delete-sheet" role="dialog" aria-modal="true" aria-labelledby="account-delete-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <h2 id="account-delete-title">{t(language, sent ? "deleteSentTitle" : "deleteTitle")}</h2>
          <button type="button" className="planner-icon-button" onClick={onClose} disabled={sending} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        {sent ? (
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
              {sending ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}{t(language, sending ? "noteSending" : "deleteSend")}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
