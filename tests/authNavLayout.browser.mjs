import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";
import { blueprintUrl } from "../src/lib/blueprint.js";
import { STARTER_AUTHOR, STARTER_TEMPLATES } from "../src/lib/starterTemplates.js";

// The owner's three UI edits (2026-11-30), at 360×800, 390×844 and 430×932:
// 1. one «أو» on the sign-in screen, «استكشف» a text button, 16–24px apart;
// 2. in an app's own browser (Instagram) the copy action is inside the
//    message card, copies origin + path only, says «تم النسخ» for 2 s, and
//    the tapped button does not move;
// 3. the bottom bar sits above the Base44 badge (fixed, bottom 16, 40×209 at
//    the right — taken as geometry, so it holds whether or not the badge is
//    drawn), all four items whole, no sideways scroll, nothing under the bar.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101";
const BADGE = { bottom: 16, height: 40, width: 209, right: 16 };

try {
  for (const [width, height] of [[360, 800], [390, 844], [430, 932]]) {
    const size = `${width}×${height}`;
    // 1. Sign-in screen.
    {
      const context = await browser.newContext({ viewport: { width, height }, locale: "ar", isMobile: true, hasTouch: true });
      await context.route("https://api.aladhan.com/**", (route) => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(baseUrl);
      await page.locator(".auth-form").waitFor();
      const layout = await page.evaluate(() => {
        const form = document.querySelector(".auth-form");
        const box = (selector) => form.querySelector(selector).getBoundingClientRect();
        const demo = getComputedStyle(form.querySelector(".auth-demo-link"));
        return {
          dividers: form.querySelectorAll(".demo-divider").length,
          order: [...form.querySelectorAll(".auth-submit, .demo-divider, .google-button, .auth-switch, .auth-demo-link")].map((el) => ["auth-submit", "demo-divider", "google-button", "auth-switch", "auth-demo-link"].find((name) => el.classList.contains(name))),
          gaps: [box(".auth-or").top - box(".auth-submit").bottom, box(".google-button").top - box(".auth-or").bottom, box(".auth-switch").top - box(".google-button").bottom, box(".auth-demo-link").top - box(".auth-switch").bottom],
          demo: { border: demo.borderTopWidth, background: demo.backgroundColor },
          sideways: document.documentElement.scrollWidth > innerWidth,
        };
      });
      assert.equal(layout.dividers, 1, `${size}: one «أو»`);
      assert.deepEqual(layout.order, ["auth-submit", "demo-divider", "google-button", "auth-switch", "auth-demo-link"], size);
      assert.ok(layout.gaps.every((gap) => gap >= 15.5 && gap <= 24.5), `${size}: gaps ${layout.gaps.map(Math.round)}`);
      assert.deepEqual(layout.demo, { border: "0px", background: "rgba(0, 0, 0, 0)" }, `${size}: «استكشف» has no box`);
      assert.equal(layout.sideways, false);
      await context.close();
    }

    // 2. Instagram's own browser.
    {
      const context = await browser.newContext({ viewport: { width, height }, locale: "ar", isMobile: true, hasTouch: true, userAgent: INSTAGRAM, permissions: ["clipboard-read", "clipboard-write"] });
      await context.route("https://api.aladhan.com/**", (route) => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(`${baseUrl}/?utm_source=ig&analytics-enable=false`);
      await page.locator(".auth-form").waitFor();
      const before = await page.locator(".google-button").boundingBox();
      await page.locator(".google-button").click();
      const card = page.locator(".google-message");
      await card.waitFor();
      const after = await page.locator(".google-button").boundingBox();
      assert.ok(Math.abs(after.y - before.y) <= 8, `${size}: the tapped button moved ${after.y - before.y}px`);
      assert.equal(await card.getAttribute("role"), "alert");
      const action = card.locator(".form-message-action");
      assert.equal(await action.getAttribute("aria-live"), "polite");
      assert.equal(await page.locator("button").filter({ hasText: /انسخ|تم النسخ/ }).count(), 1, "no error action outside its card");
      await action.click();
      await page.waitForFunction(() => document.querySelector(".google-message .form-message-action")?.innerText.trim() === "تم النسخ");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), new URL(baseUrl).origin + "/", "origin + path, no tracking parameters");
      await page.waitForFunction(() => document.querySelector(".google-message .form-message-action")?.innerText.trim() !== "تم النسخ", null, { timeout: 4000 });
      await context.close();
    }

    // 3. The bar above the badge, on every tab.
    {
      const context = await browser.newContext({ viewport: { width, height }, locale: "ar", timezoneId: "Africa/Cairo", isMobile: true, hasTouch: true });
      await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.clock.install({ time: new Date("2026-11-30T09:00:00+02:00") });
      await page.goto(`${baseUrl}/?demo=1`);
      await page.locator("nav.workspace-nav").waitFor();
      const tab = async (view) => { await page.locator(`nav.workspace-nav [data-view="${view}"]`).dispatchEvent("click"); await page.waitForTimeout(700); };
      const check = (screen) => page.evaluate(({ screen, badge }) => {
        const top = innerHeight - badge.bottom - badge.height;
        const area = { left: innerWidth - badge.right - badge.width, right: innerWidth - badge.right, top, bottom: innerHeight - badge.bottom };
        const nav = document.querySelector("nav.workspace-nav").getBoundingClientRect();
        const items = [...document.querySelectorAll("nav.workspace-nav button")].map((el) => el.getBoundingClientRect());
        // Controls that stay put (fixed or sticky, or inside such a bar): page
        // content scrolls past under the badge and can be scrolled clear of it.
        const pinned = (el) => { for (let node = el; node && node !== document.body; node = node.parentElement) { if (["fixed", "sticky"].includes(getComputedStyle(node).position)) return true; } return false; };
        const tappable = [...document.querySelectorAll(".planner-app button, .planner-app a[href], .planner-app [role=tab]")].filter((el) => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || !pinned(el)) return false;
          return r.right > area.left && r.left < area.right && r.bottom > area.top && r.top < area.bottom;
        }).map((el) => el.innerText.trim().slice(0, 16) || el.getAttribute("aria-label"));
        window.scrollTo(0, document.documentElement.scrollHeight);
        // Lists that scroll on their own (the timeline) are scrolled to their end too.
        document.querySelectorAll(".planner-app *").forEach((el) => { if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight; });
        const leaves = [...document.querySelectorAll(".planner-app *")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.top < innerHeight && el.children.length === 0 && !el.closest("nav, .workspace-nav, .live-add-fab, .planner-toast, .wizard-plan-actions, details:not([open])") && getComputedStyle(el).position !== "fixed";
        });
        const lastBottom = Math.max(...leaves.map((el) => el.getBoundingClientRect().bottom));
        return {
          screen,
          navAboveBadge: nav.bottom <= area.top + 0.5,
          itemsWhole: items.length === 4 && items.every((r) => r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5),
          underBadge: tappable,
          sideways: document.documentElement.scrollWidth > innerWidth,
          lastVisible: lastBottom <= nav.top + 1,
        };
      }, { screen, badge: BADGE });
      const results = [];
      await tab("now"); results.push(await check("now"));
      await tab("planner"); results.push(await check("prepare"));
      await page.locator(".prepare-actions .planner-primary").click(); await page.locator(".timeline-block").first().waitFor(); results.push(await check("proposal"));
      await page.locator(".wizard-plan-actions .planner-primary").click(); await page.waitForTimeout(1500);
      await tab("planner"); results.push(await check("live-day"));
      await tab("habits"); results.push(await check("habits"));
      await tab("settings"); results.push(await check("account"));
      // A-05's own harm: «أضف إلى يومي» in a friend's template, once the sheet is scrolled to its end.
      const friday = STARTER_TEMPLATES.find((template) => template.id === "friday");
      await page.goto(blueprintUrl(baseUrl, { name: friday.name, author: STARTER_AUTHOR, day: friday.day, items: friday.items }));
      await page.locator(".blueprint-fork").waitFor();
      await page.waitForTimeout(800);
      const add = await page.evaluate((badge) => {
        document.querySelectorAll(".gap-sheet-layer, .gap-sheet").forEach((el) => { el.scrollTop = el.scrollHeight; });
        const button = [...document.querySelectorAll(".blueprint-fork button")].filter((el) => /أضف إلى يومي/.test(el.innerText)).at(-1);
        const r = button.getBoundingClientRect();
        return { bottom: r.bottom, badgeTop: innerHeight - badge.bottom - badge.height };
      }, BADGE);
      assert.ok(add.bottom <= add.badgeTop + 0.5, `${size}: «أضف إلى يومي» ends at ${Math.round(add.bottom)}, the badge starts at ${add.badgeTop}`);
      for (const result of results) {
        assert.ok(result.navAboveBadge, `${size} ${result.screen}: the bar reaches into the badge's place`);
        assert.ok(result.itemsWhole, `${size} ${result.screen}: a bar item is cut`);
        assert.deepEqual(result.underBadge, [], `${size} ${result.screen}: under the badge`);
        assert.equal(result.sideways, false, `${size} ${result.screen}: sideways scroll`);
        assert.ok(result.lastVisible, `${size} ${result.screen}: the last content is under the bar`);
      }
      await context.close();
    }
  }
  console.log("PASS authNavLayout at 360, 390 and 430: one «أو» and a box-less «استكشف» 16–24px apart; Instagram's message holds its copy action (origin + path, «تم النسخ» for 2 s) and the tapped button does not move; the bar sits above the badge on six screens, whole, with nothing under the badge and the last content above the bar");
} finally {
  await browser.close();
}
