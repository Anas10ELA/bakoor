import { Component } from "react";
import { TriangleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import { recordCaughtError } from "@/lib/errorLog";

// AUDIT.md A-15: an error inside one part of the app (a tab's content or a
// sheet) shows a short message there; the navigation and the rest of the app
// keep working, and the data is untouched. The part tries again when
// `resetKey` changes (another tab) or after «أغلق». The error is kept for
// «أرسل ملاحظة» (errorLog.js).
export default class SectionBoundary extends Component {
  state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError() { return { failed: true }; }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }

  componentDidCatch(error) { recordCaughtError(error, this.props.sheet ? "sheet" : "section"); }

  render() {
    if (!this.state.failed) return this.props.children;
    const { language, onClose, sheet = false } = this.props;
    const close = () => { this.setState({ failed: false }); onClose?.(); };
    const message = (
      <div className="section-error" role="alert">
        <TriangleAlert size={24} aria-hidden="true" />
        <strong>{t(language, "sectionErrorTitle")}</strong>
        <p>{t(language, "sectionErrorBody")}</p>
        {onClose && <button type="button" className="planner-secondary" onClick={close}>{t(language, sheet ? "sectionErrorClose" : "sectionErrorBack")}</button>}
      </div>
    );
    if (!sheet) return message;
    return (
      <div className="gap-sheet-layer">
        <section className="gap-sheet section-error-sheet" role="dialog" aria-modal="true" aria-label={t(language, "sectionErrorTitle")}>{message}</section>
      </div>
    );
  }
}
