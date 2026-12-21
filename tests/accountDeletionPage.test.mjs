// Google Play's "Delete account URL" (docs/play-store.md §5): the #delete
// sections of public/privacy.html. The steps quote the app's own button
// names, so a renamed button fails here before the page goes stale; the
// public contact email is a placeholder until the owner gives it, and the
// deploy script refuses to publish while it is there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { t } = await import("../src/lib/i18n.js");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("public/privacy.html");
const PLACEHOLDER = "BAKOOR_CONTACT_EMAIL";

const section = (id) => {
  const start = page.indexOf(`<h2 id="${id}">`);
  assert.ok(start > 0, `#${id} exists`);
  const end = page.indexOf("<h2", start + 4);
  return page.slice(start, end);
};

test("the deletion section exists in Arabic and English, linked from «حقوقك»", () => {
  section("delete");
  section("delete-en");
  assert.match(page, /<a href="#delete">/);
  assert.match(page, /<a href="#delete-en">/);
});

test("the in-app steps use the app's own words, in both languages", () => {
  for (const [id, language] of [["delete", "ar"], ["delete-en", "en"]]) {
    const text = section(id);
    for (const key of ["navAccount", "settingsAccount", "deleteOpen", "deleteExportFirst", "deleteUnderstood", "deleteSend"]) {
      assert.ok(text.includes(t(language, key)), `${id}: ${key} = ${t(language, key)}`);
    }
  }
});

test("both sections name the app, the way without the app, what is deleted and when", () => {
  const ar = section("delete");
  const en = section("delete-en");
  assert.match(ar, /بكور/);
  assert.match(en, /Bakoor/);
  assert.match(ar, /دون التطبيق/);
  assert.match(en, /Without the app/);
  assert.match(ar, /خلال 30 يوماً/);
  assert.match(en, /within 30 days/);
  for (const word of ["المهام", "العادات", "الإعدادات", "ملاحظاتك"]) assert.ok(ar.includes(word), word);
  for (const word of ["tasks", "habits", "settings", "feedback"]) assert.ok(en.includes(word), word);
  // The same promise as the in-app sheet.
  assert.ok(t("ar", "deleteSentBody").includes("30"));
});

test("the contact email is one placeholder, in the two sections only, and deploy refuses it", () => {
  const count = (text) => text.split(PLACEHOLDER).length - 1;
  if (count(page) === 0) return; // the owner's email is in place
  assert.equal(count(section("delete")), 2, "mailto + shown address (Arabic)");
  assert.equal(count(section("delete-en")), 2, "mailto + shown address (English)");
  assert.equal(count(page), 4, "nowhere else on the page");
  const deploy = read("scripts/deploy.mjs");
  assert.match(deploy, new RegExp(`CONTACT_PLACEHOLDER = "${PLACEHOLDER}"`));
  assert.match(deploy, /else fail\(message\)/);
});
