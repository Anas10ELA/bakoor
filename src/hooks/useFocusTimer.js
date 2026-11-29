import { useEffect, useRef, useState } from "react";
import { sessionElapsedSeconds, toggleSession } from "@/lib/countdown";

export function useFocusTimer({ initialSession, onCheckpoint } = {}) {
  const session = useRef(initialSession || { elapsedMs: 0, startedAt: Date.now() });
  const checkpoint = useRef(onCheckpoint);
  checkpoint.current = onCheckpoint;
  const [elapsedSeconds, setElapsedSeconds] = useState(() => sessionElapsedSeconds(session.current, Date.now()));
  const [running, setRunning] = useState(session.current.startedAt !== null);
  const readElapsed = () => sessionElapsedSeconds(session.current, Date.now());

  useEffect(() => {
    const refresh = () => { if (!document.hidden) setElapsedSeconds(sessionElapsedSeconds(session.current, Date.now())); };
    const timer = running ? window.setInterval(refresh, 1000) : null;
    const flush = () => checkpoint.current?.(session.current);
    const persistenceTimer = window.setInterval(flush, 5000);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      if (timer !== null) window.clearInterval(timer);
      window.clearInterval(persistenceTimer);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [running]);

  const toggle = () => {
    const now = Date.now();
    const next = toggleSession(session.current, now);
    if (checkpoint.current?.(next) === false) return;
    session.current = next;
    setElapsedSeconds(sessionElapsedSeconds(session.current, now));
    setRunning(session.current.startedAt !== null);
  };
  return { elapsedSeconds, running, toggle, readElapsed, readSession: () => ({ ...session.current }) };
}
