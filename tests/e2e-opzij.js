// Lijn opzij: rechte lijn en bocht naar binnen/buiten, krappe bocht melden, lussen eruit
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180, ky = 110574, kx = 111320 * Math.cos(f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky], xy = c => [(c[0] - lon0) * kx, (c[1] - lat0) * ky];
const boog = (r, n) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI / 2 * i / n; return [r * Math.cos(t), r * Math.sin(t)]; }); // 0° (oost) → 90° (noord), tegen de klok
const sector = [[0, 0]].concat(boog(120, 40)).map(p => ll(...p)); sector.push(ll(0, 0));
const vierkant = [[200, 0], [400, 0], [400, 200], [200, 200], [200, 0]].map(p => ll(...p));
const G = c => ({ type: "Polygon", coordinates: [c] });
const Q = (key, c) => ({ key, gewas: "Gras", jaar: 2026, ha: Perceel.oppervlakteHa(G(c)), bron: "online", geometry: G(c), oever: {}, alt: { geen: true } });
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  const boogPts = boog(120, 30).map(p => ll(...p)); // langs de ronde rand van de sector (binnen = naar het middelpunt)
  const hoek = [[-100, -60], [-100, -10], [-50, -10]].map(p => ll(...p)); // scherpe hoek, los
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Jan", ts: 1, sel: [d.q1, d.q2] }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Jan"));
    localStorage.setItem("kaartTestSelectie", JSON.stringify([d.q1, d.q2])); localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 15 }));
    localStorage.setItem("kaartTrimble", JSON.stringify({ breedte: "27" })); localStorage.setItem("kaartMachines", "[]");
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([
      { id: "r", wie: "Jan", veld: "perceel 2", naam: "AB 1", a: d.oa, b: d.ob },
      { id: "b", wie: "Jan", veld: "perceel 1", naam: "Bocht 1", a: d.bp[0], b: d.bp[d.bp.length - 1], pts: d.bp },
      { id: "h", wie: "Jan", veld: "los", naam: "Hoek", a: d.h[0], b: d.h[2], pts: d.h }])); },
    { q1: Q("s", sector), q2: Q("v", vierkant), c: ll(150, 80), oa: ll(400, 20), ob: ll(400, 180), bp: boogPts, h: hoek });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(300);
  const meta = await p.$$eval("#trekLijst li .meta", m => m.map(x => x.textContent));
  console.log("   " + meta.join(" | "));
  ok(/krapste bocht ± 11[5-9] m straal: met 27 m werkbreedte gaan aan de binnenkant 3 gangen goed \(bocht dan nog 3\d m straal\), de volgende wordt te krap/.test(meta[1]) && /te krap om met 27 m/.test(meta[2]), "bocht r=120 (± 117), breedte 27: 3 gangen goed; scherpe hoek: te krap");
  const lijnen = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen")));
  const opzij = async (i, m, knop) => { await p.click(`#trekLijst li:nth-child(${i}) button[aria-label='Lijn opzij verschuiven']`); await p.fill("#trekOpzijM", m); await p.click(`#trekLijst .opzijrij .btn:has-text('${knop}')`); await p.waitForTimeout(200); };
  // rechte lijn op de oostkant van het vierkant, 16,5 naar binnen = west
  await p.click(`#trekLijst li:nth-child(1) button[aria-label='Lijn opzij verschuiven']`); await p.waitForTimeout(100);
  ok(await p.isVisible("#trekLijst .opzijrij .btn:has-text('Naar binnen')"), "perceel bekend: knoppen Naar binnen / Naar buiten");
  await p.fill("#trekOpzijM", "16,5"); await p.click("#trekLijst .opzijrij .btn:has-text('Naar binnen')"); await p.waitForTimeout(200);
  let L = await lijnen(); let n = L[1];
  ok(n.naam === "AB 1 offset 16,5 m" && n.veld === "perceel 2" && Math.abs(xy(n.a)[0] - 383.5) < 0.05 && Math.abs(xy(n.b)[0] - 383.5) < 0.05, "rechte lijn 16,5 m naar binnen (x " + xy(n.a)[0].toFixed(2) + "), naam " + n.naam);
  ok(/offset 16,5 m naar binnen van AB 1$/.test(await p.textContent("#trekLijst li:nth-child(2) .meta")), "lijst: offset 16,5 m naar binnen van AB 1");
  console.log("   " + await p.textContent("#trekHint"));
  // bocht naar binnen 16,5 → straal 103,5
  await opzij(3, "16,5", "Naar binnen"); L = await lijnen(); n = L.find(x => x.naam === "Bocht 1 offset 16,5 m");
  const st = n && n.pts.map(c => Math.hypot(...xy(c)));
  ok(n && Math.max(...st.map(r => Math.abs(r - 103.5))) < 0.3, "bocht 16,5 m naar binnen: straal " + (st ? Math.min(...st).toFixed(2) + "–" + Math.max(...st).toFixed(2) : "?"));
  console.log("   " + await p.textContent("#trekHint"));
  await opzij(3, "16,5", "Naar buiten"); L = await lijnen(); n = L.find(x => x.naam === "Bocht 1 offset 16,5 m (2)");
  const st2 = n && n.pts.map(c => Math.hypot(...xy(c)));
  ok(n && Math.max(...st2.map(r => Math.abs(r - 136.5))) < 0.3, "bocht 16,5 m naar buiten: straal " + (st2 ? Math.min(...st2).toFixed(2) + "–" + Math.max(...st2).toFixed(2) : "?") + ", naam " + (n && n.naam));
  // scherpe hoek (los, geen perceel): links/rechts; binnenkant van de hoek = rechts (rijrichting noord dan oost)
  const iH = (await lijnen()).findIndex(x => x.id === "h") + 1;
  await p.click(`#trekLijst li:nth-child(${iH}) button[aria-label='Lijn opzij verschuiven']`); await p.waitForTimeout(100);
  ok(await p.isVisible("#trekLijst .opzijrij .btn:has-text('Rechts')"), "zonder perceel: Links / Rechts");
  await p.fill("#trekOpzijM", "10"); await p.click("#trekLijst .opzijrij .btn:has-text('Rechts')"); await p.waitForTimeout(200);
  n = (await lijnen()).find(x => x.naam === "Hoek offset 10 m");
  const orig = [[-100, -60], [-100, -10], [-50, -10]];
  const afst = q => Math.min(...[0, 1].map(k => { const a = orig[k], b = orig[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] + t * dx - q[0], a[1] + t * dy - q[1]); }));
  const pq = n ? n.pts.map(xy) : [];
  let kruis = 0; for (let i = 0; i + 1 < pq.length; i++) for (let j = i + 2; j + 1 < pq.length; j++) { const [a, b, c, d] = [pq[i], pq[i + 1], pq[j], pq[j + 1]]; const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]), d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]); if (d1 * d2 < 0 && d3 * d4 < 0) kruis++; }
  const minA = pq.length ? Math.min(...pq.map(afst)) : 0;
  ok(n && kruis === 0 && minA > 9.3, "scherpe hoek 10 m naar binnen: geen lus (" + kruis + " kruisingen), overal ≥ " + minA.toFixed(2) + " m van de oude lijn, " + pq.length + " punten");
  if (n) console.log("   hoek-lijn begint " + pq[0].map(v => v.toFixed(1)) + " eindigt " + pq[pq.length - 1].map(v => v.toFixed(1)));
  await p.screenshot({ path: path.join(__dirname, "uit", "opzij.png"), fullPage: true });
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
