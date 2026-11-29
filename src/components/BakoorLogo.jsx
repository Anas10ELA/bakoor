import "@/brand.css";

export function BakoorMark({ className = "" }) {
  return (
    <span className={`dawn-mark ${className}`} aria-hidden="true">
      <img src="/brand/bakoor-dawn.png" alt="" width="512" height="512" draggable="false" />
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
