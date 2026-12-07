// Letter Y (2026-12-07): Do Not Disturb during focus.
import test from "node:test";
import assert from "node:assert/strict";
const { quietUntil, readFocusQuiet, writeFocusQuiet } = await import("../src/lib/focusQuiet.js");

const MINUTE = 60 * 1000;
const now = Date.UTC(2026, 11, 7, 9, 0);

test("off until turned on, kept on this phone", () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  assert.equal(readFocusQuiet(storage), false);
  writeFocusQuiet(storage, true);
  assert.equal(readFocusQuiet(storage), true);
  writeFocusQuiet(storage, false);
  assert.equal(readFocusQuiet(storage), false);
  assert.equal(readFocusQuiet({ getItem: () => { throw new Error("blocked"); } }), false);
});

test("the phone puts Do Not Disturb back at the block's end, with grace and limits", () => {
  // 45 minutes planned, 15 done: 30 left + 10 grace.
  assert.equal(quietUntil({ durationMinutes: 45, elapsedMs: 15 * MINUTE, now }), now + 40 * MINUTE);
  // Overrun or no length: at least 15 minutes.
  assert.equal(quietUntil({ durationMinutes: 30, elapsedMs: 60 * MINUTE, now }), now + 15 * MINUTE);
  assert.equal(quietUntil({ durationMinutes: null, now }), now + 15 * MINUTE);
  // A very long block: at most 4 hours.
  assert.equal(quietUntil({ durationMinutes: 600, now }), now + 240 * MINUTE);
});
