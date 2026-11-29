import { test } from "node:test";
import assert from "node:assert/strict";
import { demoPlanStorageTarget, DEMO_PLAN_STORAGE_KEY } from "../src/lib/demoStorage.js";
import { memoryScope } from "../src/lib/planOutbox.js";

test("public showcase plans use session storage and a separate outbox scope", () => {
  const persistentDemo = {};
  const session = {};
  const normalTarget = demoPlanStorageTarget(false, persistentDemo, session);
  const showcaseTarget = demoPlanStorageTarget(true, persistentDemo, session);

  assert.equal(normalTarget.storage, persistentDemo);
  assert.equal(normalTarget.key, DEMO_PLAN_STORAGE_KEY);
  assert.equal(showcaseTarget.storage, session);
  assert.equal(showcaseTarget.key, `${DEMO_PLAN_STORAGE_KEY}:showcase`);
  assert.notEqual(memoryScope(true), memoryScope(true, undefined, "showcase"));
});
