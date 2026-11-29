import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";

// AUDIT.md batch 3 (2026-11-29): on every screen, every visible control has a
// touch area of at least 44 px — measured with its ::before/::after extension,
// the way a finger meets it — and a name a screen reader can read (A-21, A-23).
// Exempt: the free-time pills (40 px tall, full width, inside the timeline's
// measured geometry; AA 2.5.8 needs 24) — recorded in AUDIT.md.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";

const audit = (page, screen) => page.evaluate((screen) => {
  const extension = (el) => {
    let grow = { top: 0, right: 0, bottom: 0, left: 0 };
    for (const pseudo of ["::before", "::after"]) {
      const style = getComputedStyle(el, pseudo);
      if (style.content === "none" || style.position !== "absolute") continue;
      for (const side of ["top", "right", "bottom", "left"]) {
        const value = parseFloat(style[side]);
        if (Number.isFinite(value) && value < 0) grow[side] = Math.max(grow[side], -value);
      }
    }
    return grow;
  };
  const named = (el) => Boolean((el.getAttribute("aria-label") || el.getAttribute("title") || el.innerText || el.closest("label")?.innerText || "").trim());
  const small = [];
  const unnamed = [];
  for (const el of document.querySelectorAll("main button, main a[href], main input[type=checkbox], nav button, [role=switch], [role=tab]")) {
    if (!el.offsetParent || el.closest("details:not([open])") || el.classList.contains("gap-pill")) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // A checkbox inside a label is touched through the label.
    const target = el.matches("input[type=checkbox]") && el.closest("label") ? el.closest("label") : el;
    const r = target.getBoundingClientRect();
    const g = extension(target);
    const w = r.width + g.left + g.right;
    const h = r.height + g.top + g.bottom;
    if (Math.min(w, h) < 44) small.push(`${screen}: ${target.tagName.toLowerCase()}.${String(target.className).trim().split(/\s+/).slice(0, 2).join(".")} ${Math.round(w)}x${Math.round(h)}`);
    if (!named(el)) unnamed.push(`${screen}: ${el.outerHTML.slice(0, 90)}`);
  }
  return { small, unnamed };
}, screen);

try {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  await ctx.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await ctx.addInitScript(() => {
    if (localStorage.getItem("b3-seed")) return;
    localStorage.setItem("b3-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-11-30T09:00:00+02:00") });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.locator("nav.workspace-nav").waitFor();
  const tab = async (view) => { await page.locator(`nav.workspace-nav [data-view="${view}"]`).click(); await page.waitForTimeout(700); };
  const found = { small: [], unnamed: [] };
  const collect = async (screen) => { const result = await audit(page, screen); found.small.push(...result.small); found.unnamed.push(...result.unnamed); };

  await tab("now"); await collect("now");
  await tab("planner");
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
  await page.waitForTimeout(300); await collect("prepare");
  await page.locator(".prepare-actions .planner-primary").click(); await page.locator(".timeline-block").first().waitFor(); await collect("proposal");
  await page.locator(".wizard-plan-actions .planner-primary").click(); await page.waitForTimeout(1500);
  await tab("planner"); await collect("live-day");
  await tab("habits"); await collect("habits");
  await page.locator(".habits-views button").nth(1).click(); await page.waitForTimeout(400); await collect("week");
  await tab("settings"); await collect("account");

  assert.deepEqual(found.small, [], `controls under 44 px:\n${found.small.join("\n")}`);
  assert.deepEqual(found.unnamed, [], `controls without a name:\n${found.unnamed.join("\n")}`);
  assert.deepEqual(errors, []);
  await ctx.close();
  console.log("PASS batch3: every control on now, prepare (details open), proposal, live day, habits, week and account has a ≥44 px touch area and a readable name");
} finally {
  await browser.close();
}
