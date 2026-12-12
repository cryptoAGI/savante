// SPDX-License-Identifier: MIT
// Lets the installed page open without a connection. The network always comes first, so an installed copy is never older
// than it has to be; the kept copy answers only when the network does not. The model is not here: browseml.js keeps it.
const CACHE = "savante-page-1";
const ours = (url) => { const u = new URL(url); return u.origin === location.origin || u.origin === "https://cdn.jsdelivr.net"; };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.allSettled([...new Set(e.data?.keep || [])].map((u) => new URL(u, location.href).href).filter(ours).map((u) => c.add(u)));
  e.ports[0]?.postMessage("kept");
})()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !ours(e.request.url)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return r; }
    catch (err) { const kept = await c.match(e.request, { ignoreSearch: e.request.mode === "navigate" }); if (kept) return kept; throw err; }
  })());
});
