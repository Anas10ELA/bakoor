// `pnpm test:live` (AUDIT.md batch 6, tests): runs browser suites against the
// published site. Only suites that use the demo or answer every account call
// themselves (tests/appwriteMock.mjs fakes Appwrite inside the test browser)
// are listed, so nothing signs in and nothing is written to a real account.
// Since Base44 was dropped (2026-12-13) there is no badge to hide, so the
// suites run as they are, with TEST_URL set to the site.
// Usage: node tests/run-live-suites.mjs [part-of-name …]   (LIVE_URL overrides the site)
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const LIVE_SUITES = ["batch1", "batch2", "batch3", "batch4", "batch5", "batch6", "batch7", "bookAcrossPrayer", "googleSignIn", "authNavLayout", "launchBatch1", "launchBatch2", "launchBatch3", "competitiveC1", "feedback"];
const LIVE_URL = process.env.LIVE_URL || "https://6b16e555003b8d554288.appwrite.network";

// A suite may run on the published site when it never reaches the real
// account: it either fakes Appwrite for every context it signs in, or never
// signs in at all. Google's sign-in is stopped before it leaves the page.
export function liveSafe(source) {
  if (/base44\.app|base44_access_token/.test(source)) return false;
  const signsIn = /mockAppwrite\(|signInPage\(|bakoor-session-v1/.test(source);
  const reachesGoogle = /oauth2\/google/.test(source);
  if (reachesGoogle && !/context\.route\(GOOGLE_TRIP/.test(source)) return false;
  return !signsIn || /from "\.\/appwriteMock\.mjs"/.test(source);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = path.dirname(fileURLToPath(import.meta.url));
  const only = process.argv.slice(2);
  const suites = LIVE_SUITES.filter((name) => !only.length || only.some((part) => name.includes(part)));
  const failed = [];
  for (const name of suites) {
    const file = path.join(folder, `${name}.browser.mjs`);
    if (!liveSafe(readFileSync(file, "utf8"))) { failed.push(name); console.log(`FAIL ${name}: could reach a real account; not run`); continue; }
    const started = Date.now();
    const result = spawnSync(process.execPath, [file], { encoding: "utf8", env: { ...process.env, TEST_URL: LIVE_URL } });
    const ok = result.status === 0;
    console.log(`${ok ? "ok  " : "FAIL"} ${name} (${Math.round((Date.now() - started) / 1000)} s)`);
    if (!ok) { failed.push(name); console.log(`${result.stdout || ""}${result.stderr || ""}`.split("\n").slice(-15).join("\n")); }
  }
  console.log(`${suites.length - failed.length}/${suites.length} live suites passed on ${LIVE_URL}`);
  process.exit(failed.length ? 1 : 0);
}
