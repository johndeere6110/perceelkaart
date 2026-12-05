// Perceelkaart service worker: nodig om als app te installeren, en de app zelf werkt ook zonder bereik.
// PDOK-gegevens gaan er niet doorheen; percelen bewaart perceel.js zelf.
// Kaarttegels: alleen als ze offline bewaard zijn (knop bij een naam), komen ze uit de eigen tegelcache.
const CACHE = "perceelkaart-v196";
// Begint bewust niet met "perceelkaart-" of "zaaihulp-": die caches worden bij een update opgeruimd
const TEGELS = "tegels-perceelkaart";
const TEGEL = /^https:\/\/service\.pdok\.nl\/.*\/EPSG:3857\/\d+\/\d+\/\d+\.(png|jpeg)$/;
const SHELL = ["./", "./index.html", "./installeren.html", "./vendor/qrcodejs/qrcode.min.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./perceel.js",
  "./vendor/leaflet/leaflet.js", "./vendor/leaflet/leaflet.css", "./vendor/polygon-clipping/polygon-clipping.umd.min.js",
  "./fonts/barlow-latin-400-normal.woff2", "./fonts/barlow-latin-500-normal.woff2", "./fonts/barlow-latin-600-normal.woff2",
  "./fonts/barlow-semi-condensed-latin-500-normal.woff2", "./fonts/barlow-semi-condensed-latin-700-normal.woff2", "./beheer.html", "./beheer.webmanifest", "./beheer-192.png", "./beheer-512.png", "./beheer-touch.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  // Alleen eigen oude caches opruimen: de Zaaihulp staat op hetzelfde domein
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("perceelkaart-") && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Eigen bestanden: eerst netwerk (altijd de nieuwste versie), anders uit de cache
self.addEventListener("fetch", e => {
  if (e.request.method === "GET" && TEGEL.test(e.request.url)) {
    e.respondWith(caches.match(e.request.url, { cacheName: TEGELS }).catch(() => null).then(m => m || fetch(e.request)));
    return;
  }
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request.url, { cache: "no-cache", redirect: e.request.mode === "navigate" ? "manual" : "follow" })
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || caches.match("./index.html")))
  );
});

// Pushmeldingen (alleen de beheerapp, beheer.html, schrijft zich in): de push zelf is leeg. Haal de tekst op bij het
// groepsscript (adres en beheercode staan in de cache "pk-beheer-push", gezet door beheer.html) en laat hem zien.
self.addEventListener("push", e => e.waitUntil(toonBeheer()));
async function toonBeheer() {
  let getoond = 0;
  try {
    const c = await caches.open("pk-beheer-push"), r = await c.match("config"), cfg = r && await r.json();
    if (cfg && cfg.url && cfg.beheer) {
      const res = await fetch(cfg.url + "?beheer=" + encodeURIComponent(cfg.beheer) + "&berichten=" + (cfg.laatst || 0), { cache: "no-store" });
      const j = await res.json();
      for (const b of (j && j.berichten || []).slice(-4)) {
        await self.registration.showNotification(b.titel || "Groepsbeheer", { body: b.tekst || "", tag: b.id, icon: "beheer-192.png", badge: "beheer-192.png", data: { url: "./beheer.html" + (b.app ? "?app=" + encodeURIComponent(b.app) : "") } });
        getoond++; cfg.laatst = Math.max(cfg.laatst || 0, b.t || 0);
      }
      if (getoond) await c.put("config", new Response(JSON.stringify(cfg), { headers: { "Content-Type": "application/json" } }));
    }
  } catch (err) {}
  if (!getoond) await self.registration.showNotification("Perceelkaart-groep", { body: "Er is iets nieuws in de groep. Tik om te kijken.", tag: "pk-beheer", icon: "beheer-192.png", badge: "beheer-192.png", data: { url: "./beheer.html" } });
}
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const doel = new URL((e.notification.data && e.notification.data.url) || "./beheer.html", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(lijst => {
    const w = lijst.find(c => c.url.split("?")[0] === doel.split("?")[0]);
    return w ? w.navigate(doel).then(x => (x || w).focus()).catch(() => w.focus()) : self.clients.openWindow(doel);
  }));
});
