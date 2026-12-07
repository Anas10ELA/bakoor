// `pnpm deploy:site -- --yes --label batch6` (AUDIT.md batch 6, operations):
// one command for what each release did by hand, in this order —
//   1. the working tree is committed (what goes live is a commit);
//   2. every unit test passes;
//   3. build;
//   4. a copy of the build in ../_backups/bakoor-app-dist-<label>-live-<date>;
//   5. `base44 site deploy` (the site only: entities are never pushed here);
//   6. git tag live-<date>-<label> on that commit.
// It deploys only with --yes, which is given only after the owner approves
// that release (CLAUDE.md). --dry-run does 1–4 and stops.
//
// `--target appwrite` (docs/website-move-plan.md, W3) builds the Appwrite
// version (`--mode appwrite`) and uploads that build to Appwrite Sites
// (appwrite.config.json: the site `bakoor-web`, static, nothing built
// there), with the Appwrite CLI signed in by the owner (`appwrite login`).
// Until the switch day (W4) it is not the published site: its tag is
// appwrite-<date>-<label>, its backup …-appwrite-<date>.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ""; };
const label = value("--label");
const dryRun = flag("--dry-run");
const target = value("--target") || "base44";
const fail = (message) => { console.error(`deploy: ${message}`); process.exit(1); };

if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(label)) fail("give a short --label, e.g. --label batch6");
if (!dryRun && !flag("--yes")) fail("deploying needs --yes (only after the owner approves this release), or use --dry-run");
if (!["base44", "appwrite"].includes(target)) fail("--target is base44 (the default) or appwrite");

const run = (command, commandArgs, options = {}) => {
  const result = spawnSync(command, commandArgs, { cwd: root, stdio: options.capture ? "pipe" : "inherit", encoding: "utf8", shell: false });
  if (result.status !== 0) fail(`${command} ${commandArgs.join(" ")} failed`);
  return (result.stdout || "").trim();
};
// The Appwrite CLI is an npm command (a .cmd on Windows), so it goes through
// the shell as one line; its words are fixed here, never taken from the input.
const appwrite = (commandArgs, options = {}) => {
  if (commandArgs.some((word) => !/^[a-z0-9-]+$/.test(word))) fail("appwrite: unexpected argument");
  const result = spawnSync(`appwrite ${commandArgs.join(" ")}`, { cwd: root, stdio: options.capture ? "pipe" : "inherit", encoding: "utf8", shell: true });
  if (result.status !== 0) fail(options.failure || `appwrite ${commandArgs.join(" ")} failed`);
};

const dirty = run("git", ["status", "--porcelain"], { capture: true });
if (dirty) fail(`commit first; uncommitted:\n${dirty}`);
const commit = run("git", ["rev-parse", "--short", "HEAD"], { capture: true });
const today = new Date();
const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
const stage = target === "appwrite" ? "appwrite" : "live";
const tag = `${stage}-${stamp}-${label}`;
if (run("git", ["tag", "--list", tag], { capture: true })) fail(`tag ${tag} already exists`);
const backup = path.resolve(root, "..", "_backups", `bakoor-app-dist-${label}-${stage}-${stamp.replaceAll("-", "")}`);
if (existsSync(backup)) fail(`backup ${backup} already exists`);

if (target === "appwrite" && !dryRun) appwrite(["whoami"], { capture: true, failure: "the Appwrite CLI is not signed in: the owner runs `appwrite login` once" });

console.log(`deploy: ${commit} as ${tag}${dryRun ? " (dry run)" : ""}`);
run(process.execPath, ["--test", "tests/*.test.mjs"]);
run(process.execPath, ["node_modules/vite/bin/vite.js", "build", ...(target === "appwrite" ? ["--mode", "appwrite"] : [])]);
// Which commit Appwrite serves, at a .well-known address: it also shows
// whether the host serves that folder (assetlinks.json needs it, W5).
if (target === "appwrite") {
  mkdirSync(path.join(root, "dist", ".well-known"), { recursive: true });
  writeFileSync(path.join(root, "dist", ".well-known", "bakoor-build.txt"), `${commit}
`);
}
cpSync(path.join(root, "dist"), backup, { recursive: true });
console.log(`deploy: build copied to ${backup}`);
if (dryRun) { console.log("deploy: dry run, nothing deployed or tagged"); process.exit(0); }
if (target === "base44") run(process.execPath, ["node_modules/base44/bin/run.js", "site", "deploy", "-y"]);
else appwrite(["push", "sites", "--site-id", "bakoor-web", "--force", "--activate", "true"]);
run("git", ["tag", tag, commit]);
console.log(target === "base44" ? `deploy: live, tagged ${tag}. Next: pnpm test:live` : `deploy: on Appwrite Sites, tagged ${tag}. Not the published site until the switch (W4).`);
