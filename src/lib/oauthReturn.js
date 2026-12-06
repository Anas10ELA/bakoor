// «المتابعة عبر Google» in the phone app (letter P), with Appwrite's OAuth2
// token flow, the official one for React Native: Appwrite's sign-in page
// opens in the phone's secure browser (a custom tab, not a web view, which
// Google refuses), then comes back to appwrite-callback-<project>:// with
// `userId` and `secret`, which the app turns into a session. `state` is a
// random value the app keeps: a return without it is not this sign-in.
// No browser API here: the app's engine may lack URL/URLSearchParams.

export function oauthCallback(projectId) {
  return `appwrite-callback-${projectId}://`;
}

// 32 characters from [a-z0-9]; `random` is injectable for tests.
export function newOAuthState(random = Math.random) {
  let state = "";
  while (state.length < 32) state += Math.floor(random() * 36).toString(36);
  return state;
}

function queryOf(url) {
  const text = String(url || "");
  const start = text.indexOf("?");
  if (start < 0) return {};
  const end = text.indexOf("#", start);
  return Object.fromEntries(text.slice(start + 1, end < 0 ? undefined : end).split("&").filter(Boolean).map((pair) => {
    const at = pair.indexOf("=");
    const decode = (value) => { try { return decodeURIComponent(value.replace(/\+/g, " ")); } catch { return value; } };
    return at < 0 ? [decode(pair), ""] : [decode(pair.slice(0, at)), decode(pair.slice(at + 1))];
  }));
}

// The website's reading of an error, as an i18n key (googleSignIn.js).
export function googleIssueFor(text) {
  const value = String(text || "");
  if (/access_denied|cancel/i.test(value)) return "googleCancelled";
  if (/already|exist|registered|password/i.test(value)) return "googleEmailHasPassword";
  if (/disabled|not.?enabled|provider|unsupported/i.test(value)) return "googleUnavailable";
  return "googleFailed";
}

// The secure browser's result ({ type, url }) → { userId, secret } or
// { issue } (an i18n key).
export function readOAuthReturn(result, { state, callback }) {
  if (!result || result.type === "cancel" || result.type === "dismiss") return { issue: "googleCancelled" };
  if (result.type !== "success" || !String(result.url || "").startsWith(callback)) return { issue: "googleFailed" };
  const query = queryOf(result.url);
  if (query.error || query.error_description) return { issue: googleIssueFor(`${query.error || ""} ${query.error_description || ""}`) };
  if (!state || query.state !== state) return { issue: "googleFailed" };
  if (!query.userId || !query.secret) return { issue: "googleFailed" };
  return { userId: query.userId, secret: query.secret };
}
