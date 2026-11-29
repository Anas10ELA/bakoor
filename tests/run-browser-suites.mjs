// `pnpm test:browser` (AUDIT.md A-12): runs every tests/*.browser.mjs one
// after another against TEST_URL (default http://127.0.0.1:5173 — start the
// dev or preview server first) and fails if any fails. PLAYWRIGHT_MODULE and
// BROWSER_CHANNEL are passed through to each suite.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const folder = fileURLToPath(new URL(".", import.meta.url));
const only = process.argv.slice(2);
const suites = readdirSync(folder).filter((name) => name.endsWith(".browser.mjs")).filter((name) => !only.length || only.some((part) => name.includes(part))).sort();
const failed = [];
for (const name of suites) {
  const started = Date.now();
  const run = spawnSync(process.execPath, [`${folder}${name}`], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", env: process.env });
  const ok = run.status === 0;
  console.log(`${ok ? "ok  " : "FAIL"} ${name} (${Math.round((Date.now() - started) / 1000)} s)`);
  if (!ok) { failed.push(name); console.log(`${run.stdout || ""}${run.stderr || ""}`.split("\n").slice(-15).join("\n")); }
}
console.log(`${suites.length - failed.length}/${suites.length} browser suites passed`);
process.exit(failed.length ? 1 : 0);
