import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

register("./aliasHooks.mjs", import.meta.url);
const { INCOMING_TITLE_MAX, cleanSharedText, incomingFromShare, incomingFromUrl, incomingPlacement } = await import("../src/lib/incomingTask.js");

// Letter W: a task from the app icon's shortcuts or shared from another app.
test("the shortcuts' links: add, and add by voice; nothing else is read", () => {
  assert.deepEqual(incomingFromUrl("bakoor://add"), { text: "", voice: false, source: "shortcut" });
  assert.deepEqual(incomingFromUrl("bakoor:///add?voice=1"), { text: "", voice: true, source: "shortcut" });
  assert.equal(incomingFromUrl("bakoor://add?voice=0").voice, false);
  // A link never fills the form with words.
  assert.equal(incomingFromUrl("bakoor://add?text=اشترِ%20شيئاً&voice=1").text, "");
  for (const other of ["bakoor://addition", "bakoor://bp/abc", "https://bakoor.app/add", "appwrite-callback-bakoor://add", "", null]) assert.equal(incomingFromUrl(other), null, String(other));
});

test("shared text becomes one tidy line within the title limit", () => {
  assert.equal(cleanSharedText("  اتصل\nبأحمد\t\tغداً  "), "اتصل بأحمد غداً");
  assert.equal(cleanSharedText("a\u0000b\u2028c"), "a b c");
  const long = "كلمة ".repeat(40);
  const cut = cleanSharedText(long);
  assert.ok(cut.length <= INCOMING_TITLE_MAX);
  assert.ok(cut.endsWith("كلمة"), "cut at a word");
  // One long word: cut at the limit.
  assert.equal(cleanSharedText("x".repeat(200)).length, INCOMING_TITLE_MAX);
  // An emoji at the edge is dropped whole, never halved.
  const edge = cleanSharedText("x".repeat(INCOMING_TITLE_MAX - 1) + "😀");
  assert.doesNotMatch(edge, /[\ud800-\udbff]$/);
  assert.equal(edge, "x".repeat(INCOMING_TITLE_MAX - 1));
});

test("what another app shares: its text, or its link; empty is nothing", () => {
  assert.deepEqual(incomingFromShare({ text: "راجع العرض\nقبل الاجتماع" }), { text: "راجع العرض قبل الاجتماع", voice: false, source: "share" });
  assert.equal(incomingFromShare({ webUrl: "https://example.com/a" }).text, "https://example.com/a");
  assert.equal(incomingFromShare({ text: "   \n " }), null);
  assert.equal(incomingFromShare(null), null);
});

test("where it lands: the form before approval, the next free time after, tomorrow once", () => {
  assert.equal(incomingPlacement({ approved: false, hasGap: false }), "compose");
  assert.equal(incomingPlacement({ approved: true, hasGap: true }), "gap");
  assert.equal(incomingPlacement({ approved: true, hasGap: false }), "tomorrow");
  assert.equal(incomingPlacement({ approved: true, hasGap: false, triedTomorrow: true }), "none");
});
