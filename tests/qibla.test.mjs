// Letter Y (2026-12-07): the qibla direction and the compass's turn.
import test from "node:test";
import assert from "node:assert/strict";
const { distanceToKaaba, facingQibla, qiblaBearing, qiblaTurn, smoothHeading } = await import("../src/lib/qibla.js");

const near = (actual, expected, within, label) => assert.ok(Math.abs(actual - expected) <= within, `${label}: ${actual} not within ${within} of ${expected}`);

test("the qibla from known cities (published great-circle values)", () => {
  near(qiblaBearing(30.0444, 31.2357), 136.1, 0.5, "Cairo");
  near(qiblaBearing(51.5074, -0.1278), 119.0, 0.5, "London");
  near(qiblaBearing(40.7128, -74.006), 58.5, 0.5, "New York");
  near(qiblaBearing(-6.2088, 106.8456), 295.1, 0.5, "Jakarta");
  near(qiblaBearing(24.7136, 46.6753), 244.6, 1, "Riyadh");
  // A location rounded to about 1 km (two decimals) moves it by well under a degree.
  near(qiblaBearing(30.04, 31.24), qiblaBearing(30.0444, 31.2357), 0.1, "rounded Cairo");
  near(distanceToKaaba(30.0444, 31.2357), 1280, 15, "Cairo km");
});

test("the turn is the short way round, positive to the right", () => {
  assert.equal(qiblaTurn(136, 100), 36);
  assert.equal(qiblaTurn(136, 170), -34);
  assert.equal(qiblaTurn(10, 350), 20);
  assert.equal(qiblaTurn(350, 10), -20);
  assert.ok(facingQibla(qiblaTurn(136, 132)));
  assert.ok(!facingQibla(qiblaTurn(136, 128)));
});

test("a steadier heading, never the long way round", () => {
  assert.equal(smoothHeading(undefined, 370), 10);
  assert.equal(smoothHeading(0, 100, 0.5), 50);
  near(smoothHeading(359, 3, 0.5), 1, 1e-9, "across north");
  near(smoothHeading(3, 359, 0.5), 1, 1e-9, "back across north");
});
