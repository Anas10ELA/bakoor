import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { client as base44 } from "@/api/accountClient";
import { BakoorLogo } from "@/components/BakoorLogo";
import { t } from "@/lib/i18n";
import { habitCount } from "@/lib/blueprint";
import { GOOGLE_SIGN_IN_ENABLED, googleReturnUrl, googleStartIssue, readGoogleReturn } from "@/lib/googleSignIn";
import { readRecoveryLink } from "@/lib/appwriteAuth";
import "@/auth-dawn.css";
import "@/polish.css";

const modeKeys = {
  login: ["loginTitle", "loginSubtitle", "loginSubmit"],
  register: ["registerTitle", "registerSubtitle", "registerSubmit"],
  verify: ["verifyTitle", "verifySubtitle", "verifySubmit"],
  reset: ["resetTitle", "resetSubtitle", "resetSubmit"],
  newPassword: ["newPasswordTitle", "newPasswordSubtitle", "newPasswordSubmit"],
};

// Google's own "G", in its colours on white (Google's sign-in branding).
function GoogleMark() {
  return (
    <svg className="google-mark" width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function authErrorMessage(error, language) {
  if (error?.status === 401) return t(language, "auth401");
  if (error?.status === 403) return t(language, "auth403");
  if (error?.status === 429) return t(language, "auth429");
  if (error?.status === 422) return t(language, "auth422");
  return t(language, "authGeneric");
}

export default function AuthScreen({ language, onLanguageChange, onAuthenticated, onDemo, blueprint = null }) {
  // The link in a recovery email (Appwrite only: Base44 links to its own
  // page) opens the new-password form.
  const [recovery] = useState(() => {
    try { return typeof base44.auth.completeRecovery === "function" ? readRecoveryLink(window.location.href) : null; } catch { return null; }
  });
  // «أنشئ حساباً» from the demo opens the sign-up form directly.
  const [mode, setMode] = useState(() => {
    if (recovery) return "newPassword";
    // A friend's routine link usually reaches someone new: sign-up first.
    try { return new URLSearchParams(window.location.search).get("signup") === "1" || blueprint ? "register" : "login"; } catch { return "login"; }
  });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // Seconds until another verification code may be requested.
  const [resendWait, setResendWait] = useState(0);
  const [resending, setResending] = useState(false);
  const isArabic = language === "ar";
  // «المتابعة عبر Google»: one tap leaves the page; a second does nothing.
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleIssue, setGoogleIssue] = useState("");
  // «انسخ الرابط» inside the Google message: «تم النسخ» for two seconds.
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  // Back from Google without a session (cancelled, refused): say which, once.
  useEffect(() => {
    try {
      const { issue, cleanUrl } = readGoogleReturn(window.location.href);
      if (!issue) return;
      setGoogleIssue(issue);
      window.history.replaceState(window.history.state, "", cleanUrl);
    } catch { /* an address that cannot be read: nothing to say */ }
  // Read once, when the screen opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The recovery secret leaves the address (and the history) at once.
  useEffect(() => {
    if (recovery) window.history.replaceState(window.history.state, "", recovery.cleanUrl);
  // Once, when the screen opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // «رجوع» from Google's page restores this one from the browser's memory, with
  // the button still turning: let it be pressed again.
  useEffect(() => {
    const onShow = (event) => { if (event.persisted) setGoogleLoading(false); };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const startGoogle = () => {
    if (googleLoading) return;
    const issue = googleStartIssue({ online: navigator.onLine, userAgent: navigator.userAgent });
    setNotice("");
    if (issue) { setGoogleIssue(issue); return; }
    setError("");
    setGoogleIssue("");
    setGoogleLoading(true);
    try {
      base44.auth.loginWithProvider("google", googleReturnUrl(window.location.href));
    } catch {
      setGoogleLoading(false);
      setGoogleIssue("googleFailed");
      return;
    }
    // Inside a frame the SDK opens a pop-up; a blocked one leaves no trace.
    if (window.self !== window.top) {
      window.setTimeout(() => { setGoogleLoading(false); setNotice(t(language, "googlePopupHint")); }, 2500);
    }
  };

  // Bakoor's address without the analytics parameters, to open in a browser.
  const shareUrl = `${window.location.origin}${window.location.pathname}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { setCopyFailed(true); }
  };

  useEffect(() => {
    if (resendWait <= 0) return undefined;
    const timer = window.setTimeout(() => setResendWait((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendWait]);
  const [titleKey, subtitleKey, submitKey] = modeKeys[mode];
  const SubmitArrow = isArabic ? ArrowLeft : ArrowRight;

  const changeMode = (next) => {
    setMode(next);
    setError("");
    setNotice("");
    setGoogleIssue("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      if (mode === "register") {
        await base44.auth.register({ email: email.trim(), password });
        setMode("verify");
        setResendWait(60);
        setNotice(t(language, "verificationNotice"));
      } else if (mode === "verify") {
        await base44.auth.verifyOtp({ email: email.trim(), otpCode: otp });
        setOtp("");
        if (!password) {
          // Reached the code screen without a password in memory (e.g. after
          // a reload): the email is verified, so the person signs in normally.
          setMode("login");
          setNotice(t(language, "verifiedSignIn"));
          return;
        }
        const response = await base44.auth.loginViaEmailPassword(email.trim(), password);
        if (name.trim()) await base44.auth.updateMe({ full_name: name.trim() });
        onAuthenticated({ ...response.user, full_name: name.trim() || response.user.full_name });
      } else if (mode === "reset") {
        await base44.auth.resetPasswordRequest(email.trim());
        setNotice(t(language, "resetNotice"));
      } else if (mode === "newPassword") {
        await base44.auth.completeRecovery({ userId: recovery?.userId, secret: recovery?.secret, password });
        setPassword("");
        setMode("login");
        setNotice(t(language, "newPasswordDone"));
      } else {
        const response = await base44.auth.loginViaEmailPassword(email.trim(), password);
        onAuthenticated(response.user);
      }
    } catch (requestError) {
      if (mode === "login" && requestError?.status === 403) {
        // An unverified account: open the code screen instead of a dead end.
        setMode("verify");
        setNotice(t(language, "verifyFromLogin"));
      } else {
        setError(authErrorMessage(requestError, language));
      }
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    if (resendWait > 0 || resending) return;
    if (!email.trim()) { setError(t(language, "emailRequired")); return; }
    setResending(true);
    setError("");
    setNotice("");
    try {
      await base44.auth.resendOtp(email.trim());
      setNotice(t(language, "resendCodeSent"));
      setResendWait(60);
    } catch (requestError) {
      setError(authErrorMessage(requestError, language));
      if (requestError?.status === 429) setResendWait(60);
    } finally {
      setResending(false);
    }
  };

  return (
    <main className="auth-page" dir={isArabic ? "rtl" : "ltr"}>
      <button
        className="auth-language-toggle"
        type="button"
        onClick={() => onLanguageChange(isArabic ? "en" : "ar")}
        aria-label={isArabic ? "Switch to English" : "التبديل إلى العربية"}
      >
        <Languages size={17} /> {isArabic ? "EN" : "ع"}
      </button>

      <section className="auth-brand-panel">
        <BakoorLogo language={language} />
        <div className="auth-brand-content">
          <span className="eyebrow">{t(language, "authEyebrow")}</span>
          <h1>{t(language, "authHero")}</h1>
          <p>{t(language, "authDescription")}</p>
          <div className="auth-proof-list">
            <span><ShieldCheck size={18} /> {t(language, "privateData")}</span>
            <span><Sparkles size={18} /> {t(language, "smartSuggestions")}</span>
            <span><CheckCircle2 size={18} /> {t(language, "deepWork")}</span>
          </div>
        </div>
        <div className="auth-day-rhythm" aria-hidden="true">
          {["prayerFajr", "prayerDhuhr", "prayerAsr", "prayerMaghrib", "prayerIsha"].map((key, index) => (
            <div key={key} className={index === 0 ? "active" : ""}>
              <span />
              <small>{t(language, key)}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="auth-form-panel">
        <BakoorLogo language={language} className="auth-mobile-brand" />
        {blueprint && (
          <section className="auth-blueprint" aria-labelledby="auth-blueprint-title">
            <small>{blueprint.author ? t(language, "blueprintWaitingFrom", { author: blueprint.author }) : t(language, "blueprintWaitingEyebrow")}</small>
            <strong id="auth-blueprint-title">{blueprint.name || t(language, "blueprintUntitled")}</strong>
            <p>{t(language, "blueprintWaitingLine", { items: habitCount(blueprint.items.length, language) })}</p>
            <button type="button" className="demo-button" onClick={onDemo}>{t(language, "blueprintTryDemo")}</button>
          </section>
        )}
        <form className="auth-form" onSubmit={handleSubmit}>
          <header>
            <span className="eyebrow">{t(language, "withYou")}</span>
            <h2>{t(language, titleKey)}</h2>
            <p>{t(language, subtitleKey)}</p>
          </header>

          {mode === "register" && (
            <label className="field-label">
              {t(language, "yourName")}
              <div className="input-shell">
                <Sparkles size={18} />
                <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder={t(language, "namePlaceholder")} required />
              </div>
            </label>
          )}

          {mode !== "newPassword" && (
          <label className="field-label">
            {t(language, "email")}
            <div className="input-shell" dir="ltr">
              <Mail size={18} />
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" required />
            </div>
          </label>
          )}

          {mode !== "reset" && mode !== "verify" && (
            <label className="field-label">
              {t(language, "password")}
              <div className="input-shell" dir="ltr">
                <LockKeyhole size={18} />
                <input type={showPassword ? "text" : "password"} autoComplete={mode === "register" || mode === "newPassword" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t(language, "passwordPlaceholder")} required />
                <button className="icon-button subtle" type="button" onClick={() => setShowPassword((value) => !value)} title={t(language, showPassword ? "hidePassword" : "showPassword")}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
          )}

          {mode === "verify" && (
            <label className="field-label">
              {t(language, "verificationCode")}
              <div className="input-shell otp-shell" dir="ltr">
                <input autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" placeholder="000000" required />
              </div>
            </label>
          )}

          {mode === "verify" && (
            <button type="button" className="text-button form-link auth-resend" onClick={resendCode} disabled={resendWait > 0 || resending} aria-live="polite">
              {resending ? <Loader2 className="spin" size={15} /> : null}
              {resendWait > 0 ? t(language, "resendCodeWait", { seconds: resendWait }) : t(language, "resendCode")}
            </button>
          )}

          {mode === "login" && (
            <button type="button" className="text-button form-link" onClick={() => changeMode("reset")}>{t(language, "forgotPassword")}</button>
          )}

          {error && <div className="form-message error" role="alert">{error}</div>}
          {notice && <div className="form-message success" role="status">{notice}</div>}

          <button className="primary-button auth-submit" type="submit" disabled={loading}>
            {loading ? <Loader2 className="spin" size={18} /> : <SubmitArrow size={18} />}
            {t(language, submitKey)}
          </button>

          {(mode === "login" || mode === "register") && GOOGLE_SIGN_IN_ENABLED && (
            <>
              <div className="demo-divider auth-or"><span>{t(language, "or")}</span></div>
              <button type="button" className="google-button" onClick={startGoogle} disabled={googleLoading || loading} aria-busy={googleLoading}>
                {googleLoading ? <Loader2 className="spin" size={18} aria-hidden="true" /> : <GoogleMark />}
                <span>{t(language, googleLoading ? "googleLoading" : "googleLogin")}</span>
              </button>
              {googleIssue && (
                // Under the button that was tapped, so nothing above it moves;
                // its one action (copy the link) is inside the card.
                <div className="form-message error google-message" role="alert">
                  <span>{t(language, googleIssue)}</span>
                  {googleIssue === "googleInAppBrowser" && (
                    <>
                      <button type="button" className="text-button form-message-action" onClick={copyLink} aria-live="polite">{t(language, copied ? "googleCopied" : "googleCopyLink")}</button>
                      {copyFailed && <code className="form-message-url" dir="ltr">{shareUrl}</code>}
                    </>
                  )}
                </div>
              )}
            </>
          )}
          {(mode === "login" || mode === "register") && !GOOGLE_SIGN_IN_ENABLED && import.meta.env.DEV && (
            <p className="form-message" role="note">Google sign-in is hidden: GOOGLE_SIGN_IN_ENABLED is false in src/lib/googleSignIn.js. Turn Google on in Base44 (Authentication), run scripts/check-google-sign-in.mjs, then set it to true.</p>
          )}

          <div className="auth-switch">
            {mode === "login" ? (
              <>{t(language, "noAccount")} <button type="button" onClick={() => changeMode("register")}>{t(language, "createAccount")}</button></>
            ) : mode === "register" ? (
              <>{t(language, "haveAccount")} <button type="button" onClick={() => changeMode("login")}>{t(language, "signIn")}</button></>
            ) : (
              <button type="button" onClick={() => changeMode("login")}>{t(language, "backToLogin")}</button>
            )}
          </div>

          <button type="button" className="text-button auth-demo-link" onClick={onDemo}>{t(language, "exploreDemo")}</button>
          <a className="auth-privacy-link" href="/privacy.html">{t(language, "authPrivacyLink")}</a>
        </form>
      </section>
    </main>
  );
}
