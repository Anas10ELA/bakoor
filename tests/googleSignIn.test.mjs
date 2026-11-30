import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GOOGLE_SIGN_IN_ENABLED, googleReturnUrl, googleStartIssue, inAppBrowser, readGoogleReturn } from "../src/lib/googleSignIn.js";
import { checkGoogleSignIn } from "../scripts/check-google-sign-in.mjs";

// «المتابعة عبر Google» (2026-11-30).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const UA = {
  chrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  safari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101",
  linkedin: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30",
  tiktok: "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 musical_ly_2023",
  facebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]",
  webview: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36",
};

test("before leaving: offline, an app's own browser, or Google switched off each get their own message", () => {
  assert.equal(googleStartIssue({ online: true, userAgent: UA.chrome }), null);
  assert.equal(googleStartIssue({ online: true, userAgent: UA.safari }), null);
  assert.equal(googleStartIssue({ online: false, userAgent: UA.chrome }), "googleOffline");
  for (const app of ["instagram", "linkedin", "tiktok", "facebook", "webview"]) assert.equal(googleStartIssue({ online: true, userAgent: UA[app] }), "googleInAppBrowser", app);
  assert.equal(googleStartIssue({ enabled: false, online: true, userAgent: UA.chrome }), "googleUnavailable");
  assert.equal(inAppBrowser(UA.chrome), false);
  assert.equal(GOOGLE_SIGN_IN_ENABLED, true, "checked on the live site on 2026-11-30");
});

test("the way back is this very page, without a previous attempt's leftovers", () => {
  assert.equal(googleReturnUrl("https://bakoor.example/?analytics-enable=false#bp=abc"), "https://bakoor.example/?analytics-enable=false#bp=abc");
  assert.equal(googleReturnUrl("https://bakoor.example/?signup=1&error=access_denied&access_token=x"), "https://bakoor.example/?signup=1");
});

test("after coming back without a session: cancelled, refused, switched off, existing password, or failed", () => {
  const read = (query) => readGoogleReturn(`https://bakoor.example/${query}`);
  assert.deepEqual(read("?analytics-enable=false"), { issue: null, cleanUrl: null });
  assert.deepEqual(read("?analytics-enable=false&error=access_denied#bp=x"), { issue: "googleCancelled", cleanUrl: "/?analytics-enable=false#bp=x" });
  assert.equal(read("?error=server_error&error_description=Provider%20disabled%20for%20this%20app").issue, "googleUnavailable");
  assert.equal(read("?auth_error=user_already_exists_with_password").issue, "googleEmailHasPassword");
  assert.equal(read("?error=temporarily_unavailable").issue, "googleFailed");
  assert.equal(read("?error_description=Something%20went%20wrong").issue, "googleFailed");
});

test("every message exists in Arabic and English, and the button says «المتابعة عبر Google»", () => {
  const i18n = read("src/lib/i18n.js");
  for (const key of ["googleLogin", "googleLoading", "googleCancelled", "googleFailed", "googleUnavailable", "googleInAppBrowser", "googleCopyLink", "googleLinkCopied", "googleOffline", "googlePopupHint", "googleEmailHasPassword"]) {
    assert.equal((i18n.match(new RegExp(`\\b${key}:`, "g")) || []).length, 2, key);
  }
  assert.match(i18n, /googleLogin: "المتابعة عبر Google"/);
  assert.match(i18n, /googleLogin: "Continue with Google"/);
});

test("the sign-in screen: the SDK does the sign-in, nothing of Google's is stored, password and code untouched", () => {
  const screen = read("src/components/AuthScreen.jsx");
  assert.match(screen, /base44\.auth\.loginWithProvider\("google", googleReturnUrl\(window\.location\.href\)\)/);
  assert.match(screen, /if \(googleLoading\) return;/, "a second tap does nothing");
  assert.match(screen, /\(mode === "login" \|\| mode === "register"\) && GOOGLE_SIGN_IN_ENABLED/);
  assert.match(screen, /<button type="button" className="google-button"/, "a real button");
  assert.doesNotMatch(screen, /localStorage\.setItem/, "the SDK keeps the session");
  for (const call of ["loginViaEmailPassword(email.trim(), password)", "verifyOtp({ email: email.trim(), otpCode: otp })", "register({ email: email.trim(), password })", "resetPasswordRequest(email.trim())"]) assert.ok(screen.includes(call), call);
  assert.match(read("public/sw.js"), /if \(url\.pathname\.startsWith\("\/api\/"\)\) return;/, "the trip to Google is never answered from the offline copy");
});

test("the live check: Google reached through Base44, asking only openid email profile", async () => {
  const hops = (final) => {
    const chain = [
      ["https://site.example/api/apps/auth/login", 307, "https://app.base44.com/api/apps/auth/login?x=1"],
      ["https://app.base44.com/api/apps/auth/login", 302, final],
    ];
    return async (url) => { const step = chain.find(([prefix]) => url.startsWith(prefix)); return { status: step ? step[1] : 200, headers: { get: () => (step ? step[2] : null) } }; };
  };
  assert.deepEqual(await checkGoogleSignIn("https://site.example", hops("https://accounts.google.com/o/oauth2/v2/auth?scope=openid+email+profile")), { ok: true, scopes: ["email", "openid", "profile"] });
  assert.equal((await checkGoogleSignIn("https://site.example", hops("https://accounts.google.com/o/oauth2/v2/auth?scope=openid+email+profile+https://www.googleapis.com/auth/drive"))).ok, false);
  assert.equal((await checkGoogleSignIn("https://site.example", hops(null))).ok, false, "switched off: no way to Google");
});
