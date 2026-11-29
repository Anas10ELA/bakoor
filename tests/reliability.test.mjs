import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isExpiredSession, listAllRecords } from "../src/lib/reliability.js";
import { matchingClockZones, parsePrayerResponse, prayerRequestKey, readPrayerCache, writePrayerCache, PRAYER_CACHE_KEY } from "../src/lib/prayerData.js";
import { prayerFixture } from "./prayerFixture.mjs";
import { validPrayerMethod, prayerMethods } from "../src/lib/prayerMethods.js";

test("international methods require an explicit choice and preserve method zero", () => {
  for (const value of [null, undefined, "", 99, -1, 6]) assert.equal(validPrayerMethod(value), false);
  assert.equal(validPrayerMethod(0), true);
  for (const [id] of prayerMethods) assert.equal(validPrayerMethod(id), true);
  assert.equal(new Set(prayerMethods.map(([id]) => id)).size, prayerMethods.length);
});

const request = { city: "Cairo", country: "Egypt", method: 5, date: "2026-11-11" };
const payload = () => prayerFixture("https://api.aladhan.com/v1/timingsByCity/11-11-2026?method=5");
function storage() {
  const values = new Map();
  return { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
}

test("only an explicit 401 expires a session", () => {
  for (const error of [undefined, new Error("offline"), { status: 403 }, { status: 500 }, { response: { status: 502 } }]) assert.equal(isExpiredSession(error), false);
  assert.equal(isExpiredSession({ status: 401 }), true);
  assert.equal(isExpiredSession({ response: { status: 401 } }), true);
});

test("all entity pages load, including records beyond the previous 200 limit", async () => {
  const records = Array.from({ length: 251 }, (_, i) => ({ id: String(i) }));
  const calls = [];
  const result = await listAllRecords({ list: async (sort, limit, skip) => { calls.push([sort, limit, skip]); return records.slice(skip, skip + limit); } });
  assert.deepEqual(result, records);
  assert.deepEqual(calls.map((item) => item[2]), [0, 100, 200]);
});

test("pagination deduplicates overlap and rejects incomplete, malformed or stuck reads", async () => {
  let page = 0;
  const result = await listAllRecords({ list: async () => [[{ id: "a" }, { id: "b" }], [{ id: "b" }]][page++] }, { pageSize: 2 });
  assert.equal(result.length, 2);
  await assert.rejects(listAllRecords({ list: async () => ({ data: [] }) }), /INVALID_ENTITY_PAGE/);
  await assert.rejects(listAllRecords({ list: async () => [{ title: "no id" }] }), /INVALID_ENTITY_PAGE/);
  await assert.rejects(listAllRecords({ list: async () => [{ id: "a" }] }, { pageSize: 1 }), /PAGINATION_STALLED/);
  await assert.rejects(listAllRecords({ list: async () => [{ id: "a" }] }, { pageSize: 1, maxPages: 1 }), /PAGINATION_LIMIT/);
  await assert.rejects(listAllRecords({ list: async (_s, _l, skip) => { if (skip) throw new Error("offline"); return [{ id: "a" }]; } }, { pageSize: 1 }), /offline/);
});

test("prayer response must match the requested date and calculation method", () => {
  assert.equal(parsePrayerResponse(payload(), request).timings.Fajr, "05:00");
  assert.throws(() => parsePrayerResponse(payload(), { ...request, date: "2026-11-12" }), /MISMATCH/);
  assert.throws(() => parsePrayerResponse(payload(), { ...request, method: 3 }), /MISMATCH/);
  const missing = payload(); delete missing.code;
  assert.throws(() => parsePrayerResponse(missing, request));
});

test("missing, impossible, out-of-order or unzoned prayer times are rejected", () => {
  for (const value of [undefined, "25:00", "05:80", "malformed"]) {
    const data = payload(); data.data.timings = { ...data.data.timings, Isha: value };
    assert.throws(() => parsePrayerResponse(data, request));
  }
  // An Isha after midnight (high-latitude summer) is valid since phase 3;
  // other prayers out of order are still rejected.
  const outOfOrder = payload(); outOfOrder.data.timings = { ...outOfOrder.data.timings, Asr: "05:00" };
  assert.throws(() => parsePrayerResponse(outOfOrder, request));
  const lateIsha = payload(); lateIsha.data.timings = { ...lateIsha.data.timings, Isha: "07:00" };
  assert.throws(() => parsePrayerResponse(lateIsha, request), "only up to 06:00 the next morning");
  const data = payload(); data.data.meta.timezone = "not/a-zone";
  assert.throws(() => parsePrayerResponse(data, request));
  data.data.meta.timezone = "";
  assert.throws(() => parsePrayerResponse(data, request));
});

test("prayer cache is keyed by day, city, country and method", () => {
  const local = storage(); writePrayerCache(local, request, payload(), 100);
  assert.equal(readPrayerCache(local, request, 101).timezone, "Africa/Cairo");
  assert.equal(prayerRequestKey(request), prayerRequestKey({ ...request, city: "  CAIRO " }));
  for (const changes of [{ city: "Alexandria" }, { country: "Other" }, { date: "2026-11-12" }, { method: 3 }]) assert.equal(readPrayerCache(local, { ...request, ...changes }, 101), null);
});

test("cache expires, validates stored responses, tolerates storage failures and stays bounded", () => {
  const local = storage(); writePrayerCache(local, request, payload(), 100);
  assert.equal(readPrayerCache(local, request, 99), null);
  assert.equal(readPrayerCache(local, request, 8 * 86400000), null);
  local.setItem(PRAYER_CACHE_KEY, "broken");
  assert.equal(readPrayerCache(local, request), null);
  local.setItem(PRAYER_CACHE_KEY, "[]");
  for (let i = 0; i < 25; i++) writePrayerCache(local, { ...request, city: `City ${i}` }, payload(), 100);
  assert.equal(JSON.parse(local.getItem(PRAYER_CACHE_KEY)).length, 20);
  const corrupted = JSON.parse(local.getItem(PRAYER_CACHE_KEY));
  corrupted[0].payload.data.timings.Fajr = "bad";
  local.setItem(PRAYER_CACHE_KEY, JSON.stringify(corrupted));
  assert.equal(readPrayerCache(local, { ...request, city: "City 24" }, 101), null);
  assert.doesNotThrow(() => writePrayerCache(undefined, request, payload()));
  assert.equal(readPrayerCache(undefined, request), null);
});

test("device clock must match the city for the chosen date, including aliases and DST", () => {
  assert.equal(matchingClockZones("2026-11-11", "Africa/Cairo", "Africa/Cairo"), true);
  assert.equal(matchingClockZones("2026-11-11", "Africa/Cairo", "UTC"), false);
  assert.equal(matchingClockZones("2026-11-11", "Etc/UTC", "UTC"), true);
  assert.equal(matchingClockZones("2026-07-11", "Africa/Cairo", "Etc/GMT-2"), false);
  assert.equal(matchingClockZones("2026-11-11", "Africa/Cairo", "Etc/GMT-2"), true);
  assert.equal(matchingClockZones("invalid", "Africa/Cairo", "UTC"), false);
});

test("task cumulative actual minutes are not capped below valid session totals", async () => {
  const schema = JSON.parse(await readFile(new URL("../base44/entities/task.jsonc", import.meta.url), "utf8"));
  assert.equal(schema.properties.actual_minutes.minimum, 0);
  assert.equal(schema.properties.actual_minutes.maximum, undefined);
  assert.deepEqual(schema.rls.read, { created_by: "{{user.email}}" });
  assert.deepEqual(schema.rls.update, { created_by: "{{user.email}}" });
});
