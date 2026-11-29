import test from "node:test";
import assert from "node:assert/strict";
import { guessRegion, methodForCountry, FALLBACK_METHOD } from "../src/lib/regionDefaults.js";
import { validPrayerMethod } from "../src/lib/prayerMethods.js";

test("known zones give country, city and the local method", () => {
  assert.deepEqual(guessRegion("Africa/Cairo"), { country: "Egypt", city: "Cairo", method: 5, timezone: "Africa/Cairo", known: true });
  assert.equal(guessRegion("Asia/Riyadh").method, 4);
  assert.equal(guessRegion("Africa/Casablanca").method, 21);
  assert.equal(guessRegion("Europe/Istanbul").method, 13);
});

test("unknown zone offers only the fallback method", () => {
  const region = guessRegion("Pacific/Nowhere");
  assert.equal(region.known, false);
  assert.equal(region.city, "");
  assert.equal(region.method, FALLBACK_METHOD);
});

test("country lookup ignores case and spaces, falls back otherwise", () => {
  assert.equal(methodForCountry("  egypt "), 5);
  assert.equal(methodForCountry("Atlantis"), FALLBACK_METHOD);
});

test("every suggested method is one the app accepts", () => {
  for (const zone of ["Africa/Cairo", "Asia/Dubai", "Asia/Amman", "America/New_York", "Europe/London", "Asia/Jakarta", "Pacific/Nowhere"]) {
    assert.ok(validPrayerMethod(guessRegion(zone).method), zone);
  }
});
