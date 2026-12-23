// Google Play's "Delete account URL" (docs/play-store.md §5): the #delete
// sections of public/privacy.html. The steps quote the app's own button
// names, so a renamed button fails here before the page goes stale. The
// public contact email (the owner's, 2026-12-23) is in both sections; the
// deploy script still refuses a page that has the old placeholder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { t } = await import("../src/lib/i18n.js");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("public/privacy.html");
const PLACEHOLDER = "BAKOOR_CONTACT_EMAIL";
const EMAIL = "bakoor.app@gmail.com";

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
  // In the app: at once (the delete-account function); by email: 30 days,
  // the same promise as the in-app request sent while the function is not deployed.
  assert.match(ar, /في الحال|فوراً/);
  assert.match(en, /right away|at once/);
  assert.ok(t("ar", "deleteSentBody").includes("30"));
  assert.ok(!t("ar", "deleteBody").includes("30"), "the sheet promises deletion now");
});

test("the app's contact email is in both sections, and deploy refuses the placeholder", () => {
  const count = (text, word) => text.split(word).length - 1;
  assert.equal(count(page, PLACEHOLDER), 0, "no placeholder left");
  for (const id of ["delete", "delete-en"]) {
    const text = section(id);
    assert.equal(count(text, EMAIL), 2, `${id}: mailto + shown address`);
    assert.ok(text.includes(`mailto:${EMAIL}?subject=Delete%20my%20Bakoor%20account`), id);
  }
  // Only the app's address: no other email anywhere on the page.
  const emails = new Set(page.match(/[\w.+-]+@[\w-]+\.[\w.]+/g));
  assert.deepEqual([...emails], [EMAIL]);
  const deploy = read("scripts/deploy.mjs");
  assert.match(deploy, new RegExp(`CONTACT_PLACEHOLDER = "${PLACEHOLDER}"`));
  assert.match(deploy, /else fail\(message\)/);
});
