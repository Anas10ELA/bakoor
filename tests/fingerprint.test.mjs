import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { FINGERPRINT_DEFAULTS, fingerprintCapacity, fingerprintChanges, fingerprintForm, fingerprintIssue, halfHours, reservationKeys } = await import("../src/lib/fingerprint.js");
const { profileStats } = await import("../src/lib/profile.js");
const { needsQuickStart } = await import("../src/lib/quickStart.js");

test("the fingerprint form starts from the saved settings over the website's defaults", () => {
  const form = fingerprintForm({ day_start_time: "05:00", commitment_type: "work", reserve_lunch: true, city: "Cairo", planning_style: "" });
  assert.equal(form.day_start_time, "05:00");
  assert.equal(form.commitment_type, "work");
  assert.equal(form.reserve_lunch, true);
  assert.equal(form.planning_style, "balanced"); // empty keeps the default
  assert.equal("city" in form, false); // the place is edited in «حسابي»
  assert.deepEqual(fingerprintForm(null), FINGERPRINT_DEFAULTS);
  assert.deepEqual(reservationKeys("family"), { enabled: "reserve_family_time", time: "family_time", duration: "family_duration_minutes" });
});

test("the preview counts work, both ways of the commute and the reserved times", () => {
  const form = { ...FINGERPRINT_DEFAULTS, commitment_type: "work", commitment_start_time: "08:00", commitment_end_time: "15:00", commute_minutes: 30, reserve_lunch: true, reserve_family_time: true };
  const capacity = fingerprintCapacity(form);
  assert.equal(capacity.dayMinutes, 19 * 60);
  assert.equal(capacity.fixedMinutes, 420 + 60 + 30 + 60);
  assert.equal(capacity.flexibleMinutes, 19 * 60 - 570 - 90);
  assert.equal(halfHours(capacity.fixedMinutes), 9.5);
  // No commitment: its times and commute are not held.
  assert.equal(fingerprintCapacity({ ...form, commitment_type: "none" }).fixedMinutes, 90);
});

test("each step checks its own rule, and saving marks the profile complete", () => {
  assert.equal(fingerprintIssue({ ...FINGERPRINT_DEFAULTS, day_start_time: "10:00", day_end_time: "12:00" }, 1), "fingerprintDayTooShort");
  assert.equal(fingerprintIssue({ ...FINGERPRINT_DEFAULTS, day_start_time: "14:00", day_end_time: "02:00" }, 1), "");
  assert.equal(fingerprintIssue({ ...FINGERPRINT_DEFAULTS, commitment_type: "study", commitment_start_time: "09:00", commitment_end_time: "09:15" }, 2), "fingerprintCommitmentError");
  assert.equal(fingerprintIssue({ ...FINGERPRINT_DEFAULTS, commitment_start_time: "09:00", commitment_end_time: "09:15" }, 2), "");
  const changes = fingerprintChanges({ ...FINGERPRINT_DEFAULTS, day_end_time: "22:30" });
  assert.equal(changes.sleep_start_time, "22:30");
  assert.equal(changes.onboarding_complete, true);
  assert.equal(changes.profile_version, 1);
  assert.equal("city" in changes, false);
});

test("the profile card: prayers only once a path is approved, the week's habits, and days with Bakoor", () => {
  const schedule = [{ id: "prayer-Fajr" }, { id: "prayer-Dhuhr" }, { id: "prayer-Asr" }, { id: "prayer-Maghrib" }, { id: "prayer-Isha" }, { id: "prayer-Sunrise" }, { id: "task-1" }];
  const now = Date.parse("2026-12-06T10:00:00Z");
  const stats = profileStats({ schedule, completedIds: new Set(["prayer-Fajr", "prayer-Dhuhr", "task-1"]), week: { expected: 10, rate: 70 }, createdDate: "2026-12-04T08:00:00Z", now });
  assert.deepEqual(stats, { prayersDone: 2, prayersTotal: 5, habitRate: 70, days: 3 });
  assert.deepEqual(profileStats({ now }), { prayersDone: null, prayersTotal: 5, habitRate: null, days: null });
  assert.equal(profileStats({ week: { expected: 0, rate: 0 }, now }).habitRate, null);
});

test("the quick start opens with no settings, or with settings not finished", () => {
  assert.equal(needsQuickStart(null), true);
  assert.equal(needsQuickStart({ onboarding_complete: false }), true);
  assert.equal(needsQuickStart({ onboarding_complete: true }), false);
  // Settings saved before the welcome existed (sleep, a prayer setting) keep the app as it was.
  assert.equal(needsQuickStart({ display_name: "أنس" }), false);
});
