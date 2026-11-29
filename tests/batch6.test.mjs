import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { LIVE_SUITES, liveCopy } from "./run-live-suites.mjs";

// AUDIT.md batch 6 (2026-11-29): A-24 Latin digits, A-26 template link after
// ?demo=1, A-15 errors stay in their part, A-17 pnpm, one deploy command, and
// the live-site suites.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const srcFiles = (dir = "src") => readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? srcFiles(`${dir}/${entry.name}`) : /\.(jsx?|mjs)$/.test(entry.name) ? [`${dir}/${entry.name}`] : []);

test("A-24: Arabic times and dates use Latin digits everywhere", () => {
  for (const file of srcFiles()) assert.doesNotMatch(read(file), /"ar-EG"/, `${file} formats with Arabic-Indic digits`);
  const time = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).format(new Date("2026-11-29T16:25:00Z"));
  assert.match(time, /16:25/);
  assert.doesNotMatch(time, /[٠-٩]/);
  assert.doesNotMatch(new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(new Date(2026, 10, 29, 12)), /[٠-٩]/);
});

test("A-26: a demo opened by its link stays a demo for the tab", () => {
  assert.match(read("src/App.jsx"), /if \(queryDemo\) \{ try \{ window\.sessionStorage\.setItem\(DEMO_SESSION_KEY, "true"\); \}/);
});

test("A-15: tabs and sheets have their own error boundary that keeps the error", () => {
  const boundary = read("src/components/SectionBoundary.jsx");
  assert.match(boundary, /static getDerivedStateFromError/);
  assert.match(boundary, /componentDidCatch\(error\) \{ recordCaughtError/);
  assert.match(boundary, /props\.resetKey !== state\.key/);
  const dashboard = read("src/components/Dashboard.jsx");
  assert.match(dashboard, /<SectionBoundary language=\{language\} resetKey=\{workspaceView\}/);
  assert.match(dashboard, /<SectionBoundary sheet language=\{language\}/);
  const habits = read("src/components/HabitsView.jsx");
  assert.equal((habits.match(/<SectionBoundary /g) || []).length, 2);
  for (const key of ["sectionErrorTitle", "sectionErrorBody", "sectionErrorClose", "sectionErrorBack"]) assert.equal((read("src/lib/i18n.js").match(new RegExp(`\\b${key}:`, "g")) || []).length, 2, key);
});

test("A-17: the Base44 site settings use pnpm, like the project", () => {
  const config = read("base44/config.jsonc");
  assert.match(config, /"installCommand": "pnpm install --frozen-lockfile"/);
  assert.doesNotMatch(config, /"npm (install|run)/);
});

test("operations: one deploy command, which refuses without a label or the owner's --yes", () => {
  const scripts = JSON.parse(read("package.json")).scripts;
  assert.equal(scripts["deploy:site"], "node scripts/deploy.mjs");
  assert.equal(scripts["test:live"], "node tests/run-live-suites.mjs");
  const deploy = (...args) => spawnSync(process.execPath, ["scripts/deploy.mjs", ...args], { cwd: new URL("..", import.meta.url), encoding: "utf8" });
  const noLabel = deploy();
  assert.equal(noLabel.status, 1);
  assert.match(noLabel.stderr, /--label/);
  const noYes = deploy("--label", "batch6");
  assert.equal(noYes.status, 1);
  assert.match(noYes.stderr, /--yes/);
  const code = read("scripts/deploy.mjs");
  const order = ["git\", [\"status\", \"--porcelain\"]", "\"--test\", \"tests/*.test.mjs\"", "vite.js\", \"build\"", "cpSync(", "\"site\", \"deploy\", \"-y\"", "[\"tag\", tag, commit]"].map((part) => code.indexOf(part));
  assert.ok(order.every((at) => at > 0), String(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order, "commit check, tests, build, backup, deploy, tag — in that order");
  assert.doesNotMatch(code, /entities", "push"/, "the deploy command never pushes entities");
});

test("tests: the live suites run from copies that hide the badge and import from the repository", () => {
  const testsUrl = new URL("./", import.meta.url).href;
  for (const name of LIVE_SUITES) {
    const { code, injected } = liveCopy(read(`tests/${name}.browser.mjs`), testsUrl);
    assert.ok(injected >= 1, name);
    assert.match(code, /#base44-edit-badge\{display:none!important\}/, name);
    assert.doesNotMatch(code, /from "\.\.?\//, `${name}: a relative import left`);
    assert.doesNotMatch(code, /base44_access_token", "(?!fake-)/, `${name}: no real session`);
  }
});
