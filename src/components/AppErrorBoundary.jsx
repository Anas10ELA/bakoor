import { Component } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import { recordCaughtError } from "@/lib/errorLog";

export default class AppErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { recordCaughtError(error, "screen"); }
  render() {
    if (!this.state.failed) return this.props.children;
    const language = document.documentElement.lang === "en" ? "en" : "ar";
    return <main className="app-boot session-recovery" dir={language === "ar" ? "rtl" : "ltr"}>
      <TriangleAlert size={30} /><h1>{t(language, "screenErrorTitle")}</h1>
      <p role="alert">{t(language, "screenErrorBody")}</p>
      <button type="button" className="primary-button" onClick={() => window.location.reload()}><RotateCcw size={18} />{t(language, "reload")}</button>
    </main>;
  }
}
