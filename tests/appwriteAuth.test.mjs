import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

register("./aliasHooks.mjs", import.meta.url);
const { OAUTH_STATE_KEY, appwriteUser, authError, createAppwriteAuth, oauthReturnUrl, readWebOAuthReturn } = await import("../src/lib/appwriteAuth.js");

// The website's sign-in on Appwrite (docs/website-move-plan.md, W2), against
// a fake Account that behaves as Appwrite does for these calls.
const appwriteError = (type, code, message = type) => Object.assign(new Error(message), { type, code });

function fakeAccount() {
  const users = new Map();
  const state = { session: null, sent: [], calls: [], recoveries: [] };
  const byEmail = (email) => [...users.values()].find((user) => user.email === email);
  const needNoSession = () => { if (state.session) throw appwriteError("user_session_already_exists", 401); };
  const account = {
    state,
    users,
    async get() {
      if (!state.session) throw appwriteError("general_unauthorized_scope", 401);
      return { ...users.get(state.session), password: undefined };
    },
    async create({ userId, email, password, name = "" }) {
      if (byEmail(email)) throw appwriteError("user_already_exists", 409);
      if (String(password).length < 8) throw appwriteError("general_argument_invalid", 400);
      users.set(userId, { $id: userId, email, name, password, emailVerification: false, $createdAt: "2026-12-07T00:00:00.000Z" });
      return users.get(userId);
    },
    async createEmailToken({ userId, email }) {
      const existing = byEmail(email);
      const id = existing ? existing.$id : userId;
      if (!existing) users.set(id, { $id: id, email, name: "", emailVerification: false, $createdAt: "2026-12-07T00:00:00.000Z" });
      const code = String(100000 + state.sent.length);
      state.sent.push({ userId: id, email, code });
      return { userId: id };
    },
    async createSession({ userId, secret }) {
      needNoSession();
      const sent = state.sent.findLast((item) => item.userId === userId);
      const oauth = state.oauthSecret && state.oauthSecret.userId === userId && state.oauthSecret.secret === secret;
      if (!oauth && sent?.code !== secret) throw appwriteError("user_invalid_token", 401);
      users.get(userId).emailVerification = true;
      state.session = userId;
    },
    async createEmailPasswordSession({ email, password }) {
      needNoSession();
      const user = byEmail(email);
      if (!user || user.password !== password) throw appwriteError("user_invalid_credentials", 401);
      state.session = user.$id;
    },
    async deleteSession({ sessionId }) {
      state.calls.push(`deleteSession:${sessionId}`);
      if (!state.session) throw appwriteError("general_unauthorized_scope", 401);
      state.session = null;
    },
    async updateName({ name }) {
      const user = users.get(state.session);
      user.name = name;
      return { ...user };
    },
    async createRecovery({ email, url }) {
      if (!byEmail(email)) throw appwriteError("user_not_found", 404);
      state.recoveries.push({ email, url });
    },
    createOAuth2Token({ provider, success, failure }) {
      state.calls.push({ provider, success, failure });
      return `https://fra.cloud.appwrite.io/v1/account/tokens/oauth2/${provider}?success=${encodeURIComponent(success)}`;
    },
  };
  return account;
}

function memoryStore() {
  const values = new Map();
  return { getItem: (key) => (values.has(key) ? values.get(key) : null), setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
}

function setup() {
  const account = fakeAccount();
  const redirects = [];
  const memory = memoryStore();
  let next = 0;
  const auth = createAppwriteAuth({ account, newId: () => `id${++next}`, redirect: (url) => redirects.push(url), memory, recoveryUrl: "https://bakoor.example/reset", newState: () => "state123" });
  return { account, auth, redirects, memory };
}

test("the user comes back in Base44's shape", () => {
  assert.deepEqual(appwriteUser({ $id: "u1", email: "a@b.c", name: "Anas", $createdAt: "2026-12-07", emailVerification: true }), { id: "u1", email: "a@b.c", full_name: "Anas", created_date: "2026-12-07", email_verified: true });
  assert.equal(appwriteUser(null), null);
  assert.equal(appwriteUser({ email: "x" }), null);
});

test("register, then the emailed code, then the password: AuthScreen's order", async () => {
  const { account, auth } = setup();
  await auth.register({ email: " new@bakoor.test ", password: "longenough" });
  assert.equal(account.state.sent.length, 1);
  const { code, userId } = account.state.sent[0];
  assert.equal(userId, "id1");
  await assert.rejects(auth.verifyOtp({ email: "new@bakoor.test", otpCode: "000000" }), (error) => error.status === 422);
  await auth.verifyOtp({ email: "NEW@bakoor.test", otpCode: ` ${code} ` });
  assert.equal(account.users.get("id1").emailVerification, true);
  // AuthScreen signs in with the password next; the code's session is replaced.
  const { user } = await auth.loginViaEmailPassword("new@bakoor.test", "longenough");
  assert.equal(user.id, "id1");
  assert.ok(account.state.calls.includes("deleteSession:current"));
  assert.equal((await auth.updateMe({ full_name: " Anas " })).full_name, "Anas");
  assert.equal((await auth.me()).full_name, "Anas");
});

test("a resent code replaces the first; a code never requested is refused", async () => {
  const { account, auth } = setup();
  await auth.register({ email: "a@bakoor.test", password: "longenough" });
  await auth.resendOtp("a@bakoor.test");
  await assert.rejects(auth.verifyOtp({ email: "a@bakoor.test", otpCode: account.state.sent[0].code }), (error) => error.status === 422);
  await auth.verifyOtp({ email: "a@bakoor.test", otpCode: account.state.sent[1].code });
  await assert.rejects(auth.verifyOtp({ email: "other@bakoor.test", otpCode: "100000" }), (error) => error.code === "CODE_NOT_REQUESTED" && error.status === 422);
});

test("Appwrite's errors read as the messages AuthScreen already has", async () => {
  const { auth } = setup();
  await assert.rejects(auth.loginViaEmailPassword("nobody@bakoor.test", "wrongpass"), (error) => error.status === 401);
  await assert.rejects(auth.register({ email: "short@bakoor.test", password: "short" }), (error) => error.status === 422);
  assert.equal(authError(appwriteError("general_rate_limit_exceeded", 429)).status, 429);
  assert.equal(authError(appwriteError("user_already_exists", 409)).status, 409);
  assert.equal(authError(appwriteError("user_invalid_token", 401)).status, 422);
  assert.equal(authError(Object.assign(new Error("Failed to fetch"), { code: 0 })).status, undefined);
  await assert.rejects(auth.me(), (error) => error.status === 401);
});

test("a reset request says the same whether the email has an account or not", async () => {
  const { account, auth } = setup();
  await auth.register({ email: "a@bakoor.test", password: "longenough" });
  await auth.resetPasswordRequest("a@bakoor.test");
  await auth.resetPasswordRequest("nobody@bakoor.test");
  assert.deepEqual(account.state.recoveries, [{ email: "a@bakoor.test", url: "https://bakoor.example/reset" }]);
});

test("logout ends the session and leaves for the given page, even when already out", async () => {
  const { account, auth, redirects } = setup();
  await auth.register({ email: "a@bakoor.test", password: "longenough" });
  await auth.loginViaEmailPassword("a@bakoor.test", "longenough");
  await auth.logout("https://bakoor.example");
  assert.equal(account.state.session, null);
  await auth.logout("https://bakoor.example");
  assert.deepEqual(redirects, ["https://bakoor.example", "https://bakoor.example"]);
});

test("Google: the return carries this tab's state, and only that return signs in", async () => {
  const { account, auth, redirects, memory } = setup();
  auth.loginWithProvider("google", "https://bakoor.example/?ref=x&error=old#day");
  const [{ provider, success, failure }] = account.state.calls;
  assert.equal(provider, "google");
  assert.equal(success, "https://bakoor.example/?ref=x&bakoor_oauth=state123#day");
  assert.equal(failure, success);
  assert.equal(memory.getItem(OAUTH_STATE_KEY), "state123");
  assert.equal(redirects.length, 1);
  // A link with another state (someone else's secret) does not sign in.
  account.users.set("g1", { $id: "g1", email: "g@bakoor.test", name: "G" });
  account.state.oauthSecret = { userId: "g1", secret: "s3cret" };
  const forged = await auth.finishOAuthReturn("https://bakoor.example/?ref=x&bakoor_oauth=other&userId=g1&secret=s3cret#day");
  assert.deepEqual(forged, { issue: "googleFailed", cleanUrl: "/?ref=x#day" });
  assert.equal(account.state.session, null);
  // The state is used once: the same tab must start again.
  assert.equal(memory.getItem(OAUTH_STATE_KEY), null);
  auth.loginWithProvider("google", "https://bakoor.example/?ref=x");
  const back = await auth.finishOAuthReturn("https://bakoor.example/?ref=x&bakoor_oauth=state123&userId=g1&secret=s3cret");
  assert.deepEqual(back, { issue: null, cleanUrl: "/?ref=x" });
  assert.equal((await auth.me()).id, "g1");
  assert.equal(await auth.finishOAuthReturn("https://bakoor.example/?ref=x"), null);
});

test("reading the return: no params, missing secret, and the clean address", () => {
  assert.equal(readWebOAuthReturn("https://b.example/?a=1", "s"), null);
  assert.deepEqual(readWebOAuthReturn("https://b.example/?bakoor_oauth=s&userId=u", "s"), { issue: "googleFailed", cleanUrl: "/" });
  assert.deepEqual(readWebOAuthReturn("https://b.example/p?userId=u&secret=x&bakoor_oauth=s", null), { issue: "googleFailed", cleanUrl: "/p" });
  assert.deepEqual(readWebOAuthReturn("https://b.example/p?userId=u&secret=x&bakoor_oauth=s&k=1", "s"), { userId: "u", secret: "x", cleanUrl: "/p?k=1" });
  assert.equal(oauthReturnUrl("https://b.example/?userId=old&secret=old&bakoor_oauth=old", "n"), "https://b.example/?bakoor_oauth=n");
});

test("the recovery link: read once, the secret leaves the address, the new password is set", async () => {
  const { readRecoveryLink } = await import("../src/lib/appwriteAuth.js");
  assert.equal(readRecoveryLink("https://b.example/?userId=u&secret=s"), null, "only the page's own reset link");
  assert.deepEqual(readRecoveryLink("https://b.example/?reset=1&userId=u&secret=s&expire=2026-12-08&analytics-enable=false"), { userId: "u", secret: "s", valid: true, cleanUrl: "/?analytics-enable=false" });
  assert.equal(readRecoveryLink("https://b.example/?reset=1&userId=u").valid, false);
  const { account, auth } = setup();
  const updates = [];
  account.updateRecovery = async (input) => { updates.push(input); if (input.secret !== "good") throw appwriteError("user_invalid_token", 401); };
  await auth.completeRecovery({ userId: "u", secret: "good", password: "newpassword" });
  assert.deepEqual(updates, [{ userId: "u", secret: "good", password: "newpassword" }]);
  await assert.rejects(auth.completeRecovery({ userId: "u", secret: "old", password: "newpassword" }), (error) => error.status === 422);
  await assert.rejects(auth.completeRecovery({ userId: "", secret: "", password: "newpassword" }), (error) => error.code === "RECOVERY_LINK_INVALID");
  assert.equal(updates.length, 2, "a broken link never reaches Appwrite");
});

test("a recovery link is not read as a return from Google", async () => {
  const { auth } = setup();
  const link = "https://b.example/?reset=1&userId=u&secret=s&expire=2026-12-08";
  assert.equal(readWebOAuthReturn(link, "state123"), null);
  assert.equal(await auth.finishOAuthReturn(link), null);
});
