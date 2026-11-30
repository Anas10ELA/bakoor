// «المتابعة عبر Google» (2026-11-30). The Base44 SDK does the sign-in:
// base44.auth.loginWithProvider("google", fromUrl) sends the whole page to
// /api/apps/auth/login → app.base44.com → accounts.google.com (scope
// "openid email profile", set by Base44, nothing more) → back to fromUrl with
// ?access_token=…, which the SDK saves and removes from the address when it
// starts (createClient → getAccessToken). Bakoor stores nothing of Google's.
// Inside a frame (the Base44 editor's preview) the SDK opens a pop-up instead.
//
// This module only decides what to say before leaving and after coming back.

// Checked on 2026-11-30: /api/apps/auth/login for this app redirects to
// accounts.google.com (scripts/check-google-sign-in.mjs, run by test:live).
// Set to false if Google is switched off in Base44: the button then hides.
export const GOOGLE_SIGN_IN_ENABLED = true;

// Google refuses sign-in inside apps' own browsers ("disallowed_useragent").
const IN_APP_BROWSER = /\b(FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|Twitter|MicroMessenger)\b|;\s*wv\)/i;

export function inAppBrowser(userAgent = "") {
  return IN_APP_BROWSER.test(String(userAgent));
}

// What stops a start before the page leaves: the i18n key, or null.
export function googleStartIssue({ enabled = GOOGLE_SIGN_IN_ENABLED, online = true, userAgent = "" } = {}) {
  if (!enabled) return "googleUnavailable";
  if (online === false) return "googleOffline";
  if (inAppBrowser(userAgent)) return "googleInAppBrowser";
  return null;
}

const RETURN_PARAMS = ["error", "error_description", "error_code", "auth_error", "access_token", "is_new_user"];

// Where to come back to: this very page, without what a previous attempt
// left in the address.
export function googleReturnUrl(href) {
  const url = new URL(href);
  RETURN_PARAMS.forEach((name) => url.searchParams.delete(name));
  return url.toString();
}

// After coming back without a session: what went wrong (an i18n key), and the
// address without the error, so a reload does not show it again. A cancel at
// Google is "access_denied" (OAuth 2.0); what Base44 adds is read loosely.
export function readGoogleReturn(href) {
  const url = new URL(href);
  const code = [url.searchParams.get("error"), url.searchParams.get("error_code"), url.searchParams.get("auth_error")].filter(Boolean).join(" ");
  const description = url.searchParams.get("error_description") || "";
  if (!code && !description) return { issue: null, cleanUrl: null };
  const text = `${code} ${description}`;
  const issue = /access_denied|cancel/i.test(text) ? "googleCancelled"
    : /already|exist|registered|password/i.test(text) ? "googleEmailHasPassword"
      : /disabled|not.?enabled|provider|unsupported/i.test(text) ? "googleUnavailable"
        : "googleFailed";
  ["error", "error_description", "error_code", "auth_error"].forEach((name) => url.searchParams.delete(name));
  return { issue, cleanUrl: `${url.pathname}${url.search}${url.hash}` };
}
