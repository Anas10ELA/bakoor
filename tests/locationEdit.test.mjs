import test from "node:test";
import assert from "node:assert/strict";
import { LOCATION_KEYS, locationChanged } from "../src/lib/locationEdit.js";

const saved = { onboarding_complete: true, city: "Cairo", country: "Egypt", location_source: "manual", latitude: null, longitude: null, calculation_method: 5 };

test("a changed city, country, method or device location counts as unsaved", () => {
  assert.equal(locationChanged({ ...saved }, saved), false);
  assert.equal(locationChanged({ ...saved, city: "الرياض" }, saved), true);
  assert.equal(locationChanged({ ...saved, country: "السعودية" }, saved), true);
  assert.equal(locationChanged({ ...saved, calculation_method: 4 }, saved), true);
  assert.equal(locationChanged({ ...saved, location_source: "gps", latitude: 24.71, longitude: 46.68 }, saved), true);
  assert.deepEqual(LOCATION_KEYS, ["city", "country", "location_source", "latitude", "longitude", "calculation_method"]);
});

test("a first-time profile is saved at the end of setup, so it never counts as unsaved", () => {
  assert.equal(locationChanged({ ...saved, city: "الرياض" }, { ...saved, onboarding_complete: false }), false);
  assert.equal(locationChanged({ city: "x" }, null), false);
});

test("fields missing on the saved profile compare with the form's defaults", () => {
  const { location_source, ...withoutSource } = saved;
  assert.equal(locationChanged({ ...saved, location_source: "manual" }, withoutSource, { location_source: "manual" }), false);
});
