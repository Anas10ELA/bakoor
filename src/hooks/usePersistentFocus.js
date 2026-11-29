import { useEffect, useRef, useState } from "react";
import { createFocusMemory } from "@/lib/focusMemory";
import { toggleSession } from "@/lib/countdown";

export function usePersistentFocus({ scope, ready, saved }) {
  const [active, setActive] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [error, setError] = useState(null);
  const activeRef = useRef(null);
  const store = () => createFocusMemory(localStorage, scope);
  const setCurrent = (record) => { activeRef.current = record; setActive(record); };

  useEffect(() => {
    if (!ready) return;
    const read = () => {
      try {
        const record = store().read();
        if (activeRef.current && record?.run_id === activeRef.current.run_id) return;
        setCurrent(null);
        setRecovery(record);
        setError(null);
      } catch (failure) { setError(failure); }
    };
    read();
    const onStorage = (event) => { if (!event.key || event.key === store().key) read(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [scope, ready]);

  const discard = (record = activeRef.current || recovery) => {
    if (!record) return true;
    try {
      store().remove(record);
      setCurrent(null);
      setRecovery(null);
      setError(null);
      return true;
    } catch (failure) { setError(failure); return false; }
  };

  useEffect(() => {
    const record = activeRef.current || recovery;
    if (record && saved?.plan_date === record.plan_date && saved.snapshot.completed_ids.includes(record.block.id)) discard(record);
  }, [saved?.operation_id, recovery?.id]);

  return {
    active, recovery, error,
    start(block, date, operationId) {
      try {
        const previous = store().read();
        if (previous) { setRecovery(previous); return; }
        const record = store().start(block, date, operationId);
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
        const record = store().checkpoint(activeRef.current, timer);
        activeRef.current = record;
        setError(null);
        return true;
      } catch (failure) { setError(failure); return false; }
    },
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
