import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { googleIssueFor, newOAuthState, oauthCallback, readOAuthReturn } = await import("../src/lib/oauthReturn.js");

const callback = oauthCallback("bakoor");
const state = "s1x9";

test("the app's callback and a fresh state for each sign-in", () => {
  assert.equal(callback, "appwrite-callback-bakoor://");
  const value = newOAuthState();
  assert.match(value, /^[a-z0-9]{32}$/);
  assert.notEqual(newOAuthState(), value);
  assert.equal(newOAuthState(() => 0), "0".repeat(32));
});

test("a return with this sign-in's state gives the token to exchange", () => {
  const url = `${callback}?userId=u123&secret=abc%2Bdef&state=${state}`;
  assert.deepEqual(readOAuthReturn({ type: "success", url }, { state, callback }), { userId: "u123", secret: "abc+def" });
  // Appwrite may add a fragment after the query.
  assert.deepEqual(readOAuthReturn({ type: "success", url: `${url}#` }, { state, callback }), { userId: "u123", secret: "abc+def" });
});

test("cancelled, foreign or failed returns say why, like the website", () => {
  assert.deepEqual(readOAuthReturn({ type: "cancel" }, { state, callback }), { issue: "googleCancelled" });
  assert.deepEqual(readOAuthReturn({ type: "dismiss" }, { state, callback }), { issue: "googleCancelled" });
  // Another sign-in's return, or none at all.
  assert.deepEqual(readOAuthReturn({ type: "success", url: `${callback}?userId=u&secret=x&state=other` }, { state, callback }), { issue: "googleFailed" });
  assert.deepEqual(readOAuthReturn({ type: "success", url: `${callback}?userId=u&secret=x` }, { state, callback }), { issue: "googleFailed" });
  assert.deepEqual(readOAuthReturn({ type: "success", url: "bakoor://?userId=u&secret=x&state=s1x9" }, { state, callback }), { issue: "googleFailed" });
  assert.deepEqual(readOAuthReturn({ type: "success", url: `${callback}?error=${encodeURIComponent("user_already_exists")}` }, { state, callback }), { issue: "googleEmailHasPassword" });
  assert.deepEqual(readOAuthReturn({ type: "success", url: `${callback}?error=access_denied&state=${state}` }, { state, callback }), { issue: "googleCancelled" });
  assert.equal(googleIssueFor("project_provider_disabled"), "googleUnavailable");
  assert.equal(googleIssueFor("something odd"), "googleFailed");
});
