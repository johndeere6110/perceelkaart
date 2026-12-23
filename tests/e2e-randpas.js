// ✎ bij een bocht zonder knopen (langs de rand / verschoven): omzetten naar versleepbare punten
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574;
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky], xy = c => [(c[0] - lon0) * kx, (c[1] - lat0) * ky];
// recht 100 m naar het oosten, boog r=80 (90° linksom), 60 m recht naar het noorden; om de 2 m een punt (zoals Perceelgrens met bochten)
const M = [];
for (let x = 0; x < 100; x += 2) M.push([x, 0]);
for (let t = 0; t < 90; t += 1.5) { const a = (t - 90) * Math.PI / 180; M.push([100 + 80 * Math.cos(a), 80 + 80 * Math.sin(a)]); }
for (let y = 80; y <= 140; y += 2) M.push([180, y]);
const pts = M.map(p => ll(...p));
function afst(P, q) {
  let d = Infinity;
  for (let k = 0; k + 1 < P.length; k++) {
    const a = P[k], b = P[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2)) : 0;
    d = Math.min(d, Math.hypot(a[0] + t * dx - q[0], a[1] + t * dy - q[1]));
  }
  return d;
}
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    return r.fulfill({ status: 404, body: "" });
  });
  await ctx.addInitScript(d => {
    if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "r", veld: "p1", naam: "Bocht 1", a: d.pts[0], b: d.pts[d.pts.length - 1], pts: d.pts }]));
    localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d.pts[0], b: d.pts[10], s: "", links: false, k: "" }));
    localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 17 }));
  }, { pts, c: ll(110, 60) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabPerc"); await p.click("#bVrij"); await p.click("#trimNaar"); await p.waitForTimeout(300);
  const pas = "#trekLijst button[aria-label='Lijn aanpassen']";
  ok(!(await p.$eval(pas, b => b.disabled)), "✎ niet meer uitgegrijsd");
  await p.click(pas); await p.waitForTimeout(400);
  console.log("   " + await p.textContent("#trekHint"));
  const l = (await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen"))))[0];
  const K = l.knopen.map(xy), Q = l.pts.map(xy);
  const dev = Math.max(...Q.map(q => afst(M, q)));
  console.log("   knopen: " + K.map(k => k.map(v => v.toFixed(0)).join(",")).join(" | ") + "  recht: " + JSON.stringify(l.recht));
  ok(l.knopen.length >= 3 && l.knopen.length <= 15 && dev < 0.6, "omgezet: " + l.knopen.length + " punten, gladde lijn wijkt max " + dev.toFixed(2) + " m af van het origineel");
  ok(await p.isVisible("#trekEditBox") && (await p.$$(".abl.vrijp")).length === l.knopen.length, "aanpassen open, " + l.knopen.length + " versleepbare punten op de kaart");
  const recht0 = Math.max(...Q.filter(q => q[0] < 95 && q[1] < 5).map(q => Math.abs(q[1])));
  ok(recht0 < 0.05, "recht stuk blijft recht (max " + recht0.toFixed(3) + " m)");
  const m = await p.$$eval(".abl.vrijp", e => e.map(x => { const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  const i = Math.floor(m.length / 2);
  await p.mouse.move(m[i][0], m[i][1]); await p.mouse.down(); await p.mouse.move(m[i][0] + 30, m[i][1], { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300);
  const l2 = (await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen"))))[0];
  ok(JSON.stringify(l2.knopen[i]) !== JSON.stringify(l.knopen[i]) && JSON.stringify(l2.pts) !== JSON.stringify(l.pts), "punt " + (i + 1) + " versleept: lijn veranderd");
  await p.screenshot({ path: path.join(__dirname, "uit", "randpas.png") });
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
