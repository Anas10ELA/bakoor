import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Link2, Loader2, Share2, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { ALL_DAYS, BLUEPRINT_AUTHOR_MAX, WEEKDAY_NAMES, blueprintSummary, blueprintUrl, habitCount, habitItems, shareableItems, suggestedName, BLUEPRINT_MAX_ITEMS, BLUEPRINT_NAME_MAX } from "@/lib/blueprint";
import { BLUEPRINT_CARD, blueprintCardModel, drawBlueprintCard } from "@/lib/blueprintCard";

// «شارك روتيني» (Hevy-style shared routines): choose what to share (habits
// on, one-off tasks off, prayers and reservations never), name it, and send
// the LINK. The friend opens it, edits it to fit their own day and adds it.
// A picture of the template can go with the link, if the person wants.
export default function BlueprintShareSheet({ language, schedule = null, habits, author: authorName = "", planDay = null, weekStartsOn = 6, initialDay = null, onClose }) {
  // From the habits tab a weekday can be chosen («روتيني يوم الأحد»): only the
  // habits of that day. From the live day: what is on it (its weekday).
  // null = the whole week (each habit keeps its days).
  const [day, setDay] = useState(initialDay);
  const all = useMemo(() => (schedule ? shareableItems(schedule, habits) : habitItems(habits, day)), [schedule, habits, day]);
  const sharedDay = schedule ? planDay : day;
  const [chosen, setChosen] = useState(() => new Set((schedule ? shareableItems(schedule, habits) : habitItems(habits, initialDay)).filter((item) => item.on).map((item) => item.key)));
  // A new weekday shows its own habits, all on.
  useEffect(() => { if (!schedule) setChosen(new Set(habitItems(habits, day).map((item) => item.key))); }, [day]);
  const items = all.filter((item) => chosen.has(item.key)).slice(0, BLUEPRINT_MAX_ITEMS);
  const [name, setName] = useState("");
  // «صمّمه أنس»: the person's display name, shown to whoever opens the link.
  // Cleared, the template goes without a name.
  // The account's own name (never typed here); the person only decides
  // whether it goes with the template.
  const accountName = String(authorName || "").trim().slice(0, BLUEPRINT_AUTHOR_MAX);
  const [showName, setShowName] = useState(Boolean(accountName));
  const author = showName ? accountName : "";
  const finalName = name.trim() || suggestedName(items.length ? items : all, language, sharedDay);
  const summary = blueprintSummary(items);
  const url = items.length ? blueprintUrl(window.location.origin, { name: finalName, author, day: sharedDay, language, items }) : "";
  const [withPicture, setWithPicture] = useState(false);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const blobRef = useRef(null);
  const closeButton = useRef(null);

  // The picture is drawn only when the person asks for it.
  useEffect(() => {
    if (!withPicture || !items.length) { blobRef.current = null; setPreview((old) => { if (old) URL.revokeObjectURL(old); return ""; }); return undefined; }
    let cancelled = false;
    const canvas = document.createElement("canvas");
    canvas.width = BLUEPRINT_CARD.width;
    canvas.height = BLUEPRINT_CARD.height;
    const model = blueprintCardModel({ name: finalName, author, items, summary, language });
    const fontsReady = document.fonts?.load
      ? Promise.all([400, 600, 700].map((weight) => document.fonts.load(`${weight} 40px "IBM Plex Sans Arabic"`, finalName))).catch(() => {})
      : Promise.resolve();
    const timer = window.setTimeout(() => fontsReady.then(() => {
      if (cancelled) return;
      drawBlueprintCard(canvas.getContext("2d"), model);
      canvas.toBlob((blob) => {
        if (cancelled || !blob) return;
        blobRef.current = blob;
        setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
      }, "image/png");
    }), 120);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [url, withPicture]);
  useEffect(() => () => { setPreview((old) => { if (old) URL.revokeObjectURL(old); return ""; }); }, []);
  useEffect(() => {
    closeButton.current?.focus({ preventScroll: true });
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const text = t(language, "blueprintShareText", { name: finalName, items: habitCount(summary.count, language) });
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${text}\n${url}`); setNotice(t(language, "blueprintCopied")); } catch { setNotice(url); }
  };
  const share = async () => {
    if (!url) return;
    setBusy(true);
    setNotice("");
    try {
      const image = withPicture && blobRef.current ? new File([blobRef.current], "bakoor-routine.png", { type: "image/png" }) : null;
      // With a picture the link goes in the text (some apps drop `url` next to a file).
      if (image && navigator.canShare?.({ files: [image] })) await navigator.share({ files: [image], text: `${text}\n${url}` });
      else if (navigator.share) await navigator.share({ title: finalName, text, url });
      else await copy();
    } catch (error) {
      if (error?.name !== "AbortError") await copy();
    } finally {
      setBusy(false);
    }
  };
  const toggle = (key) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  return (
    <div className="gap-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="gap-sheet blueprint-sheet" role="dialog" aria-modal="true" aria-labelledby="blueprint-share-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <div><h2 id="blueprint-share-title">{t(language, "blueprintShareTitle")}</h2><p>{t(language, "blueprintSharePrivacy")}</p></div>
          <button ref={closeButton} type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>

        {all.length === 0 && (schedule || day === null) ? (
          <p className="blueprint-empty">{t(language, "blueprintNothing")}</p>
        ) : (
          <>
            <label className="gap-sheet-field">
              <span>{t(language, "blueprintNameLabel")}</span>
              <input name="blueprint-name" maxLength={BLUEPRINT_NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} placeholder={suggestedName(items.length ? items : all, language, sharedDay)} />
            </label>
            {!schedule && (
              <div className="blueprint-editor-group" role="radiogroup" aria-label={t(language, "blueprintWhichDay")}>
                <span>{t(language, "blueprintWhichDay")}</span>
                <div className="blueprint-anchors blueprint-days">
                  <button type="button" role="radio" aria-checked={day === null} className={day === null ? "active" : ""} onClick={() => setDay(null)}>{t(language, "blueprintEveryDay")}</button>
                  {[...ALL_DAYS.slice(weekStartsOn), ...ALL_DAYS.slice(0, weekStartsOn)].map((value) => (
                    <button type="button" key={value} role="radio" aria-checked={day === value} className={day === value ? "active" : ""} onClick={() => setDay(value)}>{WEEKDAY_NAMES[language === "en" ? "en" : "ar"][value]}</button>
                  ))}
                </div>
              </div>
            )}
            {accountName && (
              <div className="blueprint-author">
                <span>
                  <strong>{t(language, showName ? "blueprintAuthorShown" : "blueprintAuthorHidden", { author: accountName })}</strong>
                  <small>{t(language, "blueprintAuthorFrom")}</small>
                </span>
                <button type="button" role="switch" aria-checked={showName} aria-label={t(language, "blueprintAuthorSwitch")} className={`settings-switch ${showName ? "on" : ""}`} onClick={() => setShowName((value) => !value)}><span /></button>
              </div>
            )}
            <fieldset className="blueprint-items">
              <legend>{t(language, "blueprintItemsLabel")}</legend>
              {all.length === 0 && <p className="blueprint-empty">{t(language, "blueprintNoneThatDay")}</p>}
              {all.map((item) => (
                <label key={item.key} className={`blueprint-item is-pick ${chosen.has(item.key) ? "is-on" : ""}`}>
                  <input type="checkbox" checked={chosen.has(item.key)} onChange={() => toggle(item.key)} />
                  <span><strong>{item.title}</strong><small>{t(language, `habitAnchor_${item.anchor}`)} · {t(language, "zaidMinutes", { value: item.minutes })}{item.days ? ` · ${item.days.map((value) => WEEKDAY_NAMES[language === "en" ? "en" : "ar"][value]).join("، ")}` : ""}{item.kind === "task" ? ` · ${t(language, "blueprintOneOff")}` : ""}</small></span>
                  <i aria-hidden="true">{chosen.has(item.key) ? <Check size={16} /> : null}</i>
                </label>
              ))}
            </fieldset>

            {items.length > 0 ? (
              <div className="blueprint-link">
                <span><Link2 size={16} aria-hidden="true" />{t(language, "blueprintLinkLabel")}</span>
                <input readOnly dir="ltr" value={url} aria-label={t(language, "blueprintLinkLabel")} onFocus={(event) => event.target.select()} />
                <small>{t(language, "blueprintLinkHint")}</small>
              </div>
            ) : <p className="blueprint-empty">{t(language, "blueprintChooseOne")}</p>}

            <label className="share-toggle blueprint-picture-toggle">
              <input type="checkbox" checked={withPicture} onChange={(event) => setWithPicture(event.target.checked)} disabled={!items.length} />
              <span>{t(language, "blueprintWithPicture")}</span>
            </label>
            {withPicture && items.length > 0 && (
              <div className="blueprint-preview">
                {preview ? <img src={preview} alt={t(language, "blueprintPreviewAlt", { name: finalName })} width={BLUEPRINT_CARD.width} height={BLUEPRINT_CARD.height} /> : <Loader2 className="spin" size={22} aria-hidden="true" />}
              </div>
            )}
          </>
        )}
        {notice && <p className="share-notice" role="status" dir="auto">{notice}</p>}
        {(all.length > 0 || (!schedule && day !== null)) && (
          <div className="share-actions">
            <button type="button" className="planner-primary blueprint-send" disabled={!items.length || busy || (withPicture && !preview)} onClick={share}>{busy ? <Loader2 className="spin" size={17} /> : <Share2 size={17} aria-hidden="true" />}{t(language, "blueprintShareAction", { count: items.length })}</button>
            <button type="button" className="planner-secondary blueprint-copy" disabled={!items.length} onClick={copy}><Copy size={17} aria-hidden="true" />{t(language, "blueprintCopy")}</button>
          </div>
        )}
      </section>
    </div>
  );
}
