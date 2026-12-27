// Online immer die aktuelle Fassung vom Server, am Zwischenspeicher des Browsers vorbei.
// Offline ein vollständiger, zueinander passender Satz Dateien. V bei jeder Änderung erhöhen.
const V = "1.8.1", C = "calorifit-" + V;
const FILES = ["./", "app.js?v=" + V, "lebensmittel.js?v=" + V, "produkte.csv?v=" + V, "zxing.min.js?v=0.21.3", "lexend.woff2", "manifest.webmanifest", "icon-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && (k === "kalorien-app" || k.startsWith("calorifit-"))).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const cached = () => caches.open(C).then(c => e.request.mode === "navigate" ? c.match("./") : c.match(e.request)).then(r => r || Response.error());
  e.respondWith((e.request.mode === "navigate" ? fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(e.request, { cache: "no-cache" })).catch(cached));
});
