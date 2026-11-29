import { sameSnapshot, validateSnapshot } from "./dayMemory.js";

const PREFIX = "bakoor-plan-outbox-v1:";
const canonical = (value) => JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]])) : item);
const fail = (code) => Object.assign(new Error(code), { code });

export function memoryScope(isDemo, userId, demoNamespace) {
  if (isDemo) return `6a578ee7ef5ff0c842e34f57:demo${demoNamespace ? `:${demoNamespace}` : ""}`;
  if (typeof userId !== "string" || !userId) throw fail("ACCOUNT_REQUIRED");
  return `6a578ee7ef5ff0c842e34f57:user:${userId}`;
}

export function validatePlanRequest(request) {
  if (!request || typeof request.operation_id !== "string" || !request.operation_id || !/^\d{4}-\d{2}-\d{2}$/.test(request.plan_date) || !Array.isArray(request.parent_ids) || request.parent_ids.some((id) => typeof id !== "string" || !id || id === request.operation_id) || new Set(request.parent_ids).size !== request.parent_ids.length) throw fail("INVALID_OUTBOX");
  validateSnapshot(request.snapshot);
  return request;
}

export function createPlanOutbox(storage, scope) {
  if (!scope) throw fail("ACCOUNT_REQUIRED");
  const prefix = `${PREFIX}${encodeURIComponent(scope)}:`;
  const keyFor = (id) => `${prefix}${encodeURIComponent(id)}`;
  const read = (id) => {
    const raw = storage.getItem(keyFor(id));
    if (raw === null) return null;
    let entry;
    try { entry = JSON.parse(raw); } catch { throw fail("INVALID_OUTBOX"); }
    if (entry?.schema_version !== 1 || entry.scope !== scope || entry.request?.operation_id !== id || !Array.isArray(entry.supersedes) || entry.supersedes.some((item) => typeof item !== "string" || !item || item === id)) throw fail("INVALID_OUTBOX");
    validatePlanRequest(entry.request);
    return entry;
  };
  return {
    list(date) {
      const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter((key) => key?.startsWith(prefix));
      return keys.map((key) => read(decodeURIComponent(key.slice(prefix.length)))).filter((entry) => entry && (!date || entry.request.plan_date === date)).sort((a, b) => String(a.queued_at).localeCompare(String(b.queued_at)) || a.request.operation_id.localeCompare(b.request.operation_id));
    },
    put(request, supersedes = []) {
      validatePlanRequest(request);
      const old = read(request.operation_id);
      if (old) {
        if (canonical(old.request) !== canonical(request)) throw fail("OPERATION_REUSED");
        return old;
      }
      for (const id of supersedes) {
        const previous = read(id);
        if (id === request.operation_id || (previous && previous.request.plan_date !== request.plan_date)) throw fail("INVALID_OUTBOX");
      }
      const entry = { schema_version: 1, scope, request, supersedes: [...new Set(supersedes)], queued_at: new Date().toISOString() };
      try {
        storage.setItem(keyFor(request.operation_id), JSON.stringify(entry));
        if (canonical(read(request.operation_id)) !== canonical(entry)) throw fail("LOCAL_STORAGE_FAILED");
      } catch (error) { throw Object.assign(fail("LOCAL_STORAGE_FAILED"), { cause: error }); }
      return entry;
    },
    // Drops local copies the account has already moved past (an older change
    // whose newer version is saved), so they stop holding the day open.
    discard(ids) {
      for (const id of ids) {
        storage.removeItem(keyFor(id));
        if (storage.getItem(keyFor(id)) !== null) throw fail("LOCAL_STORAGE_FAILED");
      }
    },
    acknowledge(entry, confirmed) {
      if (entry.scope !== scope || confirmed.plan_date !== entry.request.plan_date || confirmed.operation_id !== entry.request.operation_id || !sameSnapshot(confirmed.snapshot, entry.request.snapshot) || canonical([...confirmed.parent_ids].sort()) !== canonical([...entry.request.parent_ids].sort())) throw fail("OUTBOX_ACK_MISMATCH");
      // Keep the confirmed resolution until all superseded local branches are removed.
      for (const id of [...entry.supersedes, entry.request.operation_id]) {
        const current = read(id);
        if (current && current.request.plan_date !== entry.request.plan_date) throw fail("OUTBOX_ACK_MISMATCH");
        storage.removeItem(keyFor(id));
        if (storage.getItem(keyFor(id)) !== null) throw fail("LOCAL_STORAGE_FAILED");
      }
    },
  };
}
