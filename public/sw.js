// Bakoor service worker: lets the app open without a connection and shows
// reminders the open app schedules. It only caches this site's own files;
// account data (Appwrite) and prayer times (api.aladhan.com) are other origins
// and are never stored here (prayer times have their own cache in the app).
const VERSION = "bakoor-shell-v6";
// AUDIT.md A-09: the small images the screens show (the 512/192 PNGs stay for
// the manifest and notifications, and are cached when first used).
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/brand/bakoor-mark-192.webp", "/brand/bakoor-icon-192.webp", "/brand/favicon-64.png"];

// The page's own scripts and styles (hashed names under /assets/) are read
// from index.html and saved at install, so the app opens offline right after
// the first visit, not only after a second one.
async function shellWithAssets() {
  try {
    const html = await (await fetch("/index.html", { cache: "no-store" })).text();
    const assets = new Set(html.match(/\/assets\/[^"'\s)]+/g) || []);
    // Screens loaded on demand (sleep, day fingerprint, sign-in) are named
    // inside the main scripts.
    for (const script of [...assets].filter((url) => url.endsWith(".js"))) {
      try {
        const code = await (await fetch(script)).text();
        (code.match(/assets\/[\w.-]+\.(?:js|css)/g) || []).forEach((name) => assets.add(`/${name}`));
        // Chunks imported relative to the script ("./SleepCalculator-x.js").
        (code.match(/\.\/[\w.-]+\.(?:js|css)/g) || []).forEach((name) => assets.add(`/assets/${name.slice(2)}`));
      } catch { /* that screen loads when first opened online */ }
    }
    // Files the styles point to (the bundled fonts), so text looks the same offline.
    for (const sheet of [...assets].filter((url) => url.endsWith(".css"))) {
      try {
        const css = await (await fetch(sheet)).text();
        (css.match(/\/assets\/[\w.-]+\.woff2/g) || []).forEach((name) => assets.add(name));
      } catch { /* fetched on first use instead */ }
    }
    return [...SHELL, ...assets];
  } catch {
    return SHELL;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([caches.open(VERSION), shellWithAssets()])
      // One missing file must not stop the rest from being saved.
      .then(([cache, urls]) => Promise.allSettled(urls.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("bakoor-shell-") && key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // The account service (and «المتابعة عبر Google», which leaves through
  // /api/apps/auth/login) is never answered from here, online or not.
  if (url.pathname.startsWith("/api/")) return;

  // Pages: the network first (always the newest app), the saved shell offline.
  // Standalone pages (privacy.html) are kept under their own path, so they
  // never replace the app's saved shell.
  if (request.mode === "navigate" && url.pathname.endsWith(".html") && url.pathname !== "/index.html") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(url.pathname, copy));
          }
          return response;
        })
        .catch(() => caches.match(url.pathname, { ignoreVary: true }).then((cached) => cached || Response.error()))
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put("/index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("/index.html", { ignoreVary: true }).then((cached) => cached || caches.match("/", { ignoreVary: true })))
    );
    return;
  }

  // Built files have content hashes in their names, so a saved copy never
  // goes stale: serve it from the cache, fetch and save it the first time.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/brand/") || url.pathname === "/manifest.webmanifest") {
    // ignoreVary: the page's script requests carry an Origin header that the
    // copies saved at install did not, which must not hide them.
    event.respondWith(
      caches.match(request, { ignoreVary: true }).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      }))
    );
  }
});

// Tapping a reminder opens (or focuses) the app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) return open.focus();
      return self.clients.openWindow(target);
    })
  );
});
