// Bochtcontrole per vaste machine
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574, ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const boog = r => Array.from({ length: 31 }, (_, i) => { const t = Math.PI / 2 * i / 30; return ll(r * Math.cos(t), r * Math.sin(t)); });
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 2, colorScheme: "dark" });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "a", veld: "p1", naam: "Ruim", a: d.a[0], b: d.a[30], pts: d.a }, { id: "b", veld: "p1", naam: "Krap", a: d.b[0], b: d.b[30], pts: d.b }]));
    localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d.a[0], b: d.a[30], s: "", links: false, k: "" })); }, { a: boog(150), b: boog(20) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabPerc"); await p.click("#bVrij"); await p.click("#trimNaar"); await p.waitForTimeout(300);
  let meta = await p.$$eval("#trekLijst li .meta", m => m.map(x => x.textContent)); meta.forEach(m => console.log("   " + m));
  ok(/trippel 9,5 m × 3 ✓ · Spuit 27 m × 1 ✓ · Maiszaaier 6 m × 3 ✓ · div 3 meter 3 m × 5 ✓$/.test(meta[0]), "ruime bocht (150 m): alles ✓");
  ok(/trippel 9,5 m × 3 ✗ te krap \(max 2\) · Spuit 27 m × 1 ✓ · Maiszaaier 6 m × 3 ✓ · div 3 meter 3 m × 5 ✓ \(binnenkant; buitenkant gaat altijd\)/.test(meta[1]), "krappe bocht (± 20 m): maaier max 2, spuit en 3 m goed");
  // machine aanpassen: spuit 3 rondes → ✗ bij de krappe
  await p.click("#trekMachBox summary"); await p.waitForTimeout(100);
  await p.fill("#trekMach .machrij:nth-of-type(3) input[aria-label='Rondes naar binnen']", "2"); await p.waitForTimeout(100);
  meta = await p.$$eval("#trekLijst li .meta", m => m.map(x => x.textContent));
  ok(/Spuit 27 m × 2 ✗ te krap \(max 1\)/.test(meta[1]), "spuit 2 rondes: bij de krappe te krap (max 1)");
  // machine erbij
  await p.click("#trekMachErbij"); await p.keyboard.type("Schoffel"); await p.fill("#trekMach .machrij:last-child input[aria-label='Breedte in m']", "6"); await p.waitForTimeout(100);
  meta = await p.$$eval("#trekLijst li .meta", m => m.map(x => x.textContent));
  ok(/Schoffel 6 m × 1 ✓/.test(meta[1]), "machine erbij (Schoffel 6 m × 1)");
  const r = await p.$eval("#trekMachBox", e => { const q = e.getBoundingClientRect(); return { x: q.x - 8, y: q.y + scrollY - 8, width: q.width + 16, height: q.height + 16 }; });
  await p.screenshot({ path: path.join(__dirname, "uit", "machines.png"), clip: r, fullPage: true });
  await p.reload(); await p.waitForTimeout(1200); await p.click("#tabPerc"); if (!(await p.isVisible("#trimNaar"))) await p.click("#bVrij"); await p.click("#trimNaar"); await p.waitForTimeout(300);
  meta = await p.$$eval("#trekLijst li .meta", m => m.map(x => x.textContent));
  ok(/Spuit 27 m × 2/.test(meta[1]) && /Schoffel 6 m × 1/.test(meta[1]), "na herladen bewaard");
  // alles weg: dan weer de tekst met de breedte
  await p.click("#trekMachBox summary"); for (let i = 0; i < 5; i++) { await p.click("#trekMach .machrij button"); await p.waitForTimeout(50); }
  meta = await p.$$eval("#trekLijst li .meta", m => m.map(x => x.textContent));
  ok(/gaan aan de binnenkant \d+ gangen goed/.test(meta[1]), "geen machines: weer de tekst met het vakje Breedte");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
