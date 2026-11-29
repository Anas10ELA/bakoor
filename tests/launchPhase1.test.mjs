// Launch readiness, phase 1 (2026-11-19): Asr school (standard / Hanafi) and
// the account data export.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fixtureTimings } from "./prayerFixture.mjs";

const prayer = await import("../src/lib/prayerData.js");
const exporter = await import("../src/lib/accountExport.js");

const request = { city: "Lahore", country: "Pakistan", method: 1, date: "2026-11-19" };
const response = (school, timings = fixtureTimings) => ({
  code: 200,
  data: {
    timings,
    date: { gregorian: { date: "19-11-2026" }, hijri: {} },
    meta: { timezone: "Asia/Karachi", method: { id: 1 }, ...(school === undefined ? {} : { school }) },
  },
});

test("standard Asr keeps the old request key, Hanafi gets its own", () => {
  const old = prayer.prayerRequestKey(request);
  assert.equal(prayer.prayerRequestKey({ ...request, asrSchool: 0 }), old);
  assert.equal(prayer.prayerRequestKey({ ...request, asrSchool: null }), old);
  assert.notEqual(prayer.prayerRequestKey({ ...request, asrSchool: 1 }), old);
  // With a high-latitude rule too, both are part of the key.
  const withRule = prayer.prayerRequestKey({ ...request, latitudeAdjustment: 1 });
  assert.notEqual(prayer.prayerRequestKey({ ...request, latitudeAdjustment: 1, asrSchool: 1 }), withRule);
});

test("only Hanafi adds the school parameter", () => {
  assert.deepEqual(prayer.prayerRequestOptions(request), {});
  assert.deepEqual(prayer.prayerRequestOptions({ ...request, asrSchool: 0 }), {});
  assert.deepEqual(prayer.prayerRequestOptions({ ...request, asrSchool: 1 }), { school: "1" });
  assert.deepEqual(prayer.prayerRequestOptions({ ...request, asrSchool: "1", latitudeAdjustment: 2 }), { school: "1", latitudeAdjustmentMethod: "2" });
  assert.deepEqual(prayer.prayerRequestOptions({ ...request, asrSchool: 7 }), {});
});

test("an answer for the wrong Asr school is rejected", () => {
  const hanafi = { ...request, asrSchool: 1 };
  assert.equal(prayer.parsePrayerResponse(response("HANAFI"), hanafi).asrSchool, "HANAFI");
  assert.throws(() => prayer.parsePrayerResponse(response("STANDARD"), hanafi), /PRAYER_REQUEST_MISMATCH/);
  // A Hanafi request must be confirmed: no school in the answer is not proof.
  assert.throws(() => prayer.parsePrayerResponse(response(undefined), hanafi), /PRAYER_REQUEST_MISMATCH/);
  assert.equal(prayer.parsePrayerResponse(response("STANDARD"), request).asrSchool, "STANDARD");
  assert.throws(() => prayer.parsePrayerResponse(response("HANAFI"), request), /PRAYER_REQUEST_MISMATCH/);
  // Older cached answers without the field still work for the standard school.
  assert.equal(prayer.parsePrayerResponse(response(undefined), request).asrSchool, "");
});

test("the account's Asr school wins over the device copy", () => {
  assert.equal(prayer.effectiveAsrSchool({ asr_school: 1 }, 0), 1);
  assert.equal(prayer.effectiveAsrSchool({ asr_school: 0 }, 1), 0);
  assert.equal(prayer.effectiveAsrSchool({}, 1), 1);
  assert.equal(prayer.effectiveAsrSchool(null, null), 0);
  assert.equal(prayer.effectiveAsrSchool({ asr_school: 9 }, null), 0);
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) };
  prayer.writeAsrSchool(storage, 1);
  assert.equal(prayer.readAsrSchool(storage), 1);
  prayer.writeAsrSchool(storage, "x");
  assert.equal(prayer.readAsrSchool(storage), null);
});

const entityNames = exporter.EXPORT_COLLECTIONS.map(([, name]) => name);

test("the export reads every collection, DayPlan history included", async () => {
  const seen = [];
  const entities = Object.fromEntries(entityNames.map((name) => [name, { name }]));
  const records = { Task: [{ id: "t1" }, { id: "t2" }], DayPlan: [{ id: "p1" }, { id: "p2" }, { id: "p3" }], UserPreference: [{ id: "u1", asr_school: 1 }] };
  const file = await exporter.collectAccountExport({
    entities,
    list: async (entity) => { seen.push(entity.name); return records[entity.name] || []; },
    user: { id: "user-1", email: "a@example.com", full_name: "A", token: "never" },
    now: new Date("2026-11-19T10:00:00Z"),
  });
  assert.deepEqual(seen.sort(), [...entityNames].sort());
  assert.equal(file.format, "bakoor-account-export");
  assert.equal(file.exported_at, "2026-11-19T10:00:00.000Z");
  assert.deepEqual(file.account, { id: "user-1", email: "a@example.com", full_name: "A" });
  assert.equal(file.counts.dayPlans, 3);
  assert.equal(file.counts.tasks, 2);
  assert.equal(file.data.preferences[0].asr_school, 1);
  assert.equal(exporter.exportRecordCount(file), 6);
  assert.ok(!JSON.stringify(file).includes("never"), "no token in the file");
});

test("one failed collection means no file, never a partial one", async () => {
  const entities = Object.fromEntries(entityNames.map((name) => [name, { name }]));
  await assert.rejects(exporter.collectAccountExport({
    entities,
    list: async (entity) => { if (entity.name === "HabitLog") throw new Error("ENTITY_PAGINATION_STALLED"); return []; },
    user: { id: "u" },
  }), /ENTITY_PAGINATION_STALLED/);
  const { DayPlan, ...missing } = entities;
  await assert.rejects(exporter.collectAccountExport({ entities: missing, list: async () => [], user: { id: "u" } }), /EXPORT_UNAVAILABLE/);
  await assert.rejects(exporter.collectAccountExport({ entities, list: async () => null, user: { id: "u" } }), /EXPORT_INVALID_COLLECTION/);
});

test("the file is named by local date and downloaded as JSON", () => {
  assert.equal(exporter.exportFileName(new Date(2026, 10, 9, 23, 30)), "bakoor-data-2026-11-09.json");
  assert.equal(exporter.exportFileName(new Date(2026, 0, 2), true), "bakoor-demo-data-2026-01-02.json");
  const clicks = [];
  const revoked = [];
  let blobText = "";
  const env = {
    Blob: class { constructor(parts, options) { blobText = parts.join(""); this.type = options.type; } },
    URL: { createObjectURL: () => "blob:1", revokeObjectURL: (url) => revoked.push(url) },
    setTimeout: (fn) => fn(),
    document: {
      body: { appendChild: () => {} },
      createElement: () => ({ click() { clicks.push(this.download); }, remove() {} }),
    },
  };
  exporter.downloadJson({ hello: "عالم" }, "bakoor-data-2026-11-19.json", env);
  assert.deepEqual(clicks, ["bakoor-data-2026-11-19.json"]);
  assert.deepEqual(revoked, ["blob:1"]);
  assert.deepEqual(JSON.parse(blobText), { hello: "عالم" });
});
