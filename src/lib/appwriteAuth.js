import { newOAuthState } from "@/lib/oauthReturn";
import { withStatus } from "@/lib/appwriteEntities";

// The website's sign-in on Appwrite (docs/website-move-plan.md, W2), with
// the methods AuthScreen.jsx and App.jsx call on Base44 today:
//   register → verifyOtp: account.create, then a six-digit code by email
//     (createEmailToken, as in the phone app), turned into a session;
//   loginViaEmailPassword, resendOtp, updateMe, resetPasswordRequest (and
//   completeRecovery, the new password from the emailed link), me,
//   logout, loginWithProvider("google") (Appwrite's OAuth2 token flow).
// No browser API here: `account` is Appwrite's Account (or a fake in tests),
// `redirect` leaves the page, `memory` is sessionStorage-like.

// Base44's user shape, so the screens do not change.
export function appwriteUser(user) {
  if (!user?.$id) return null;
  return { id: user.$id, email: user.email || "", full_name: user.name || "", created_date: user.$createdAt || null, email_verified: Boolean(user.emailVerification) };
}

// Appwrite's error types -> the statuses AuthScreen already has messages
// for (auth401, auth422, auth429; others read as authGeneric).
const STATUS_BY_TYPE = Object.freeze({
  user_invalid_credentials: 401,
  user_invalid_token: 422,
  user_password_mismatch: 422,
  user_password_recently_used: 422,
  user_password_personal_data: 422,
  password_recently_used: 422,
  password_personal_data: 422,
  general_argument_invalid: 422,
  general_rate_limit_exceeded: 429,
});

export function authError(error) {
  const status = STATUS_BY_TYPE[error?.type];
  if (status && error && typeof error === "object") {
    try { error.status = status; } catch { /* frozen */ }
    return error;
  }
  return withStatus(error);
}

async function call(work) {
  try { return await work(); } catch (error) { throw authError(error); }
}

const failure = (code, status) => Object.assign(new Error(code), { code, status });
const emailKey = (email) => String(email || "").trim().toLowerCase();

// The return from Google: Appwrite adds `userId` and `secret` to the address
// it was given; `bakoor_oauth` is the value this tab kept, so a link with
// someone else's secret cannot sign this page in to their account.
export const OAUTH_STATE_KEY = "bakoor-oauth-state-v1";
const OAUTH_PARAMS = ["userId", "secret", "bakoor_oauth"];

export function readWebOAuthReturn(href, expectedState) {
  const url = new URL(href);
  // Only an address this page sent to Google carries `bakoor_oauth`; the
  // recovery link also has `userId` and `secret`, and is not a return.
  if (!url.searchParams.has("bakoor_oauth")) return null;
  const [userId, secret, state] = OAUTH_PARAMS.map((name) => url.searchParams.get(name) || "");
  OAUTH_PARAMS.forEach((name) => url.searchParams.delete(name));
  const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
  if (!expectedState || state !== expectedState || !userId || !secret) return { issue: "googleFailed", cleanUrl };
  return { userId, secret, cleanUrl };
}

export function oauthReturnUrl(href, state) {
  const url = new URL(href);
  OAUTH_PARAMS.forEach((name) => url.searchParams.delete(name));
  ["error", "error_description", "error_code", "auth_error"].forEach((name) => url.searchParams.delete(name));
  url.searchParams.set("bakoor_oauth", state);
  return url.toString();
}

// The link in the recovery email: the page's address (`recoveryUrl`, with
// `reset=1`) plus Appwrite's `userId`, `secret` and `expire`. Returns null,
// or what completeRecovery needs and the address without the secret.
const RECOVERY_PARAMS = ["reset", "userId", "secret", "expire"];

export function readRecoveryLink(href) {
  const url = new URL(href);
  if (url.searchParams.get("reset") !== "1") return null;
  const userId = url.searchParams.get("userId") || "";
  const secret = url.searchParams.get("secret") || "";
  RECOVERY_PARAMS.forEach((name) => url.searchParams.delete(name));
  return { userId, secret, valid: Boolean(userId && secret), cleanUrl: `${url.pathname}${url.search}${url.hash}` };
}

export function createAppwriteAuth({ account, newId, redirect, memory, recoveryUrl, newState = newOAuthState }) {
  // The user id a code belongs to, by email, for verifyOtp (this tab only).
  const codes = new Map();
  async function sendCode(email) {
    const token = await account.createEmailToken({ userId: newId(), email: String(email).trim() });
    codes.set(emailKey(email), token.userId);
  }
  // A new session replaces one already open (after an email code, say).
  async function openSession(open) {
    try { await open(); } catch (error) {
      if (error?.type !== "user_session_already_exists") throw error;
      await account.deleteSession({ sessionId: "current" });
      await open();
    }
  }
  const me = () => call(async () => {
    const user = appwriteUser(await account.get());
    if (!user) throw failure("INVALID_SESSION_RESPONSE");
    return user;
  });

  return Object.freeze({
    me,
    loginViaEmailPassword: (email, password) => call(async () => {
      await openSession(() => account.createEmailPasswordSession({ email: String(email).trim(), password }));
      return { user: appwriteUser(await account.get()) };
    }),
    register: ({ email, password }) => call(async () => {
      await account.create({ userId: newId(), email: String(email).trim(), password });
      await sendCode(email);
    }),
    resendOtp: (email) => call(() => sendCode(email)),
    // The code makes a session, which also confirms the email.
    verifyOtp: ({ email, otpCode }) => call(async () => {
      const userId = codes.get(emailKey(email));
      if (!userId) throw failure("CODE_NOT_REQUESTED", 422);
      await openSession(() => account.createSession({ userId, secret: String(otpCode || "").trim() }));
      codes.delete(emailKey(email));
    }),
    updateMe: ({ full_name }) => call(async () => appwriteUser(await account.updateName({ name: String(full_name || "").trim() }))),
    // The same answer whether the email has an account or not.
    resetPasswordRequest: (email) => call(async () => {
      try { await account.createRecovery({ email: String(email).trim(), url: recoveryUrl }); } catch (error) {
        if (error?.type !== "user_not_found" && Number(error?.code) !== 404) throw error;
      }
    }),
    // The new password, from the recovery link (AuthScreen's newPassword).
    completeRecovery: ({ userId, secret, password }) => call(async () => {
      if (!userId || !secret) throw failure("RECOVERY_LINK_INVALID", 422);
      await account.updateRecovery({ userId, secret, password });
    }),
    logout: async (redirectUrl) => {
      try { await account.deleteSession({ sessionId: "current" }); } catch { /* already out, or offline */ }
      if (redirectUrl) redirect(redirectUrl);
    },
    // Appwrite's page, then Google, then back here with a token for this tab.
    loginWithProvider: (provider, returnUrl) => {
      const state = newState();
      memory.setItem(OAUTH_STATE_KEY, state);
      const back = oauthReturnUrl(returnUrl, state);
      const url = account.createOAuth2Token({ provider, success: back, failure: back });
      if (typeof url === "string") redirect(url);
    },
    // On opening the page: a return from Google becomes a session. Returns
    // null (no return), or { issue } and the address to show without it.
    finishOAuthReturn: async (href) => {
      const back = readWebOAuthReturn(href, memory.getItem(OAUTH_STATE_KEY));
      if (!back) return null;
      memory.removeItem(OAUTH_STATE_KEY);
      if (back.issue) return back;
      try {
        await openSession(() => account.createSession({ userId: back.userId, secret: back.secret }));
        return { issue: null, cleanUrl: back.cleanUrl };
      } catch {
        return { issue: "googleFailed", cleanUrl: back.cleanUrl };
      }
    },
  });
}
