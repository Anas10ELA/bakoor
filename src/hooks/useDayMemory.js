import { useCallback, useEffect, useRef, useState } from "react";
import { openDayPlanRepository } from "@/api/dayPlanRepository";
import { createPlanOutbox, memoryScope } from "@/lib/planOutbox";
import { looksOffline, readCachedPlan, writeCachedPlan } from "@/lib/offlineSnapshot";
import { logSaveError } from "@/lib/saveError";
import { sameIds } from "@/lib/dayMemory";

// When a plan change happened: a local entry's own time, or the time the
// server stored a revision (its dates come without a zone and are UTC).
function recordedAt(item) {
  const value = item?.request?.event?.recorded_at || item?.queued_at || item?.created_date || item?.event?.recorded_at;
  if (!value) return 0;
  const text = String(value);
  const time = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text}Z`);
  return Number.isFinite(time) ? time : 0;
}

// Resolves after the browser has painted the current frame (a frame, then a
// task), or at once where there is no frame loop (tests, background tab).
function afterPaint() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function" || typeof document === "undefined" || document.hidden) { setTimeout(resolve, 0); return; }
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

export function useDayMemory({ date, isDemo, isShowcase = false, userId, ready, onRestore }) {
  const scope = memoryScope(isDemo, userId, isShowcase ? "showcase" : undefined);
  const storage = isShowcase ? window.sessionStorage : window.localStorage;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [saved, setSaved] = useState(null);
  const [drafts, setDrafts] = useState([]);
  const [pendingEntries, setPendingEntries] = useState([]);
  const [durable, setDurable] = useState(true);
  const [pendingDates, setPendingDates] = useState([]);
  const context = useRef({ date, scope, ready });
  context.current = { date, scope, ready };
  const restore = useRef(onRestore);
  restore.current = onRestore;
  const head = useRef(null);
  const pending = useRef([]);
  const busy = useRef(false);
  const generation = useRef(0);
  const persistRef = useRef(null);
  // Saves made while one is still on its way wait in line (in order) instead
  // of being dropped, so the screen can show a change at once and let the
  // account catch up. `queued` tells restore that newer changes are coming.
  const queue = useRef(Promise.resolve());
  const queued = useRef(0);
  const failed = useRef(false);
  const outbox = () => createPlanOutbox(storage, scope);
  const setPending = (entries) => { pending.current = entries; setPendingEntries(entries); };

  const reload = useCallback(async () => {
    if (busy.current) return;
    const token = ++generation.current;
    const current = () => token === generation.current && context.current.date === date && context.current.scope === scope && context.current.ready;
    setLoading(true);
    setError(null);
    setConflicts([]);
    setDrafts([]);
    let repo;
    let flush = null;
    try {
      const allEntries = outbox().list();
      setPendingDates([...new Set(allEntries.map((entry) => entry.request.plan_date))].filter((day) => day !== date).sort());
      const entries = allEntries.filter((entry) => entry.request.plan_date === date);
      // Reload must not discard a request whose device write failed.
      const combined = [...entries, ...pending.current.filter((entry) => entry.scope === scope && entry.request.plan_date === date && !entries.some((stored) => stored.request.operation_id === entry.request.operation_id))];
      setPending(combined);
      setDurable(combined.every((entry) => entries.some((stored) => stored.request.operation_id === entry.request.operation_id)));
      let heads;
      try {
        repo = await openDayPlanRepository({ isDemo, isShowcase, storage, userId, isCurrent: current });
        heads = await repo.load(date);
      } catch (failure) {
        // Offline: show the plan last seen on this device (or none), read
        // only, with a calm "offline" note instead of a save error.
        if (isDemo || !looksOffline(failure)) throw failure;
        const cached = readCachedPlan(storage, scope, date);
        if (!current()) return;
        head.current = cached;
        setSaved(cached);
        restore.current(cached);
        setError(Object.assign(new Error("OFFLINE_READ_ONLY"), { code: "OFFLINE_READ_ONLY" }));
        return;
      }
      if (!current()) return;
      if (!isDemo && heads.length === 1) writeCachedPlan(storage, scope, date, heads[0]);
      head.current = null;
      setSaved(null);
      if (heads.length > 1) {
        setConflicts(heads);
        setDrafts(combined.filter((entry) => !heads.some((record) => record.operation_id === entry.request.operation_id)).map((entry) => ({ ...entry.request, unsaved: true })));
      }
      else {
        head.current = heads[0] || null;
        setSaved(heads[0] || null);
        restore.current(heads[0] || null);
      }
      let waiting = combined;
      if (combined.length && heads.length <= 1) {
        // A change kept on this device but not yet on the account (an earlier
        // failure, e.g. the server refusing it) is settled once on opening,
        // instead of leaving the whole day locked until the person finds the
        // Retry button: dropped when the account already has it or something
        // newer, otherwise sent again on top of the account's current plan.
        const serverHead = heads[0] || null;
        const ids = combined.map((entry) => entry.request.operation_id);
        const last = combined.at(-1);
        const parents = serverHead ? [serverHead.operation_id] : [];
        const stale = serverHead && (ids.includes(serverHead.operation_id) || recordedAt(last) <= recordedAt(serverHead));
        if (stale) {
          outbox().discard(ids);
          waiting = [];
          setPending([]);
          setDurable(true);
        } else if (sameIds(last.request.parent_ids, parents)) flush = last;
        else flush = { request: { ...last.request, operation_id: crypto.randomUUID(), parent_ids: parents }, supersedes: ids };
      }
      if (waiting.length) setError(Object.assign(new Error("PENDING_PLAN"), { code: "PENDING_PLAN" }));
    } catch (failure) { if (current()) setError(failure); }
    finally { repo?.close(); if (current()) setLoading(false); }
    if (flush && current()) await persistRef.current(flush.request, flush.supersedes);
  }, [date, scope, isDemo, isShowcase, userId]);

  useEffect(() => {
    head.current = null;
    pending.current = [];
    setPendingEntries([]);
    setSaved(null);
    setLoading(true);
    if (ready) reload();
    return () => { generation.current++; };
  }, [reload, ready]);

  const persist = async (request, supersedes = []) => {
    if (busy.current || !ready) return null;
    const token = generation.current;
    const current = () => token === generation.current && context.current.date === date && context.current.scope === scope && context.current.ready;
    busy.current = true;
    setSaving(true);
    setError(null);
    let repo;
    let entry = { scope, request, supersedes };
    try {
      entry = outbox().put(request, supersedes);
      setPending(outbox().list(date));
      setDurable(true);
      repo = await openDayPlanRepository({ isDemo, isShowcase, storage, userId, isCurrent: current });
      const execute = () => repo.save(request);
      const record = navigator.locks ? await navigator.locks.request(`bakoor-plan-${scope}-${date}`, execute) : await execute();
      if (!current()) return null;
      outbox().acknowledge(entry, record);
      if (!isDemo) writeCachedPlan(storage, scope, date, record);
      const allEntries = outbox().list();
      setPendingDates([...new Set(allEntries.map((item) => item.request.plan_date))].filter((day) => day !== date).sort());
      const remaining = allEntries.filter((item) => item.request.plan_date === date);
      setPending(remaining);
      head.current = record;
      setSaved(record);
      setConflicts([]);
      setDrafts([]);
      failed.current = false;
      restore.current(record, { newerComing: queued.current > 0 });
      if (remaining.length) setError(Object.assign(new Error("PENDING_PLAN"), { code: "PENDING_PLAN" }));
      return record;
    } catch (failure) {
      if (!current()) return null;
      let entries;
      try {
        entries = outbox().list(date);
        const exists = entries.some((item) => item.request.operation_id === request.operation_id);
        setDurable(exists);
        if (!exists) entries.push(entry);
      } catch { entries = [entry]; setDurable(false); }
      setPending(entries);
      failed.current = true;
      logSaveError("day plan save", failure);
      if (failure.code === "PLAN_CONFLICT") {
        setConflicts(failure.heads);
        setDrafts(entries.filter((item) => !failure.heads.some((record) => record.operation_id === item.request.operation_id)).map((item) => ({ ...item.request, unsaved: true })));
      }
      setError(failure);
      return null;
    } finally { repo?.close(); busy.current = false; if (current()) setSaving(queued.current > 0); }
  };

  // reload() is memoised; it reaches the latest persist (and its `ready`).
  persistRef.current = persist;

  return {
    scope, loading, saving, error, conflicts, saved, drafts, pendingEntries, pendingDates, durable, reload,
    async save(snapshot, event = { type: "update" }) {
      if (loading || error || conflicts.length) return null;
      // A local change still waiting from before (not the one being sent now)
      // must be settled first.
      if (!busy.current && queued.current === 0 && pending.current.length) return null;
      const recorded_at = new Date().toISOString();
      queued.current += 1;
      failed.current = false;
      // Shown as saving from the moment it is queued, not only once it starts,
      // so the status never says "saved" while a change is still waiting.
      setSaving(true);
      const run = queue.current.then(async () => {
        queued.current -= 1;
        // Wait for the frame that shows the change, so the device write and
        // the request never delay what the person sees.
        await afterPaint();
        // A failed save ahead in line keeps the later ones on this device's
        // screen only; Retry/reload settles them from the saved copy.
        if (failed.current) { if (queued.current === 0) setSaving(false); return null; }
        return persist({ plan_date: date, parent_ids: head.current ? [head.current.operation_id] : [], operation_id: crypto.randomUUID(), snapshot, event: { ...event, recorded_at } });
      });
      queue.current = run.catch(() => null);
      return run;
    },
    // Reload settles a waiting local change against the account's current
    // plan (sends it, rebases it, or drops it when already saved) instead of
    // resending a copy whose parent may be out of date.
    retry: () => reload(),
    resolve: (record) => persist({ plan_date: date, parent_ids: conflicts.map((item) => item.operation_id), operation_id: crypto.randomUUID(), snapshot: record.snapshot, event: { type: "resolve_conflict", recorded_at: new Date().toISOString() } }, pending.current.map((entry) => entry.request.operation_id)),
  };
}
