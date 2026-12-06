import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { ACCOUNT_DELETE_SCREEN, notePayload } = await import("../src/lib/feedbackNote.js");
const { EXPORT_COLLECTIONS, collectAccountExport, exportRecordCount } = await import("../src/lib/accountExport.js");
const { demoStartStore } = await import("../src/lib/localRecords.js");
const { migrationRows } = await import("../src/lib/base44Migration.js");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("«احذف حسابي» on the phone sends the website's request, and deletes nothing itself", () => {
  assert.equal(ACCOUNT_DELETE_SCREEN, "account-delete");
  assert.match(read("src/components/AccountDeleteSheet.jsx"), /import \{ ACCOUNT_DELETE_SCREEN,/);
  const sheets = read("mobile/src/SupportSheets.js");
  assert.match(sheets, /screen: ACCOUNT_DELETE_SCREEN/);
  assert.match(sheets, /disabled=\{!understood\}/);
  assert.doesNotMatch(sheets, /deleteRow|deleteRecord|account\.delete/);
  const { record } = notePayload({ message: "طلب حذف الحساب وكل بياناته", category: "other", language: "ar", screen: ACCOUNT_DELETE_SCREEN });
  assert.deepEqual(record, { message: "طلب حذف الحساب وكل بياناته", category: "other", language: "ar", screen: "account-delete" });
  // Only the sender reads their note; the demo sends nothing.
  const backend = read("mobile/src/backend.js");
  assert.match(backend, /permissions: rowPermissions\("Feedback", user\.\$id\)/);
  assert.match(backend, /if \(demo \|\| user\?\.demo\) throw fail\("DEMO"\)/);
  // «احذف حسابي» is for an account only.
  assert.match(read("mobile/src/AccountScreen.js"), /user\.demo \? \([\s\S]*?\) : \([\s\S]*?setSupport\("delete"\)/);
});

test("the phone's «تنزيل بياناتي» file is the website's, and moves back into an account", async () => {
  const store = demoStartStore();
  const entities = Object.fromEntries(EXPORT_COLLECTIONS.map(([, name]) => [name, name]));
  const file = await collectAccountExport({ entities, list: (name) => store[name] || [], user: { id: "u1", email: "", full_name: "" }, now: new Date("2026-12-06T10:00:00Z") });
  assert.equal(file.format, "bakoor-account-export");
  assert.equal(exportRecordCount(file), Object.values(store).reduce((sum, list) => sum + list.length, 0));
  assert.deepEqual(Object.keys(file.data), EXPORT_COLLECTIONS.map(([key]) => key));
  // The same file is what scripts/migrate-base44.mjs reads.
  const { rows, skipped } = migrationRows(file, "u1");
  assert.equal(rows.length + skipped.length, exportRecordCount(file));
  // A demo's file is marked, and the migration refuses it.
  const demoFile = await collectAccountExport({ entities, list: (name) => store[name] || [], user: null, demo: true });
  assert.throws(() => migrationRows(demoFile, "u1"), /MIGRATION_DEMO_EXPORT/);
});
