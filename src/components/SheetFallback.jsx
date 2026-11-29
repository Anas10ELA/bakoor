import { Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";

// Shown for the moment a sheet that loads on first use is on its way
// (AUDIT.md A-09): the dimmed layer at once, so the tap is answered.
export default function SheetFallback({ language }) {
  return (
    <div className="gap-sheet-layer sheet-loading" role="status" aria-label={t(language, "loading")}>
      <Loader2 size={28} className="spin" aria-hidden="true" />
    </div>
  );
}
