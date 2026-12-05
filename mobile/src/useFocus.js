import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canResumeFocus, createFocusMemory } from "@/lib/focusMemory";
import { toggleSession } from "@/lib/countdown";
import { memoryScope } from "@/lib/planOutbox";
import { newId } from "./backend";
import { storage } from "./prayerTimes";

// The phone's store with the methods the shared focus memory reads.
const focusStore = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => { storage.remove(key); },
};

// Focus mode (the website's usePersistentFocus): one session at a time, kept
// on the phone so closing the app never loses it. It comes back as a saved
// session to resume, counted only up to its last checkpoint.
export function useFocus(user, day) {
  const [active, setActive] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [error, setError] = useState(null);
  const activeRef = useRef(null);
  const scope = memoryScope(false, user.$id);
  const store = useCallback(() => createFocusMemory(focusStore, scope, newId), [scope]);
  const setCurrent = (record) => { activeRef.current = record; setActive(record); };

  useEffect(() => {
    try {
      const record = store().read();
      if (activeRef.current && record?.run_id === activeRef.current.run_id) return;
      setCurrent(null);
      setRecovery(record);
      setError(null);
    } catch (failure) { setError(failure); }
  }, [store]);

  // The day as saved: the session may resume only into the same block.
  const saved = useMemo(() => (day.head
    ? { plan_date: day.date, snapshot: { completed_ids: [...day.completedIds], schedule: day.schedule } }
    : null), [day.head, day.date, day.completedIds, day.schedule]);

  const discard = useCallback((record = activeRef.current || recovery) => {
    if (!record) return true;
    try {
      store().remove(record);
      setCurrent(null);
      setRecovery(null);
      setError(null);
      return true;
    } catch (failure) { setError(failure); return false; }
  }, [store, recovery]);

  // A block finished (here or by a tick elsewhere) ends its saved session.
  useEffect(() => {
    const record = activeRef.current || recovery;
    if (record && saved?.plan_date === record.plan_date && saved.snapshot.completed_ids.includes(record.block.id)) discard(record);
  }, [saved, recovery, discard]);

  return {
    active, recovery, error,
    canResume: canResumeFocus(recovery, saved, day.today),
    // Only on today's approved, saved day.
    canStart: Boolean(day.head) && day.date === day.today && !day.saving && !day.conflicts.length,
    start(block) {
      if (!day.head || day.date !== day.today) return;
      try {
        const previous = store().read();
        if (previous) { setRecovery(previous); return; }
        const record = store().start(block, day.date, day.head.operation_id || "");
        setCurrent(record);
        setRecovery(null);
        setError(null);
      } catch (failure) { setError(failure); }
    },
    resume() {
      try { setCurrent(store().resume(recovery)); setRecovery(null); setError(null); }
      catch (failure) { setError(failure); }
    },
    checkpoint(timer) {
      if (!activeRef.current) return false;
      try {
        activeRef.current = store().checkpoint(activeRef.current, timer);
        setError(null);
        return true;
      } catch (failure) { setError(failure); return false; }
    },
    // Leaving the focus screen pauses the session and keeps it to resume.
    suspend(timer) {
      if (!activeRef.current) return true;
      try {
        const paused = timer.startedAt === null ? timer : toggleSession(timer, Date.now());
        const record = store().checkpoint(activeRef.current, paused);
        setCurrent(null);
        setRecovery(record);
        setError(null);
        return true;
      } catch (failure) { setError(failure); return false; }
    },
    discard,
  };
}
