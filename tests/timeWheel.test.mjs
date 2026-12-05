import test from "node:test";
import assert from "node:assert/strict";
import { clock12, formatTime, from12, minuteOptions, parseTime, snapIndex, to12 } from "../src/lib/timeWheel.js";

test("values stay HH:MM in 24 hours, like the system field", () => {
  assert.deepEqual(parseTime("22:30"), { hours: 22, minutes: 30 });
  assert.deepEqual(parseTime("7:05"), { hours: 7, minutes: 5 });
  assert.deepEqual(parseTime(""), { hours: 7, minutes: 0 });
  assert.equal(formatTime(4, 5), "04:05");
});

test("12-hour wheels with ص/م round-trip every hour of the day", () => {
  assert.deepEqual(to12(0), { hour12: 12, pm: false });
  assert.deepEqual(to12(12), { hour12: 12, pm: true });
  assert.deepEqual(to12(13), { hour12: 1, pm: true });
  for (let hours = 0; hours < 24; hours += 1) {
    const { hour12, pm } = to12(hours);
    assert.equal(from12(hour12, pm), hours);
  }
});

test("minutes in steps of 5, keeping an existing odd value", () => {
  assert.equal(minuteOptions(5, 0).length, 12);
  assert.deepEqual(minuteOptions(15, 0), [0, 15, 30, 45]);
  assert.ok(minuteOptions(5, 17).includes(17));
});

test("a wheel settles on the nearest row and never leaves its list", () => {
  assert.equal(snapIndex(0, 48, 12), 0);
  assert.equal(snapIndex(70, 48, 12), 1);
  assert.equal(snapIndex(73, 48, 12), 2);
  assert.equal(snapIndex(-30, 48, 12), 0);
  assert.equal(snapIndex(9999, 48, 12), 11);
  assert.equal(snapIndex(100, 48, 0), 0);
  assert.equal(clock12(22 * 60 + 30), "10:30 م");
});
