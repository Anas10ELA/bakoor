import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { installOffer, installPromptReady, isStandalone, onInstallChange, promptInstall, recordVisit, restInstall } from "@/lib/install";

// Launch L3, idea 8: «أضف بكور إلى شاشتك الرئيسية» in «الآن» (src/lib/install.js).
export default function InstallCard({ language, today }) {
  const storage = (() => { try { return window.localStorage; } catch { return null; } })();
  const [ready, setReady] = useState(() => installPromptReady());
  const [closed, setClosed] = useState(false);
  useEffect(() => { recordVisit(storage, today); }, [today]);
  useEffect(() => onInstallChange(() => setReady(installPromptReady())), []);
  const offer = closed ? null : installOffer({ storage, today, standalone: isStandalone(), userAgent: navigator.userAgent, promptReady: ready });
  if (!offer) return null;
  const rest = () => { restInstall(storage, today); setClosed(true); };
  const install = async () => {
    const outcome = await promptInstall();
    if (outcome === "dismissed") restInstall(storage, today);
    setClosed(true);
  };
  return (
    <section className="now-install" aria-labelledby="now-install-title">
      <header>
        <Download size={18} aria-hidden="true" />
        <h2 id="now-install-title">{t(language, "installTitle")}</h2>
        <button type="button" className="planner-icon-button" onClick={rest} aria-label={t(language, "installLater")}><X size={17} /></button>
      </header>
      <p>{t(language, "installBody")}</p>
      {offer === "ios"
        ? <p className="now-install-steps"><Share size={16} aria-hidden="true" />{t(language, "installIosSteps")}</p>
        : <button type="button" className="now-primary now-install-add" onClick={install}><Download size={18} aria-hidden="true" />{t(language, "installAdd")}</button>}
    </section>
  );
}
