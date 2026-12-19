// Waar knelt de bocht: rood op de kaart, label met de straal, knop Toon waar het knelt
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574;
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
// Krappe hoek: 100 m recht naar het noorden, kwart bocht met 14 m straal, 100 m naar het oosten (om de 2 m een punt)
const echt = (() => { const u = []; for (let y = 0; y < 100; y += 2) u.push([0, y]); for (let i = 0; i <= 11; i++) { const t = Math.PI - Math.PI / 2 * i / 11; u.push([14 + 14 * Math.cos(t), 100 + 14 * Math.sin(t)]); } for (let x = 16; x <= 114; x += 2) u.push([x, 114]); return u.map(p => ll(p[0], p[1])); })();
const ruim = Array.from({ length: 31 }, (_, i) => { const t = Math.PI / 2 * i / 30; return ll(300 * Math.cos(t), 300 * Math.sin(t)); });
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2 });
  await ctx.route("**/*", r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    return r.fulfill({ status: 404, body: "" });
  });
  await ctx.addInitScript(d => {
    if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "e", veld: "perceel 4", naam: "Bocht 1", a: d.e[0], b: d.e[d.e.length - 1], pts: d.e }, { id: "r", veld: "p9", naam: "Ruim", a: d.r[0], b: d.r[30], pts: d.r }]));
    localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d.e[0], b: d.e[3], s: "", links: false, k: "" }));
  }, { e: echt, r: ruim });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabPerc"); await p.click("#bVrij"); await p.click("#trimNaar"); await p.waitForTimeout(400);
  const rood = () => p.$$eval("svg path", ps => ps.filter(x => x.getAttribute("stroke") === "#e03131").length);
  const labels = await p.$$eval(".knel", e => e.map(x => x.textContent));
  console.log("   labels: " + labels.join(" | ") + "; rode stukken: " + await rood());
  ok(labels.length === 1 && /knelt · ± 1[3-5] m straal/.test(labels[0]) && await rood() >= 1, "krappe bocht: rood op de kaart bij de hoek, label ± 14 m; ruime bocht niet");
  ok(await p.$$eval("#trekLijst .knelknop", b => b.length) === 1, "knop Toon waar het knelt alleen bij de krappe bocht");
  await p.click("#trekLijst .knelknop"); await p.waitForTimeout(600);
  console.log("   " + await p.textContent("#trekHint"));
  ok(/te krap \(± 1[3-5] m straal, nodig ± 24 m\)/.test(await p.textContent("#trekHint")), "melding: straal en wat nodig is (maaier 3 × 9,5 = 24 m)");
  await p.screenshot({ path: path.join(__dirname, "uit", "knel.png"), clip: { x: 0, y: 0, width: 420, height: 520 } });
  await p.click("#trekMachBox summary"); await p.click("#trekMach .machrij button"); await p.waitForTimeout(300);
  ok((await p.$$(".knel")).length === 1, "zonder de trippel knelt het nog: Maiszaaier 6 × 3 vraagt 15 m");
  await p.click("#trekMach .machrij:nth-of-type(3) button"); await p.waitForTimeout(300);
  ok((await p.$$(".knel")).length === 0 && (await p.$$("#trekLijst .knelknop")).length === 0, "ook de maiszaaier weg: hoek ± 14 m past (spuit en div 3 meter vragen 13,5) → niks rood");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
