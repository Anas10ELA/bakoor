import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freeUntilNextPrayer, getPrayerWindow } from "../src/lib/nowView.js";
import { CSP, CSP_DIRECTIVES, cspMeta } from "../src/lib/csp.js";

// AUDIT.md batch 7 (2026-11-30): A-20 free time until the next prayer in
// «الآن»; A-16 the site's Content-Security-Policy; A-29 the privacy page names
// Base44's referrer cookie.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const timings = { Fajr: "05:00", Dhuhr: "12:00", Asr: "15:00", Maghrib: "17:00", Isha: "18:30" };

test("A-20: free minutes from now to the next prayer, overlapping blocks counted once", () => {
  const minute = 15 * 60 + 30;
  const window = getPrayerWindow(timings, minute);
  const schedule = [
    { id: "prayer-Asr", kind: "prayer", start: 900, end: 915 },
    { id: "a", kind: "task", start: 930, end: 960 }, // 15:30–16:00
    { id: "b", kind: "task", start: 945, end: 975 }, // overlaps a: busy until 16:15
    { id: "c", kind: "task", start: 1010, end: 1040 }, // runs past Maghrib: counts until 17:00
    { id: "prayer-Maghrib", kind: "prayer", start: 1020, end: 1035 },
  ];
  // 15:30 → 17:00 is 90 min; busy 15:30–16:15 (45) and 16:50–17:00 (10).
  assert.deepEqual(freeUntilNextPrayer(schedule, minute, window), { prayer: "Maghrib", minutes: 35 });
  assert.deepEqual(freeUntilNextPrayer([], minute, window), { prayer: "Maghrib", minutes: 90 });
  assert.deepEqual(freeUntilNextPrayer([{ id: "x", start: 900, end: 1020 }], minute, window), { prayer: "Maghrib", minutes: 0 });
  assert.equal(freeUntilNextPrayer([], 19 * 60, getPrayerWindow(timings, 19 * 60)), null, "after Isha: no next prayer today");
  assert.equal(freeUntilNextPrayer([], NaN, window), null);
  assert.equal(freeUntilNextPrayer([{ id: "t", start: 545, end: 665 }], 540.5, getPrayerWindow(timings, 540.5)).minutes, 60, "09:00:30 with 2 h booked before 12:00 reads «60 د», not 59");
  const now = read("src/components/NowView.jsx");
  assert.match(now, /free=\{isCurrentPlan \? freeUntilNextPrayer\(schedule, minute, state\.window\) : null\}/, "only for today's approved plan");
  assert.match(now, /free\.minutes >= 5 \? t\(language, "nowFreeUntil"/);
});

test("A-16: the CSP keeps scripts and connections to Bakoor, Base44 and the prayer times", () => {
  assert.deepEqual(CSP_DIRECTIVES["object-src"], ["'none'"]);
  assert.deepEqual(CSP_DIRECTIVES["base-uri"], ["'self'"]);
  assert.deepEqual(CSP_DIRECTIVES["default-src"], ["'self'"]);
  for (const name of ["script-src", "connect-src", "img-src", "frame-src", "form-action"]) {
    for (const source of CSP_DIRECTIVES[name]) assert.match(source, /^('self'|'unsafe-inline'|'none'|data:|blob:|https:\/\/(\*\.)?base44\.(app|com)|wss:\/\/(\*\.)?base44\.(app|com)|https:\/\/api\.aladhan\.com)$/, `${name}: ${source}`);
  }
  assert.ok(CSP_DIRECTIVES["connect-src"].includes("https://api.aladhan.com"));
  assert.doesNotMatch(CSP, /unsafe-eval|\*(?!\.)|https:(?!\/\/)/, "no eval, no wildcard host, no bare scheme");
  assert.equal(cspMeta(), `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
  const config = read("vite.config.js");
  assert.match(config, /apply: 'build'/, "build only: the dev server's live reload is not blocked");
  assert.match(config, /plugins: \[react\(\), contentSecurityPolicy\]/);
  assert.ok(config.includes('html.replace(/<meta charset="UTF-8" \\/>/'), "placed right after <meta charset>");
});

test("A-29: the privacy page names Base44's referrer cookie, in both languages, dated", () => {
  const page = read("public/privacy.html");
  assert.match(page, /ملف تعريف \(cookie\) يذكر الموقع الذي جئت منه/);
  assert.match(page, /لمدة 30 يوماً/);
  assert.match(page, /keeps a cookie in your browser naming the site you came to Bakoor from/);
  assert.equal((page.match(/Global Privacy Control/g) || []).length, 2);
  // The page is dated; later batches move the date (launch batch 1 pins the current one).
  assert.match(page, /آخر تحديث: \d{1,2} \S+ 20\d\d/);
  assert.match(page, /Last updated: \d{1,2} [A-Z][a-z]+ 20\d\d/);
});
