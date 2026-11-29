import { useEffect, useRef, useState } from "react";
import { Bug, Check, Lightbulb, Loader2, MessageSquareText, Send, UserPlus, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { NOTE_CATEGORIES, NOTE_MAX, cleanNote, noteErrorKey, notePayload } from "@/lib/feedbackNote";
import { formatErrors, readErrors } from "@/lib/errorLog";

const CATEGORY_ICONS = { bug: Bug, idea: Lightbulb, other: MessageSquareText };

// «أرسل ملاحظة»: a kind (problem, idea, other) and a few words, sent to the
// app's operator. A demo has no account to send from, so it invites the
// visitor to create one instead.
export default function FeedbackSheet({ language, isDemo = false, onSend, onCreateAccount, onClose }) {
  const [category, setCategory] = useState("bug");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  // AUDIT.md A-07: recent errors on this device, attached only if the person ticks the box.
  const [errors] = useState(() => { try { return readErrors(window.sessionStorage); } catch { return []; } });
  const [attach, setAttach] = useState(false);
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const length = Array.from(cleanNote(message)).length;

  const send = async (event) => {
    event.preventDefault();
    const { record, error: problem } = notePayload({ message, category, language, screen: "settings", attachment: attach ? formatErrors(errors) : "" });
    if (problem) { setError(t(language, problem)); input.current?.focus(); return; }
    setSending(true);
    setError("");
    try {
      await onSend(record);
      setSent(true);
    } catch (issue) {
      setError(t(language, noteErrorKey(issue)));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="gap-sheet note-sheet" role="dialog" aria-modal="true" aria-labelledby="note-sheet-title" onSubmit={send} noValidate>
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <h2 id="note-sheet-title">{t(language, isDemo ? "noteDemoTitle" : "noteSheetTitle")}</h2>
          <button type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>

        {isDemo ? (
          <>
            <p className="note-sheet-lead">{t(language, "noteDemoBody")}</p>
            {onCreateAccount && (
              <button type="button" className="planner-primary" onClick={onCreateAccount}><UserPlus size={18} aria-hidden="true" />{t(language, "noteCreateAccount")}</button>
            )}
          </>
        ) : sent ? (
          <>
            <p className="note-sheet-done" role="status"><Check size={20} aria-hidden="true" />{t(language, "noteSent")}</p>
            <button type="button" className="planner-primary" onClick={onClose}>{t(language, "noteDone")}</button>
          </>
        ) : (
          <>
            <fieldset className="note-kinds">
              <legend>{t(language, "noteKindLabel")}</legend>
              {NOTE_CATEGORIES.map((key) => {
                const Icon = CATEGORY_ICONS[key];
                return (
                  <button type="button" key={key} className={category === key ? "active" : ""} aria-pressed={category === key} onClick={() => setCategory(key)}>
                    <Icon size={18} aria-hidden="true" />{t(language, `noteKind_${key}`)}
                  </button>
                );
              })}
            </fieldset>
            <label className="gap-sheet-field">
              <span>{t(language, "noteMessageLabel")}</span>
              <textarea ref={input} name="feedback-message" rows={5} maxLength={NOTE_MAX} value={message} onChange={(event) => { setMessage(event.target.value); if (error) setError(""); }} placeholder={t(language, "noteMessagePlaceholder")} />
              <small className="note-count" dir="ltr" aria-live="off">{length}/{NOTE_MAX}</small>
            </label>
            {errors.length > 0 && (
              <div className="note-attach">
                <label className="note-attach-toggle">
                  <input type="checkbox" name="feedback-attach-errors" checked={attach} onChange={(event) => setAttach(event.target.checked)} />
                  <span>{t(language, "noteAttachErrors")} ({errors.length})</span>
                </label>
                {attach && <pre className="note-attach-preview" dir="ltr" aria-label={t(language, "noteAttachPreview")}>{formatErrors(errors)}</pre>}
              </div>
            )}
            <p className="note-sheet-privacy">{t(language, "notePrivacy")}</p>
            {error && <p className="gap-sheet-error" role="alert">{error}</p>}
            <button type="submit" className="planner-primary" disabled={sending}>
              {sending ? <Loader2 size={18} className="spin" /> : <Send size={18} className="note-send-icon" aria-hidden="true" />}{t(language, sending ? "noteSending" : "noteSend")}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
