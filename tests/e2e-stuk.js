// Knopje bocht/recht per stuk: achteraf een stuk recht maken (tijdens tikken en bij ✎)
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180;
const ky = 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky], mm = p => [(p[0] - lon0) * kx, (p[1] - lat0) * ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const SEL = [{ key: "p1", gewas: "Gras", jaar: 2026, status: "", ha: 1.8, bron: "online", ref: false, geometry: poly([[0, 0], [300, 0], [300, 160], [0, 160]]), oever: {}, alt: { geen: true } }];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, isMobile: true, hasTouch: true });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Test", ts: 1, opKaart: true }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Test"));
    localStorage.setItem("kaartTestSelectie", JSON.stringify(d.SEL)); localStorage.setItem("kaartExpBochten", "true");
    localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 17 })); }, { SEL, c: ll(150, 80) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1500);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(200);
  await p.click("#trekTik"); await p.click("#trekSoortBocht"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);
  const r = (await p.$$eval("#map path", a => a.map(e => e.getBoundingClientRect()).filter(r => r.width > 50 && r.height > 20).map(r => [r.x, r.y, r.width, r.height])))[0];
  const scherm = (x, y) => [r[0] + r[2] * x / 300, r[1] + r[3] * (1 - y / 160)];
  // zoals op het erf: 1 links, 2 rechtsonder, 3 rechts hoger, 4 terug naar links boven
  for (const q of [[40, 70], [230, 40], [270, 90], [140, 135]]) { await p.mouse.click(...scherm(...q)); await p.waitForTimeout(90); }
  const knoppen = async () => p.$$eval(".stukk", a => a.map(e => e.textContent));
  ok((await knoppen()).join() === "bocht,bocht,bocht", "drie stukken, allemaal bocht: " + (await knoppen()).join());
  const lijnVoor = await p.evaluate(() => null);
  await p.screenshot({ path: path.join(__dirname, "uit", "stuk-voor.png") });
  await p.click(".stukk >> nth=0"); await p.waitForTimeout(150);
  ok((await knoppen()).join() === "recht,bocht,bocht" && /Stuk 1–2 is nu recht/.test(await p.textContent("#trekHint")), "stuk 1–2 aangetikt: recht");
  await p.screenshot({ path: path.join(__dirname, "uit", "stuk-na.png") });
  await p.click("#trekVbKlaar"); await p.waitForTimeout(200);
  const l = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen")).slice(-1)[0]);
  const A = mm(l.knopen[0]), B = mm(l.knopen[1]);
  const P2 = l.pts.map(mm); let iB = 0; P2.forEach((q, i) => { if (Math.hypot(q[0] - B[0], q[1] - B[1]) < Math.hypot(P2[iB][0] - B[0], P2[iB][1] - B[1])) iB = i; });
  const opStuk = P2.slice(0, iB + 1); // het begin van de lijn, van punt 1 tot punt 2
  const afw = Math.max(...opStuk.map(q => Math.abs((q[0] - A[0]) * (B[1] - A[1]) - (q[1] - A[1]) * (B[0] - A[0])) / Math.hypot(B[0] - A[0], B[1] - A[1])));
  ok(JSON.stringify(l.recht) === "[true,false,false]" && afw < 0.05, "opgeslagen: stuk 1–2 recht (afwijking " + afw.toFixed(3) + " m), rest bocht");
  // ✎: stuk 2–3 ook recht maken, en stuk 1–2 weer bocht
  await p.click("#trekTik");
  await p.click("#trekLijst li:last-child .pas"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);
  ok((await knoppen()).join() === "recht,bocht,bocht", "✎: knopjes zichtbaar bij aanpassen");
  await p.click(".stukk >> nth=1"); await p.waitForTimeout(150);
  await p.click(".stukk >> nth=0"); await p.waitForTimeout(150);
  const l2 = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen")).slice(-1)[0]);
  ok(JSON.stringify(l2.recht) === "[false,true,false]" && (await knoppen()).join() === "bocht,recht,bocht", "✎: stukken gewisseld en bewaard (" + JSON.stringify(l2.recht) + ")");
  // Tik op een knopje zet geen punt bij
  ok(l2.knopen.length === 4, "tik op een knopje voegt geen punt toe");
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
