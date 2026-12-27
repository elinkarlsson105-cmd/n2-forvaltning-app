// Gör att appen startar utan täckning. Nätet används först, så en ny version syns direkt.
const CACHE = "n2-besiktning-1";
const FILER = ["index.html", "stil.css", "konfig.js", "mall.js", "lagring.js", "pdf.js", "app.js", "vendor/jspdf.umd.min.js", "vendor/supabase.js", "fonts/cormorant-600-italic.ttf", "bilder/logga-guld.png", "bilder/favicon.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILER)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("n2-besiktning-") && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request, { signal: AbortSignal.timeout(6000) }); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (x) { return (await c.match(e.request, { ignoreSearch: true })) || Response.error(); }
  })());
});
