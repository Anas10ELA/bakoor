import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";
import { blueprintUrl } from "../src/lib/blueprint.js";
import { STARTER_AUTHOR, STARTER_TEMPLATES } from "../src/lib/starterTemplates.js";

// AUDIT.md batch 2 (2026-11-29), as a person meets it:
// A-22 — at 01:00 «تم» on Fajr explains it is not yet time; after Fajr it counts.
// A-19 — typing «السعودية» suggests Umm al-Qura; «استخدمها» applies it.
// A-03 — a link that claims «بكور» shows «قالب بانتظارك»; Bakoor's own shows «من بكور».
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
await mkdir("test-results", { recursive: true });

async function newContext() {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  await ctx.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await ctx.addInitScript(() => {
    if (localStorage.getItem("b2-seed")) return;
    localStorage.setItem("b2-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  return ctx;
}

try {
  const errors = [];
  // A-22 and A-19 in the demo.
  {
    const ctx = await newContext();
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.install({ time: new Date("2026-11-30T01:00:00+02:00") });
    await page.goto(`${baseUrl}/?demo=1`);
    await page.locator("nav.workspace-nav").waitFor();
    await page.locator('nav.workspace-nav [data-view="planner"]').click();
    await page.locator(".prepare-actions .planner-primary").click();
    await page.locator(".timeline-block").first().waitFor();
    await page.locator(".wizard-plan-actions .planner-primary").click();
    await page.waitForTimeout(1500);
    // After approving, «الآن» opens; the live day is in «يومي».
    await page.locator('nav.workspace-nav [data-view="planner"]').click();
    await page.locator(".live-check").first().waitFor();
    const fajr = page.locator(".live-block, [class*=live-block]").filter({ hasText: "الفجر" }).locator(".live-check").first();
    await fajr.click();
    await page.waitForFunction(() => document.body.innerText.includes("لم يدخل وقت"));
    assert.equal(await fajr.getAttribute("aria-pressed"), "false", "Fajr is not counted at 01:00");
    await page.screenshot({ path: "test-results/batch2-fajr-not-yet.png" });
    await page.clock.setSystemTime(new Date("2026-11-30T05:20:00+02:00"));
    await page.waitForTimeout(1200);
    await fajr.click();
    await page.waitForFunction(() => document.body.innerText.includes("تقبّل الله"));
    assert.equal(await fajr.getAttribute("aria-pressed"), "true", "after Fajr it counts");

    await page.locator("nav.workspace-nav button.settings-open").click();
    await page.locator('section[aria-labelledby="settings-prayer"] button').first().click();
    await page.locator(".fingerprint-main").waitFor();
    assert.equal(await page.locator(".fingerprint-method-suggestion").count(), 0, "no suggestion for the country already set");
    await page.getByLabel("الدولة").fill("السعودية");
    await page.locator(".fingerprint-method-suggestion").waitFor();
    assert.match(await page.locator(".fingerprint-method-suggestion").innerText(), /أم القرى/);
    await page.locator(".fingerprint-method-suggestion button").click();
    assert.equal(await page.getByLabel("طريقة حساب الصلاة").inputValue(), "4");
    assert.equal(await page.locator(".fingerprint-method-suggestion").count(), 0);
    await page.screenshot({ path: "test-results/batch2-method.png" });
    await ctx.close();
  }
  // A-03: a fake «بكور» link and the real one.
  const fake = blueprintUrl(baseUrl, { name: "ورد مزيّف", author: "بكور", items: [{ title: "زر الرابط: example.invalid", minutes: 10, anchor: "after_fajr", category: "worship", minimum: 5 }] });
  const friday = STARTER_TEMPLATES.find((template) => template.id === "friday");
  const real = blueprintUrl(baseUrl, { name: friday.name, author: STARTER_AUTHOR, day: friday.day, items: friday.items });
  for (const [link, expected, label] of [[fake, /^قالب بانتظارك$/, "fake"], [real, /قالب من بكور بانتظارك/, "official"]]) {
    const ctx = await newContext();
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(link);
    await page.locator(".auth-blueprint").waitFor();
    assert.match((await page.locator(".auth-blueprint small").innerText()).trim(), expected, label);
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS batch2: Fajr not counted before its time and counted after; «السعودية» suggests Umm al-Qura and applies it on request; a fake «بكور» link shows no maker, Bakoor's own does");
} finally {
  await browser.close();
}
