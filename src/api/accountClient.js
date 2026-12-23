import { Account, Client, Functions, ID, Query, TablesDB } from "appwrite";
import { createAppwriteEntities } from "@/lib/appwriteEntities";
import { OAUTH_STATE_KEY, createAppwriteAuth } from "@/lib/appwriteAuth";
import { runAccountDeletion } from "@/lib/accountDeletion";

// The website's account platform: Appwrite (docs/website-move-plan.md;
// Base44 was dropped on 2026-12-13, its test accounts not moved). The project is the phone app's (mobile/src/backend.js), so both read and
// write one account. The endpoint and project id are not secrets; Appwrite
// answers only pages whose address is registered as a Web platform.
export const BACKEND = "appwrite";
export const APPWRITE_ENDPOINT = "https://fra.cloud.appwrite.io/v1";
export const APPWRITE_PROJECT = "bakoor";

const appwrite = new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT);
const account = new Account(appwrite);
const tables = new TablesDB(appwrite);
const functions = new Functions(appwrite);

// Appwrite keeps the session in its own cookie, which the page cannot read,
// so the page notes who signed in: to know on opening whether to restore a
// session, and to see a sign-in from another tab (openPinnedClient).
const SESSION_KEY = "bakoor-session-v1";
const noted = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } };
const note = (user) => {
  if (user?.id && noted()?.userId !== user.id) localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: user.id, mark: ID.unique() }));
  return user;
};

const auth = createAppwriteAuth({
  account,
  newId: () => ID.unique(),
  redirect: (url) => window.location.assign(url),
  memory: window.sessionStorage,
  // The page itself (no route needed on the host); AuthScreen reads it.
  recoveryUrl: `${window.location.origin}/?reset=1`,
});

// A return from Google is turned into a session before anything reads the
// account. A failed one leaves `error` in the address, which AuthScreen
// reads (googleSignIn.js readGoogleReturn).
const ready = auth.finishOAuthReturn(window.location.href).then((back) => {
  if (!back) return;
  const url = new URL(back.cleanUrl, window.location.origin);
  if (back.issue) url.searchParams.set("error", "oauth_failed");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}).catch(() => {});

let currentUserId = noted()?.userId || "";
const signedIn = (user) => { currentUserId = user?.id || ""; return note(user); };

export const client = Object.freeze({
  auth: Object.freeze({
    ...auth,
    me: async () => { await ready; return signedIn(await auth.me()); },
    loginViaEmailPassword: async (email, password) => {
      const response = await auth.loginViaEmailPassword(email, password);
      signedIn(response.user);
      return response;
    },
    verifyOtp: async (input) => { await auth.verifyOtp(input); signedIn(await auth.me()); },
    logout: async (redirectUrl) => { forgetSession(); await auth.logout(redirectUrl); },
  }),
  entities: createAppwriteEntities({
    tables,
    Query,
    newId: () => ID.unique(),
    userId: async () => currentUserId || signedIn(await auth.me()).id,
  }),
  // «زيد» is switched off on the site (zaid.js). On Appwrite it would need a function of its own with an AI key: until then, a clear
  // refusal instead of a missing method.
  integrations: Object.freeze({ Core: Object.freeze({ InvokeLLM: async () => { throw Object.assign(new Error("ZAID_UNAVAILABLE"), { code: "ZAID_UNAVAILABLE" }); } }) }),
  // «احذف حسابي الآن»: the delete-account function (functions/delete-account).
  deleteAccount: () => runAccountDeletion(functions),
  cleanup: () => {},
});

// Or a return from Google that this tab started.
export const hasSavedSession = () => Boolean(noted()?.userId) || (new URLSearchParams(window.location.search).has("bakoor_oauth") && Boolean(window.sessionStorage.getItem(OAUTH_STATE_KEY)));

export function forgetSession() {
  currentUserId = "";
  localStorage.removeItem(SESSION_KEY);
}

const accountError = () => Object.assign(new Error("ACCOUNT_CHANGED"), { code: "ACCOUNT_CHANGED" });

// Work pinned to the account signed in now. The
// session itself is Appwrite's cookie; the noted mark changes with any
// sign-in on this device, and Appwrite refuses a row whose owner is not the
// session's user, so a day is never written into another account.
export async function openPinnedClient(userId) {
  const mark = noted()?.mark;
  if (!mark || !userId) throw accountError();
  const sameAccount = () => noted()?.mark === mark;
  const user = await auth.me();
  if (!sameAccount() || user.id !== userId) throw accountError();
  return { entities: client.entities, sameAccount, close: () => {} };
}
