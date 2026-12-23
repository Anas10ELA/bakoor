import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NOTE_MAX, cleanNote, noteErrorKey, notePayload } from "../src/lib/feedbackNote.js";

test("a note keeps its line breaks, loses blank runs and edges, and is capped", () => {
  assert.equal(cleanNote("  first  \r\n\r\n\r\n\nsecond \n"), "first\n\nsecond");
  assert.equal(cleanNote("x".repeat(NOTE_MAX + 50)).length, NOTE_MAX);
  assert.equal(cleanNote(null), "");
});

test("the record sent is only what the entity knows, with safe values", () => {
  assert.deepEqual(notePayload({ message: "  ", category: "bug" }), { error: "noteTooShort" });
  assert.deepEqual(notePayload({ message: "زر معطّل" }), { record: { message: "زر معطّل", category: "other", language: "ar", screen: "settings" } });
  const { record } = notePayload({ message: "The timer is late", category: "hack", language: "fr", screen: "s".repeat(80), version: "2026-11-26T10:00" });
  assert.equal(record.category, "other");
  assert.equal(record.language, "ar");
  assert.equal(record.screen.length, 40);
  assert.equal(record.app_version, "2026-11-26T10:00");
  assert.equal("email" in record, false);
});

test("a failed send says why", () => {
  assert.equal(noteErrorKey({ code: "DEMO" }), "noteDemoBody");
  assert.equal(noteErrorKey({ code: "OFFLINE" }), "noteOffline");
  assert.equal(noteErrorKey(new Error("500")), "noteError");
});

test("the Feedback entity: anyone signed in sends, only the admin reads all or changes", () => {
  const entity = JSON.parse(readFileSync(new URL("../schema/feedback.jsonc", import.meta.url), "utf8"));
  assert.equal(entity.name, "Feedback");
  assert.deepEqual(entity.required, ["message"]);
  assert.deepEqual(entity.properties.category.enum, ["bug", "idea", "other"]);
  assert.deepEqual(entity.rls.update, { user_condition: { role: "admin" } });
  assert.deepEqual(entity.rls.delete, { user_condition: { role: "admin" } });
  assert.deepEqual(entity.rls.read.$or, [{ created_by: "{{user.email}}" }, { user_condition: { role: "admin" } }]);
});

test("the privacy page states the retention the code uses, and names no person", () => {
  const page = readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8");
  const offline = readFileSync(new URL("../src/lib/offlineSnapshot.js", import.meta.url), "utf8");
  assert.match(offline, /OFFLINE_MAX_AGE_MS = 14 \* 24/);
  assert.match(offline, /bakoor-prayer-week-v1/);
  assert.match(page, /14 يوماً/);
  assert.match(page, /21 يوماً/);
  assert.match(page, /api\.aladhan\.com/);
  // Zaid sends messages to an AI model: while it is switched on the page must
  // say so (Gemini, as set in App.jsx); while it is off the page must not.
  const zaidOn = /export const ZAID_ENABLED = true/.test(readFileSync(new URL("../src/lib/zaid.js", import.meta.url), "utf8"));
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /model: "gemini_3_flash"/);
  if (zaidOn) { assert.match(page, /Gemini/); assert.match(page, /زيد/); }
  else { assert.doesNotMatch(page, /Gemini|زيد|Zaid/); }
  // The only address on the page is the app's own (2026-12-23), never a person's.
  const addresses = new Set(page.match(/[\w.+-]*@[a-z0-9-]+\.[a-z]{2,}/gi));
  assert.deepEqual([...addresses], ["bakoor.app@gmail.com"]);
});
