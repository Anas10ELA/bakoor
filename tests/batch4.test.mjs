import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ERROR_LOG_KEY, ERROR_LOG_MAX, ERROR_TEXT_MAX, formatErrors, installErrorCapture, readErrors, recordError, scrubError } from "../src/lib/errorLog.js";
import { NOTE_ATTACHMENT_HEADER, NOTE_MAX, notePayload } from "../src/lib/feedbackNote.js";
import { SESSION_KEYS, clearAccountDevice } from "../src/lib/signOut.js";

// AUDIT.md batch 4 (2026-11-29): A-07 errors kept locally and attached only on
// request; A-10 terms of use; A-12 every test file runs.
const memory = (seed = {}) => {
  const data = new Map(Object.entries(seed));
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), key: (i) => [...data.keys()][i] ?? null, get length() { return data.size; }, data };
};

test("A-07: a kept error carries no email, token, long id or query string", () => {
  const text = scrubError("Failed for someone.name+x@example.co.uk with Bearer abc.def token=s3cr3t api_key: XYZ123 at https://app.test/api/entities?user=me#frag id 64f1a2b3c4d5e6f7a8b9c0d1e2 jwt eyJhbGciOi.eyJzdWIiOiIx.c2lnbmF0dXJl");
  for (const leak of ["someone.name", "example.co.uk", "abc.def", "s3cr3t", "XYZ123", "user=me", "#frag", "64f1a2b3c4d5e6f7a8b9c0d1e2", "eyJhbGciOi"]) assert.ok(!text.includes(leak), `${leak} in: ${text}`);
  assert.match(text, /Failed for \[email\]/);
  assert.match(text, /https:\/\/app\.test\/api\/entities/);
  assert.ok(scrubError("x".repeat(500)).length <= ERROR_TEXT_MAX);
  assert.equal(scrubError("Cannot read properties of undefined (reading 'key')"), "Cannot read properties of undefined (reading 'key')", "ordinary messages stay readable");
});

test("A-07: only the last five are kept, with a file and line but no site", () => {
  const storage = memory();
  for (let i = 1; i <= 7; i += 1) recordError(storage, { message: `boom ${i}`, stack: `Error\n    at f (https://bakoor.example/assets/index-C0wgQrHZ.js?v=2:12:${i})` }, new Date(`2026-11-29T10:0${i}:00Z`));
  const list = readErrors(storage);
  assert.equal(list.length, ERROR_LOG_MAX);
  assert.deepEqual(list.map((item) => item.message), ["boom 3", "boom 4", "boom 5", "boom 6", "boom 7"]);
  assert.equal(list[0].source, "index-C0wgQrHZ.js:12");
  assert.equal(formatErrors(list).split("\n")[0], "2026-11-29T10:03:00Z error: boom 3 (index-C0wgQrHZ.js:12)");
  assert.deepEqual(readErrors(memory({ [ERROR_LOG_KEY]: "{broken" })), []);
  assert.doesNotThrow(() => recordError(null, { message: "no storage" }), "no storage, nothing breaks");
  assert.doesNotThrow(() => recordError({ getItem: () => "[]", setItem: () => { throw new Error("full"); } }, { message: "storage full" }));
});

test("A-07: window errors and unhandled rejections are captured, and capture can be removed", () => {
  const listeners = {};
  const target = { addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: (type) => { delete listeners[type]; } };
  const storage = memory();
  const stop = installErrorCapture(target, storage);
  listeners.error({ message: "Script error", error: new TypeError("x is not a function"), filename: "https://site/assets/a.js", lineno: 3 });
  listeners.unhandledrejection({ reason: new Error("Network down for me@mail.com") });
  listeners.unhandledrejection({ reason: { code: "OFFLINE" } });
  assert.deepEqual(readErrors(storage).map((item) => `${item.kind}: ${item.message}`), ["error: TypeError: x is not a function", "rejection: Error: Network down for [email]", 'rejection: {"code":"OFFLINE"}']);
  stop();
  assert.deepEqual(Object.keys(listeners), []);
});

test("A-07: errors go into a note only when attached, after the person's words, within the limit", () => {
  const plain = notePayload({ message: "الشاشة توقفت", category: "bug" }).record;
  assert.equal(plain.message, "الشاشة توقفت");
  const attached = notePayload({ message: "الشاشة توقفت", category: "bug", attachment: "2026-11-29T10:00:00Z error: boom" }).record;
  assert.equal(attached.message, `الشاشة توقفت\n\n${NOTE_ATTACHMENT_HEADER}\n2026-11-29T10:00:00Z error: boom`);
  assert.deepEqual(Object.keys(attached).sort(), ["category", "language", "message", "screen"], "no new field: the Feedback schema is unchanged");
  const long = "ا".repeat(980);
  const full = notePayload({ message: long, attachment: "e".repeat(400) }).record.message;
  assert.equal(full, long, "the person's words are never cut for an attachment");
  const room = notePayload({ message: "ا".repeat(600), attachment: "e".repeat(800) }).record.message;
  assert.equal(Array.from(room).length, NOTE_MAX);
  assert.ok(room.startsWith("ا".repeat(600)));
  assert.equal(notePayload({ message: "", attachment: "boom" }).error, "noteTooShort", "an attachment alone is not a note");
});

test("A-07: signing out clears the error list; the sheet shows it only when there is one, unticked", () => {
  assert.ok(SESSION_KEYS.includes(ERROR_LOG_KEY));
  const session = memory({ [ERROR_LOG_KEY]: "[]", "bakoor-blueprint-pending-v1": "{}" });
  clearAccountDevice(memory(), "u1", session);
  assert.deepEqual([...session.data.keys()], ["bakoor-blueprint-pending-v1"]);
  const sheet = readFileSync(new URL("../src/components/FeedbackSheet.jsx", import.meta.url), "utf8");
  assert.match(sheet, /useState\(false\)/);
  assert.match(sheet, /errors\.length > 0 &&/);
  assert.match(sheet, /attachment: attach \? formatErrors\(errors\) : ""/);
  assert.match(readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8"), /installErrorCapture\(\);/);
  assert.match(readFileSync(new URL("../src/components/AppErrorBoundary.jsx", import.meta.url), "utf8"), /componentDidCatch\(error\) \{ recordCaughtError/);
});

test("A-10: the privacy page has terms of use (times, templates, as is) in both languages and names the error list", () => {
  const page = readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8");
  assert.match(page, /<h2 id="terms">شروط الاستخدام<\/h2>/);
  assert.match(page, /<h2 id="terms-en">Terms of use<\/h2>/);
  for (const words of ["قد تختلف دقائق عن أذان مسجدك", "مسؤولية من صنعها", "يُقدَّم كما هو", "may differ by a few minutes", "responsibility of whoever made them", "provided as is", "آخر 5 أخطاء", "The last 5 errors", "أرفق آخر الأخطاء"]) assert.ok(page.includes(words), words);
  // The date moves with each update of the page (batch 7 pins the current one).
  assert.match(page, /آخر تحديث: \d{1,2} \S+ 20\d\d/);
});

test("A-12: `test` runs every unit test file, and `test:browser` every browser suite", () => {
  const scripts = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).scripts;
  assert.equal(scripts.test, 'node --test "tests/*.test.mjs"');
  assert.equal(scripts["test:browser"], "node tests/run-browser-suites.mjs");
  const files = readdirSync(new URL(".", import.meta.url));
  assert.ok(files.includes("launchPhase1.test.mjs") && files.includes("launchPhase2.test.mjs"));
  assert.ok(files.filter((name) => name.endsWith(".browser.mjs")).length >= 20);
  assert.ok(!files.some((name) => /\.test\.m?js$/.test(name) && !name.endsWith(".test.mjs")), "no unit test hides from the glob");
});
