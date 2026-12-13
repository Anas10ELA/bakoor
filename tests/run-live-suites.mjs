// `pnpm test:live` (AUDIT.md batch 6, tests): runs browser suites against the
// published site. Only suites that use the demo or answer every account call
// themselves are listed, so nothing signs in and nothing is written to a real
// account. Each suite runs from a temporary copy that hides the Base44 badge in
// the test browser only (it covers the bottom of the screen; A-05).
// Usage: node tests/run-live-suites.mjs [part-of-name …]   (LIVE_URL overrides the site)
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const LIVE_SUITES = ["batch1", "batch2", "batch3", "batch4", "batch5", "batch6", "batch7", "bookAcrossPrayer", "googleSignIn", "authNavLayout", "launchBatch1", "launchBatch2", "launchBatch3", "competitiveC1", "feedback"];
const LIVE_URL = process.env.LIVE_URL || "https://6b16e555003b8d554288.appwrite.network";
const HIDE_BADGE = 'await __CTX__.addInitScript(() => { const hide = () => { const style = document.createElement("style"); style.textContent = "#base44-edit-badge{display:none!important}"; document.documentElement.appendChild(style); }; if (document.documentElement) hide(); else document.addEventListener("DOMContentLoaded", hide); });';

// The copy: relative imports point back at the repository, and the badge is
// hidden in every browser context before its first route.
export function liveCopy(source, testsUrl) {
  const base = new URL("../", testsUrl).href;
  let code = source
    .replace(/from "\.\/([^"]+)"/g, (_, file) => `from "${new URL(file, testsUrl).href}"`)
    .replace(/from "\.\.\/([^"]+)"/g, (_, file) => `from "${new URL(file, base).href}"`);
  let injected = 0;
  code = code.replace(/^(\s*)await (\w+)\.route\("https:\/\/api\.aladhan\.com\/\*\*"/gm, (line, indent, ctx) => { injected += 1; return `${indent}${HIDE_BADGE.replace("__CTX__", ctx)}\n${line}`; });
  return { code, injected };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const testsUrl = pathToFileURL(`${path.dirname(fileURLToPath(import.meta.url))}/`);
  const only = process.argv.slice(2);
  const suites = LIVE_SUITES.filter((name) => !only.length || only.some((part) => name.includes(part)));
  const folder = mkdtempSync(path.join(tmpdir(), "bakoor-live-"));
  const failed = [];
  // «المتابعة عبر Google» is still switched on in Base44 (no browser, no sign-in).
  const google = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/check-google-sign-in.mjs", testsUrl)), LIVE_URL], { encoding: "utf8" });
  process.stdout.write(google.stdout || google.stderr || "");
  if (google.status !== 0) failed.push("google-sign-in");
  try {
    for (const name of suites) {
      const { code, injected } = liveCopy(readFileSync(new URL(`${name}.browser.mjs`, testsUrl), "utf8"), testsUrl.href);
      if (!injected) { failed.push(name); console.log(`FAIL ${name}: no browser context to hide the badge in`); continue; }
      const file = path.join(folder, `${name}.live.mjs`);
      writeFileSync(file, code);
      const started = Date.now();
      const result = spawnSync(process.execPath, [file], { encoding: "utf8", env: { ...process.env, TEST_URL: LIVE_URL } });
      const ok = result.status === 0;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} (${Math.round((Date.now() - started) / 1000)} s)`);
      if (!ok) { failed.push(name); console.log(`${result.stdout || ""}${result.stderr || ""}`.split("\n").slice(-15).join("\n")); }
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  console.log(`${suites.length - failed.length}/${suites.length} live suites passed on ${LIVE_URL}`);
  process.exit(failed.length ? 1 : 0);
}
