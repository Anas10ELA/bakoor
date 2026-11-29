import "@/brand.css";

export function BakoorMark({ className = "" }) {
  return (
    <span className={`dawn-mark ${className}`} aria-hidden="true">
      <img src="/brand/bakoor-mark-192.webp" alt="" width="192" height="192" draggable="false" />
    </span>
  );
}

export function BakoorLogo({ compact = false, className = "", language = "ar" }) {
  return (
    <div className={`brand-lockup ${className}`} aria-label={language === "ar" ? "بكور" : "Bakoor"}>
      <BakoorMark className="brand-mark" />
      {!compact && (
        <div className="brand-copy">
          <strong>{language === "ar" ? "بكور" : "Bakoor"}</strong>
          <span>{language === "ar" ? "خبير ترتيب يومك حول الصلاة" : "Prayer-centered day planning expert"}</span>
        </div>
      )}
    </div>
  );
}
