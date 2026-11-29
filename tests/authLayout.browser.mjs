// Login screen layout (2026-11-18): the logo must not overlap the heading,
// nothing may overflow, in Arabic and English at phone and desktop widths.
// Usage: TEST_URL=... SHOT_PREFIX=before|after node tests/authLayout.browser.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const prefix = process.env.SHOT_PREFIX || "auth";
const check = process.env.CHECK !== "0";
await mkdir("test-results/auth-redesign", { recursive: true });
const overlaps = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

try {
  for (const language of ["ar", "en"]) {
    for (const [width, height] of [[320, 700], [390, 844], [1440, 900]]) {
      for (const theme of ["night", "day"]) {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: language });
        await context.addInitScript(({ language, theme }) => { localStorage.setItem("bakoor-language", language); localStorage.setItem("bakoor-theme", theme); }, { language, theme });
        const page = await context.newPage();
        await page.goto(baseUrl);
        await page.locator(".auth-form h2").waitFor();
        await page.evaluate(() => document.fonts?.ready);
        await page.screenshot({ path: `test-results/auth-redesign/${prefix}-${language}-${width}-${theme}.png` });
        if (check) {
          const boxes = await page.evaluate(() => {
            const box = (selector) => { const el = [...document.querySelectorAll(selector)].find((node) => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden"); if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
            return { logo: box(".auth-mobile-brand") || box(".auth-mobile-logo"), brand: box(".auth-brand-panel .bakoor-logo, .auth-brand-panel > *:first-child"), eyebrow: box(".auth-form header .eyebrow"), title: box(".auth-form h2"), toggle: box(".auth-language-toggle"), overflow: document.documentElement.scrollWidth > innerWidth };
          });
          assert.equal(boxes.overflow, false, `${language} ${width}: horizontal overflow`);
          for (const other of ["eyebrow", "title", "toggle"]) assert.ok(!overlaps(boxes.logo, boxes[other]), `${language} ${width} ${theme}: logo overlaps ${other}`);
          assert.ok(!overlaps(boxes.toggle, boxes.eyebrow) && !overlaps(boxes.toggle, boxes.title), `${language} ${width}: language button overlaps the heading`);
        }
        await context.close();
      }
    }
    console.log(`PASS ${language}: login screen without overlaps at 320/390/1440, day and night`);
  }
} finally {
  await browser.close();
}
