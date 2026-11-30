// Is «المتابعة عبر Google» switched on for Bakoor in Base44, and does it ask
// Google for nothing beyond "openid email profile"? Follows the redirects the
// button starts (no browser, no sign-in) and stops at Google's door.
// Usage: node scripts/check-google-sign-in.mjs [site]   (run by `pnpm test:live`)
const site = process.argv[2] || process.env.LIVE_URL || "https://bakoor-42e34f57.base44.app";
const APP_ID = "6a578ee7ef5ff0c842e34f57";

export async function checkGoogleSignIn(origin = site, fetchImpl = fetch) {
  let url = `${origin}/api/apps/auth/login?app_id=${APP_ID}&from_url=${encodeURIComponent(`${origin}/`)}`;
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await fetchImpl(url, { redirect: "manual" });
    const location = response.headers.get("location");
    if (!location) return { ok: false, reason: `stopped at ${new URL(url).host} with ${response.status}, not at Google` };
    const next = new URL(location, url);
    if (next.host === "accounts.google.com") {
      const scopes = (next.searchParams.get("scope") || "").split(/[\s+]+/).filter(Boolean).sort();
      const extra = scopes.filter((scope) => !["email", "openid", "profile"].includes(scope));
      return extra.length ? { ok: false, reason: `asks Google for more than openid email profile: ${extra.join(" ")}` } : { ok: true, scopes };
    }
    url = next.toString();
  }
  return { ok: false, reason: "too many redirects before Google" };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const result = await checkGoogleSignIn();
  console.log(result.ok ? `ok   Google sign-in is on for ${site} (scopes: ${result.scopes.join(" ")})` : `FAIL Google sign-in on ${site}: ${result.reason}. Turn it on in Base44 or set GOOGLE_SIGN_IN_ENABLED to false.`);
  process.exit(result.ok ? 0 : 1);
}
