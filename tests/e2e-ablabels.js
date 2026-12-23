// Labels bij de AB-lijnen (naam, afstand tot de kant, knelt) staan nooit over elkaar
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
fs.mkdirSync(path.join(__dirname, "uit"), { recursive: true });
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, ky = 110574, kx = 111320 * Math.cos(lat0 * Math.PI / 180);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const G = { type: "Polygon", coordinates: [[[0, 0], [200, 0], [200, 200], [0, 200], [0, 0]].map(p => ll(...p))] };
const q = { key: "v", gewas: "Gras", jaar: 2026, ha: Perceel.oppervlakteHa(G), bron: "online", geometry: G, oever: {}, alt: { geen: true } };
const bocht = Array.from({ length: 31 }, (_, i) => { const t = Math.PI * i / 30; return ll(100 + 12 * Math.cos(t), 60 + 12 * Math.sin(t)); });
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(), p = path.join(ROOT, new URL(u).pathname); return u.startsWith("https://app/") && fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    const zet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    zet("kaartNamen", [{ naam: "Jan", ts: 1, sel: [d.q] }]); zet("kaartNaamActief", "Jan"); zet("kaartTestSelectie", [d.q]); zet("kaartExpert", true);
    zet("kaartTestView", { lat: d.c[1], lon: d.c[0], z: 18 }); zet("kaartTrimble", { breedte: "6", bandAan: true }); zet("kaartMachines", [{ naam: "Zaaier", breedte: 6, rondes: 3 }]);
    zet("kaartTrekLijnen", d.lijnen); },
    { q, c: ll(100, 80), lijnen: [
      { id: "1", veld: "perceel 1", naam: "AB 1", a: ll(20, 0), b: ll(180, 0) },     // op de rand: melding "over de kant" precies onder de naam
      { id: "2", veld: "perceel 1", naam: "AB 2", a: ll(20, 100), b: ll(180, 100) }, // door het label van het perceel
      { id: "3", veld: "perceel 1", naam: "AB 3", a: ll(20, 102), b: ll(180, 102) }, // vlak naast AB 2
      { id: "4", veld: "perceel 1", naam: "Bocht 1", a: bocht[0], b: bocht[30], pts: bocht }] });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  const labels = () => p.$$eval("#map .leaflet-tooltip, #map .bandt, #map .knel", m => m.filter(e => getComputedStyle(e).visibility !== "hidden").map(e => { const b = e.getBoundingClientRect(); return { t: e.textContent, x: b.left, y: b.top, r: b.right, o: b.bottom }; }).filter(b => b.r > b.x));
  const dubbel = l => l.flatMap((a, i) => l.slice(i + 1).filter(b => a.x < b.r && a.r > b.x && a.y < b.o && a.o > b.y).map(b => a.t + " over " + b.t));
  await p.click("#tabTrek"); await p.waitForTimeout(500);
  let l = await labels(); console.log("   " + l.map(x => x.t).join(" | "));
  await p.screenshot({ path: path.join(__dirname, "uit", "ablabels.png"), clip: await p.$eval("#map", e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }) });
  ok(["perceel 1 · AB 1", "perceel 1 · AB 2", "perceel 1 · AB 3", "perceel 1 · Bocht 1"].every(n => l.some(x => x.t === n)), "alle namen staan er");
  ok(l.some(x => /over de kant/.test(x.t)) && l.some(x => /knelt/.test(x.t)), "over de kant en knelt staan er ook");
  ok(!dubbel(l).length, "geen labels over elkaar " + dubbel(l).join(", "));
  for (const knop of ["out", "out", "out", "in", "in", "in", "in"]) {
    await p.click(".leaflet-control-zoom-" + knop); await p.waitForTimeout(700);
    l = await labels(); ok(!dubbel(l).length, "zoom " + knop + ": geen labels over elkaar (" + l.length + " te zien) " + dubbel(l).join(", "));
  }
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
