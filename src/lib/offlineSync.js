import { createLocalRecords } from "./localRecords.js";

// The phone app's account, usable offline (letter U).
//
// A copy of the account lives on the phone: `server`, the rows as last read
// from Appwrite, and `outbox`, the person's changes not yet sent, in order.
// What the screens see is the server copy with the outbox applied on top, so
// every change shows at once, online or not. `sync()` sends the outbox, one
// change at a time, then reads the account again (edits made on another phone
// arrive; the website's too once it uses Appwrite, it is on Base44 now), and the unsent changes are applied on top again.
//
// A change is field by field ({ op: "update", data: { status: "completed" } }),
// so two devices editing different fields of a record both keep their edit;
// the same field: the last one sent wins. Ids are made on the phone and kept
// by the server, so nothing is renamed after sending.
//
// No browser or React Native API here: `storage` is { get, set, remove } of
// strings, `remote` is { list, create, update, remove } on the account.

export const SYNCED_ENTITIES = ["UserPreference", "Task", "TimeBlock", "Habit", "HabitLog", "Goal", "DailyReview", "DayPlan"];
const META = new Set(["id", "created_date", "updated_date"]);
const fail = (code) => Object.assign(new Error(code), { code });

const canonical = (value) => JSON.stringify(value, (_, item) => (item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]])) : item));
const same = (a, b) => canonical(a ?? null) === canonical(b ?? null);
const copyStore = (store) => Object.fromEntries(Object.entries(store || {}).map(([entity, list]) => [entity, (list || []).map((record) => ({ ...record }))]));

// What changed between two stores, as changes to queue.
export function diffStores(before = {}, after = {}) {
  const changes = [];
  for (const entity of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const old = new Map((before[entity] || []).map((record) => [record.id, record]));
    const next = new Map((after[entity] || []).map((record) => [record.id, record]));
    for (const [id, record] of next) {
      const was = old.get(id);
      if (!was) { changes.push({ entity, op: "create", recordId: id, data: { ...record } }); continue; }
      const data = {};
      for (const key of new Set([...Object.keys(was), ...Object.keys(record)])) {
        if (META.has(key) || same(was[key], record[key])) continue;
        data[key] = record[key] === undefined ? null : record[key];
      }
      if (Object.keys(data).length) changes.push({ entity, op: "update", recordId: id, data });
    }
    for (const id of old.keys()) if (!next.has(id)) changes.push({ entity, op: "delete", recordId: id });
  }
  return changes;
}

// The outbox with one more change, folded into an earlier change of the same
// record where that is safe. A change being sent right now (`locked`) is
// never folded into: what is on its way must stay what it was.
export function queueChange(outbox, change, locked = new Set()) {
  const mine = (item) => item.entity === change.entity && item.recordId === change.recordId;
  const indexes = outbox.map((item, i) => (mine(item) ? i : -1)).filter((i) => i >= 0);
  if (!indexes.length) return [...outbox, change];
  const last = outbox[indexes[indexes.length - 1]];
  if (change.op === "update") {
    if (locked.has(last.changeId) || last.op === "delete") return [...outbox, change];
    const at = indexes[indexes.length - 1];
    return outbox.map((item, i) => (i === at ? { ...item, data: { ...item.data, ...change.data } } : item));
  }
  if (change.op === "delete") {
    const anyLocked = indexes.some((i) => locked.has(outbox[i].changeId));
    // Created here and never sent: the server never hears of it.
    if (!anyLocked && outbox[indexes[0]].op === "create") return outbox.filter((item) => !mine(item));
    // Edits waiting for a record about to be deleted need not be sent.
    return [...outbox.filter((item) => !mine(item) || locked.has(item.changeId) || item.op !== "update"), change];
  }
  return [...outbox, change];
}

// The server copy with the outbox applied: what the screens show.
export function applyChanges(server = {}, outbox = []) {
  const store = copyStore(server);
  for (const change of outbox) {
    const list = store[change.entity] || (store[change.entity] = []);
    const at = list.findIndex((record) => record.id === change.recordId);
    if (change.op === "create") {
      if (at < 0) list.push({ ...change.data, id: change.recordId });
      else list[at] = { ...list[at], ...change.data, id: change.recordId };
    } else if (change.op === "update") {
      if (at >= 0) list[at] = { ...list[at], ...change.data };
    } else if (change.op === "delete" && at >= 0) {
      list.splice(at, 1);
    }
  }
  return store;
}

// How a failed send is handled. Appwrite errors carry the HTTP status as
// `code`; a request that never reached it (no network) carries none.
export function failureKind(error) {
  const code = Number(error?.code);
  if (!Number.isInteger(code) || code <= 0) return "offline";
  if (code === 401) return "session";
  if (code === 404) return "gone";
  if (code === 409) return "exists";
  if (code === 408 || code === 429 || code >= 500) return "retry";
  return "rejected";
}

export function createSyncedRecords({ storage, scope, remote, newId, entities = SYNCED_ENTITIES, now = () => Date.now() }) {
  if (!scope) throw fail("ACCOUNT_REQUIRED");
  const copyKey = `bakoor-account-v1:${scope}`;
  const outboxKey = `bakoor-outbox-v1:${scope}`;
  const readJson = (key, fallback) => { try { return JSON.parse(storage.get(key) || "null") ?? fallback; } catch { return fallback; } };

  let copy = readJson(copyKey, null);
  let outbox = readJson(outboxKey, []);
  let view = applyChanges(copy?.server, outbox);
  let state = outbox.length ? "pending" : "synced";
  let rejected = [];
  let running = null;
  let again = false;
  let wantPull = false;
  let counter = 0;
  const locked = new Set();
  const listeners = new Set();

  const status = () => ({ state, pending: outbox.length, rejected: rejected.length, pulledAt: copy?.pulledAt || null, hasCopy: Boolean(copy) });
  // `dataChanged`: the account read back differs; `wrote`: a change was made here.
  const emit = (dataChanged = false, wrote = false) => listeners.forEach((listener) => listener({ ...status(), dataChanged, wrote }));
  const saveOutbox = () => storage.set(outboxKey, JSON.stringify(outbox));
  const saveCopy = (next) => { copy = next; storage.set(copyKey, JSON.stringify(copy)); };
  const refresh = () => { view = applyChanges(copy?.server, outbox); };

  // The screens write whole stores (createLocalRecords); each write becomes
  // the changes it made.
  const local = createLocalRecords({
    read: () => copyStore(view),
    write: (next) => {
      for (const change of diffStores(view, next)) {
        outbox = queueChange(outbox, { ...change, changeId: `${now().toString(36)}-${(counter++).toString(36)}`, at: now() }, locked);
      }
      saveOutbox();
      refresh();
      if (state === "synced") state = "pending";
      emit(false, true);
    },
    newId,
  });

  async function pull() {
    const server = {};
    for (const entity of entities) server[entity] = await remote.list(entity);
    const changed = !same(copy?.server, server);
    saveCopy({ server, pulledAt: now() });
    refresh();
    return changed;
  }

  async function push() {
    while (outbox.length) {
      const change = outbox[0];
      locked.add(change.changeId);
      let accepted = true;
      try {
        if (change.op === "create") await remote.create(change.entity, { ...change.data, id: change.recordId });
        else if (change.op === "update") await remote.update(change.entity, change.recordId, change.data);
        else await remote.remove(change.entity, change.recordId);
      } catch (error) {
        const kind = failureKind(error);
        if (kind === "offline" || kind === "session" || kind === "retry") return kind;
        // gone (updated or deleted elsewhere) and exists (sent before, its
        // answer lost) are done; anything else the server refuses is set
        // aside, so one bad change never holds the rest back.
        if (kind === "rejected") {
          accepted = false;
          rejected = [...rejected, { entity: change.entity, op: change.op, code: Number(error.code), message: String(error.message || "") }];
        }
      } finally {
        locked.delete(change.changeId);
      }
      // The server holds it now, so the copy does too: it stays on screen
      // without reading the whole account again.
      if (accepted && copy) saveCopy({ ...copy, server: applyChanges(copy.server, [change]) });
      // What was sent may have gained edits meanwhile only as new changes
      // (it was locked), so it is removed by its id.
      outbox = outbox.filter((item) => item.changeId !== change.changeId);
      saveOutbox();
    }
    return "synced";
  }

  async function run({ pullAfter = true } = {}) {
    state = "syncing";
    emit();
    let dataChanged = false;
    try {
      const pushed = await push();
      if (pushed !== "synced") {
        state = pushed === "session" ? "session" : pushed === "retry" ? "pending" : "offline";
      } else {
        if (pullAfter || !copy) dataChanged = await pull();
        state = outbox.length ? "pending" : "synced";
      }
    } catch (error) {
      const kind = failureKind(error);
      state = kind === "session" ? "session" : kind === "offline" ? "offline" : "pending";
    }
    refresh();
    emit(dataChanged);
    return status();
  }

  // One sync at a time; a call during one runs once more after it. Sending
  // alone ({ pullAfter: false }, after a change) reads nothing back; a read
  // asked for by any call is not lost to a send-only run.
  function sync({ pullAfter = true } = {}) {
    if (pullAfter) wantPull = true;
    if (running) { again = true; return running; }
    running = (async () => {
      let result;
      do {
        again = false;
        const pullNow = wantPull;
        wantPull = false;
        result = await run({ pullAfter: pullNow });
      } while (again);
      running = null;
      return result;
    })();
    return running;
  }

  // The first read on this phone needs the account once.
  async function ready() {
    if (copy) return;
    await sync();
    if (!copy) throw fail("OFFLINE");
  }
  const after = (method) => async (...args) => { await ready(); return method(...args); };

  return {
    ...local,
    listRecords: after(local.listRecords),
    tasksFor: after(local.tasksFor),
    habitWeek: after(local.habitWeek),
    loadDayData: after(local.loadDayData),
    dayPlanRepository: (user) => {
      const repo = local.dayPlanRepository(user);
      return Object.fromEntries(Object.entries(repo).map(([name, value]) => [name, typeof value === "function" ? after(value) : value]));
    },
    sync,
    status,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    rejectedChanges: () => rejected.slice(),
    clearRejected() { rejected = []; emit(); },
    clear() {
      storage.remove(copyKey);
      storage.remove(outboxKey);
      copy = null;
      outbox = [];
      refresh();
      state = "synced";
      emit(true);
    },
  };
}
