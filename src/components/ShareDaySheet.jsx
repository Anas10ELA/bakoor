import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, Share2, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { SHARE_SIZES, drawShareCard, shareCardModel, shareFileName } from "@/lib/shareCard";

// "Share your day" (Fabulous): a preview of the card drawn on this device,
// square or story size, with the adhkar/wird line only if the person turns it
// on. Shares through the phone's own share sheet when it accepts images,
// otherwise saves the picture. Nothing is sent anywhere by Bakoor itself.
export default function ShareDaySheet({ language, planDate, schedule, completedIds, onClose }) {
  const [format, setFormat] = useState("square");
  const [includeAwrad, setIncludeAwrad] = useState(false);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const blobRef = useRef(null);
  const closeButton = useRef(null);
  const model = useMemo(() => shareCardModel({ language, planDate, schedule, completedIds, includeAwrad }), [language, planDate, schedule, completedIds, includeAwrad]);

  useEffect(() => {
    let cancelled = false;
    const { width, height } = SHARE_SIZES[format];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const fontsReady = document.fonts?.load
      ? Promise.all([400, 600, 700].map((weight) => document.fonts.load(`${weight} 40px "IBM Plex Sans Arabic"`, model.headline))).catch(() => {})
      : Promise.resolve();
    fontsReady.then(() => {
      if (cancelled) return;
      drawShareCard(canvas.getContext("2d"), model, format);
      canvas.toBlob((blob) => {
      if (cancelled || !blob) return;
      blobRef.current = blob;
      setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
      }, "image/png");
    });
    return () => { cancelled = true; };
  }, [model, format]);
  useEffect(() => () => { setPreview((old) => { if (old) URL.revokeObjectURL(old); return ""; }); }, []);
  useEffect(() => {
    closeButton.current?.focus({ preventScroll: true });
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const file = () => (blobRef.current ? new File([blobRef.current], shareFileName(planDate), { type: "image/png" }) : null);
  const canShareFiles = (() => {
    try { const probe = new File([new Blob()], "x.png", { type: "image/png" }); return Boolean(navigator.canShare?.({ files: [probe] })); } catch { return false; }
  })();
  const save = () => {
    if (!preview) return;
    const link = document.createElement("a");
    link.href = preview;
    link.download = shareFileName(planDate);
    document.body.append(link);
    link.click();
    link.remove();
    setNotice(t(language, "shareSaved"));
  };
  const share = async () => {
    const image = file();
    if (!image) return;
    setBusy(true);
    setNotice("");
    try {
      await navigator.share({ files: [image], text: model.headline });
    } catch (error) {
      if (error?.name !== "AbortError") save();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gap-sheet-layer share-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="gap-sheet share-sheet" role="dialog" aria-modal="true" aria-labelledby="share-sheet-title">
        <span className="gap-sheet-grip" aria-hidden="true" />
        <header>
          <div><h2 id="share-sheet-title">{t(language, "shareTitle")}</h2><p>{t(language, "sharePrivacy")}</p></div>
          <button ref={closeButton} type="button" className="planner-icon-button" onClick={onClose} aria-label={t(language, "gapSheetClose")}><X size={18} /></button>
        </header>
        <div className={`share-preview is-${format}`}>
          {preview ? <img src={preview} alt={t(language, "sharePreviewAlt", { headline: model.headline })} width={SHARE_SIZES[format].width} height={SHARE_SIZES[format].height} /> : <Loader2 className="spin" size={22} aria-label={t(language, "memoryLoading")} />}
        </div>
        <div className="share-options">
          <div className="gap-sheet-durations" role="group" aria-label={t(language, "shareFormat")}>
            {["square", "story"].map((value) => <button key={value} type="button" className={format === value ? "active" : ""} aria-pressed={format === value} onClick={() => setFormat(value)}>{t(language, `shareFormat_${value}`)}</button>)}
          </div>
          <label className="share-toggle">
            <input type="checkbox" checked={includeAwrad} onChange={(event) => setIncludeAwrad(event.target.checked)} />
            <span>{t(language, "shareIncludeAwrad")}</span>
          </label>
        </div>
        {notice && <p className="share-notice" role="status">{notice}</p>}
        <div className="share-actions">
          {canShareFiles && <button type="button" className="planner-primary" disabled={!preview || busy} onClick={share}>{busy ? <Loader2 className="spin" size={17} /> : <Share2 size={17} aria-hidden="true" />}{t(language, "shareAction")}</button>}
          <button type="button" className={canShareFiles ? "planner-secondary" : "planner-primary"} disabled={!preview} onClick={save}><Download size={17} aria-hidden="true" />{t(language, "shareSave")}</button>
        </div>
      </section>
    </div>
  );
}
