import { useEffect, useRef, useState } from "react";
import { CalendarCheck2, Check, Gift, Loader2, Moon, Pencil, RotateCcw, Send, Sparkles, Wrench, X } from "lucide-react";
import { t } from "@/lib/i18n";
import {
  ZAID_DAILY_LIMIT, countZaidTurn, draftReady, habitFromDraft, isBookingYes, readZaidTurn,
  scriptedTurn, zaidOpening, zaidPrompt, zaidUsage,
} from "@/lib/zaid";

const CHAT_KEY = "bakoor-zaid-chat-v1";
const session = () => { try { return window.sessionStorage; } catch { return null; } };
const device = () => { try { return window.localStorage; } catch { return null; } };

function readChat(scope) {
  try {
    const saved = JSON.parse(session()?.getItem(CHAT_KEY) || "null");
    return saved?.scope === scope ? saved : null;
  } catch { return null; }
}

// Zaid's face: Bakoor's crescent on dawn indigo (no robot).
export function ZaidMark({ size = 40 }) {
  return (
    <span className="zaid-mark" aria-hidden="true" style={{ width: size, height: size }}>
      <Moon size={Math.round(size * 0.5)} strokeWidth={2.2} />
    </span>
  );
}

// The habit as agreed so far; once booked it says where it is.
function HabitCard({ language, draft, booked, busy, onBook, onOpenDay, onUndo }) {
  return (
    <section className={`zaid-habit ${booked ? "is-booked" : ""}`} aria-label={t(language, "zaidCardLabel")}>
      <header>
        <strong>{draft.title}</strong>
        {draft.duration_minutes ? <small dir="auto">{t(language, "zaidMinutes", { value: draft.duration_minutes })}</small> : null}
      </header>
      {draft.preferred_anchor && <span className="zaid-anchor">{t(language, `habitAnchor_${draft.preferred_anchor}`)}</span>}
      <ul>
        {draft.minimum_duration_minutes || draft.minimum_amount ? <li><Sparkles size={16} aria-hidden="true" />{t(language, "zaidCardMinimum", { value: draft.minimum_amount && draft.minimum_unit && !/دقيق|minute/i.test(draft.minimum_unit) ? `${draft.minimum_amount} ${draft.minimum_unit}` : t(language, "zaidMinutes", { value: draft.minimum_amount || draft.minimum_duration_minutes || 5 }) })}</li> : null}
        {draft.prep_step && <li><Wrench size={16} aria-hidden="true" />{draft.prep_step}</li>}
        {draft.reward_note && <li><Gift size={16} aria-hidden="true" />{draft.reward_note}</li>}
      </ul>
      {draft.identity && <p className="zaid-identity">{draft.identity}</p>}
      {booked ? (
        <div className="zaid-booked">
          <span role="status"><Check size={18} aria-hidden="true" />{t(language, "zaidBooked")}</span>
          {onOpenDay && <button type="button" className="planner-secondary" onClick={onOpenDay}><CalendarCheck2 size={16} aria-hidden="true" />{t(language, "zaidOpenDay")}</button>}
          {onUndo && <button type="button" className="text-button zaid-undo" onClick={onUndo}><RotateCcw size={15} aria-hidden="true" />{t(language, "undo")}</button>}
        </div>
      ) : (
        <button type="button" className="planner-primary zaid-book" disabled={busy || !draftReady(draft)} onClick={onBook}>
          {busy ? <Loader2 size={18} className="spin" /> : <CalendarCheck2 size={18} aria-hidden="true" />}{t(language, "zaidBook")}
        </button>
      )}
    </section>
  );
}

// «زيد»: a short coaching conversation that ends with one habit booked.
// Signed in, each answer comes from the AI (`onAsk`); in the demo a fixed
// script plays the same steps. The app books the habit only after a yes.
export default function ZaidSheet({ language, isDemo = false, scope = "account", today, context, onAsk, onBook, onUndoBook = null, onOpenDay = null, onManual = null, onCreateAccount = null, onClose }) {
  const [chat, setChat] = useState(() => readChat(scope) || (() => {
    const open = zaidOpening(language);
    return { scope, messages: [{ from: "zaid", text: open.reply }], chips: open.chips, stage: open.stage, draft: {}, booked: null };
  })());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [input, setInput] = useState("");
  const list = useRef(null);
  const field = useRef(null);

  useEffect(() => { try { session()?.setItem(CHAT_KEY, JSON.stringify(chat)); } catch { /* kept while open */ } }, [chat]);
  useEffect(() => { list.current?.scrollTo?.({ top: list.current.scrollHeight, behavior: "smooth" }); }, [chat.messages.length, busy, chat.booked]);
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const book = async (current = chat) => {
    if (!draftReady(current.draft) || busy) return;
    setBusy(true);
    setError("");
    try {
      const record = habitFromDraft(current.draft, language);
      const saved = await onBook(record);
      const anchor = t(language, `habitAnchor_${record.preferred_anchor}`);
      setChat({
        ...current,
        stage: "done",
        booked: { id: saved?.id || null, title: record.title },
        chips: [],
        messages: [...current.messages, { from: "zaid", text: t(language, "zaidBookedReply", { identity: record.identity ? `${record.identity}. ` : "", anchor }) }],
      });
    } catch (issue) {
      setError(t(language, issue?.code === "OFFLINE" ? "zaidOffline" : "zaidBookError"));
    } finally {
      setBusy(false);
    }
  };

  const send = async (raw) => {
    const message = String(raw || "").trim();
    if (!message || busy || chat.stage === "done") return;
    setInput("");
    setError("");
    const asked = { ...chat, messages: [...chat.messages, { from: "me", text: message }], chips: [] };
    setChat(asked);
    if (chat.stage === "confirm" && draftReady(chat.draft) && isBookingYes(message)) { await book(asked); return; }

    await respond(asked, message, chat.chips);
  };

  // Zaid's answer to the conversation `asked` (which ends with `message`).
  const respond = async (asked, message, chipsBefore) => {
    if (isDemo) {
      setBusy(true);
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      const turn = scriptedTurn({ stage: asked.stage, draft: asked.draft, message, language });
      setChat({ ...asked, messages: [...asked.messages, { from: "zaid", text: turn.reply }], chips: turn.chips, stage: turn.stage, draft: turn.draft, retry: null });
      setBusy(false);
      return;
    }
    if (zaidUsage(device(), today) >= ZAID_DAILY_LIMIT) { setError(t(language, "zaidLimit")); setChat({ ...asked, chips: chipsBefore }); return; }
    setBusy(true);
    try {
      countZaidTurn(device(), today);
      const answer = await onAsk(zaidPrompt({ history: asked.messages, context }));
      const turn = readZaidTurn(answer, asked.draft);
      if (!turn) throw new Error("ZAID_UNREADABLE");
      setChat({ ...asked, messages: [...asked.messages, { from: "zaid", text: turn.reply }], chips: turn.chips, stage: turn.stage, draft: turn.draft, retry: null });
    } catch (issue) {
      setError(t(language, issue?.code === "OFFLINE" ? "zaidOffline" : "zaidAskError"));
      setChat({ ...asked, chips: chipsBefore, retry: message });
    } finally {
      setBusy(false);
    }
  };

  // The question is already in the conversation; ask for the answer again.
  const retry = () => {
    if (!chat.retry || busy) return;
    setError("");
    respond({ ...chat, retry: null }, chat.retry, chat.chips);
  };
  const restart = () => {
    const open = zaidOpening(language);
    setError("");
    setChat({ scope, messages: [{ from: "zaid", text: open.reply }], chips: open.chips, stage: "goal", draft: {}, booked: null });
  };
  const undo = async () => {
    if (!chat.booked?.id || !onUndoBook) return;
    setBusy(true);
    try {
      await onUndoBook(chat.booked.id);
      setChat((current) => ({ ...current, stage: "confirm", booked: null, chips: [t(language, "zaidChipBook")], messages: [...current.messages, { from: "zaid", text: t(language, "zaidUndone") }] }));
    } catch {
      setError(t(language, "zaidBookError"));
    } finally {
      setBusy(false);
    }
  };

  const showCard = Boolean(chat.draft?.title) && (chat.stage === "confirm" || chat.stage === "done");
  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="gap-sheet zaid-sheet" role="dialog" aria-modal="true" aria-labelledby="zaid-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header className="zaid-head">
          <ZaidMark size={40} />
          <div>
            <h2 id="zaid-title">{t(language, "zaidName")}</h2>
            <small>{t(language, isDemo ? "zaidDemoLine" : "zaidLine")}</small>
          </div>
          {chat.messages.length > 1 && <button type="button" className="planner-icon-button" onClick={restart} aria-label={t(language, "zaidRestart")}><RotateCcw size={18} /></button>}
          <button type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>

        <ol className="zaid-messages" ref={list} aria-live="polite">
          {chat.messages.map((message, index) => (
            <li key={index} className={`zaid-bubble from-${message.from}`}>{message.text}</li>
          ))}
          {showCard && (
            <li className="zaid-card-row">
              <HabitCard
                language={language}
                draft={chat.draft}
                booked={chat.booked}
                busy={busy}
                onBook={() => book()}
                onOpenDay={chat.booked && onOpenDay ? () => { onClose(); onOpenDay(); } : null}
                onUndo={chat.booked?.id && onUndoBook ? undo : null}
              />
            </li>
          )}
          {busy && !chat.booked && <li className="zaid-bubble from-zaid is-typing" aria-label={t(language, "zaidTyping")}><i /><i /><i /></li>}
        </ol>

        {error && (
          <p className="gap-sheet-error" role="alert">
            {error}
            {chat.retry && <button type="button" className="text-button" onClick={retry}>{t(language, "zaidRetry")}</button>}
          </p>
        )}
        {isDemo && chat.booked && onCreateAccount && (
          <button type="button" className="planner-secondary zaid-signup" onClick={onCreateAccount}>{t(language, "zaidDemoSignup")}</button>
        )}

        {chat.stage !== "done" && (
          <>
            {chat.chips.length > 0 && (
              <div className="zaid-chips" role="group" aria-label={t(language, "zaidChipsLabel")}>
                {chat.chips.map((chip) => <button type="button" key={chip} disabled={busy} onClick={() => send(chip)}>{chip}</button>)}
              </div>
            )}
            <form className="zaid-input" onSubmit={(event) => { event.preventDefault(); send(input); }}>
              <input ref={field} name="zaid-message" autoComplete="off" maxLength={300} value={input} onChange={(event) => setInput(event.target.value)} placeholder={t(language, "zaidPlaceholder")} aria-label={t(language, "zaidPlaceholder")} disabled={busy} />
              <button type="submit" className="planner-icon-button zaid-send" disabled={busy || !input.trim()} aria-label={t(language, "zaidSend")}><Send size={18} className="note-send-icon" aria-hidden="true" /></button>
            </form>
          </>
        )}
        {onManual && chat.stage !== "done" && <button type="button" className="text-button zaid-manual" onClick={onManual}><Pencil size={15} aria-hidden="true" />{t(language, "zaidManual")}</button>}
      </section>
    </div>
  );
}
