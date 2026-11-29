// Registers the service worker that lets Bakoor open offline and show
// reminders. Only in a production build served over HTTPS (or localhost
// preview), never in the Vite dev server, where it would cache stale code.
export function registerServiceWorker({ production = import.meta.env.PROD } = {}) {
  if (!production || typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const secure = window.isSecureContext || ["localhost", "127.0.0.1"].includes(window.location.hostname);
  if (!secure) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is a bonus; the app works the same without it.
    });
  });
}

// The registration used to show reminders, when there is one.
export async function serviceWorkerRegistration() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) || null;
  } catch {
    return null;
  }
}
