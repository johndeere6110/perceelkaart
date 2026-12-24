// Experimenteel: bocht langs de perceelrand (Instellingen → Bochten maken), export in de zip
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, ".."), UIT = path.join(__dirname, "uit", "bocht-uit");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180;
const ky = 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, pts) => { const geometry = poly(pts); return { key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
const SEL = [P("p1", [[0, 0], [300, 0], [300, 60], [0, 60]])];
(async () => {
  fs.mkdirSync(UIT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Test Boer", ts: 1, opKaart: true }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Test Boer"));
    localStorage.setItem("kaartTestSelectie", JSON.stringify(d.SEL)); localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 17 })); },
    { SEL, c: ll(150, 30) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1500);
  // Zonder Expert: geen tabblad AB-lijnen en geen knop bij het bedrijf
  ok(await p.isHidden("#tabTrek") && (await p.$$("#namenBox .btn:has-text('AB-lijnen exporteren')")).length === 0, "zonder Expert: geen tabblad AB-lijnen, geen knop bij het bedrijf");
  // Instellingen -> Expert aan -> tabblad AB-lijnen -> Perceelgrens met bochten
  await p.click("#bInst"); await p.waitForTimeout(200);
  await p.click("#bExpert"); await p.waitForTimeout(200);
  ok(await p.getAttribute("#bExpert", "aria-pressed") === "true" && await p.isVisible("#tabTrek"), "Expert aan: tabblad AB-lijnen zichtbaar");
  await p.click("#bInst"); await p.click("#tabTrek"); await p.waitForTimeout(200);
  await p.click("#trekBocht"); await p.waitForTimeout(200);
  ok(await p.isVisible("#paneelTrek") && await p.isVisible("#trekBocht") && await p.getAttribute("#trekBocht", "aria-pressed") === "true" && await p.getAttribute("#tabTrek", "aria-selected") === "true", "tabblad AB-lijnen open, Perceelgrens met bochten aan");
  await p.click("#trekBocht"); ok(await p.textContent("#trekBocht") === "Perceelgrens met bochten", "knop heet Perceelgrens met bochten"); await p.click("#trekBocht");
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);
  const r = (await p.$$eval("#map path", a => a.map(e => e.getBoundingClientRect()).filter(r => r.width > 50 && r.height > 20).map(r => [r.x, r.y, r.width, r.height])))[0];
  const scherm = (x, y) => [r[0] + r[2] * x / 300, r[1] + r[3] * (1 - y / 60)];
  // beginpunt op de onderrand (x=50), eindpunt op de linkerrand (y=30): kort = om de hoek linksonder, 50 + 30 = 80 m
  await p.mouse.click(...scherm(50, 0.3)); await p.waitForTimeout(200);
  ok(/Beginpunt staat/.test(await p.textContent("#trekHint")), "beginpunt gezet");
  await p.mouse.click(...scherm(0.3, 30)); await p.waitForTimeout(300);
  console.log("   " + await p.textContent("#trekHint"));
  const rij = async () => p.$eval("#trekLijst li:last-child", li => [...li.querySelectorAll("input")].map(i => i.value).join("/") + " | " + li.querySelector(".meta").textContent);
  console.log("   " + await rij());
  ok(/^perceel 1\/Bocht 1 \| bocht · 80 m \(3 punten\)/.test(await rij()), "bocht om de hoek: 80 m, 3 punten (begin, hoek, eind)");
  ok(await p.isVisible("#trekBochtOm"), "knop Andere kant om");
  // Wat bij een knop hoort staat er vlak onder, vóór de volgende rij knoppen
  ok(await p.evaluate(() => { const v = i => document.getElementById(i).getBoundingClientRect(), k = v("trekBocht"), b = v("bochtBox"); return b.top >= k.bottom && b.top - k.bottom < 20 && b.bottom <= v("trekMeet").top && Math.abs(v("trekKant").top - k.top) < 2; }), "Andere kant om staat vlak onder Perceelgrens met bochten, en de twee perceelgrens-knoppen staan naast elkaar");
  await p.click("#trekBochtOm"); await p.waitForTimeout(200);
  console.log("   " + await rij());
  ok(/bocht · 640 m \(5 punten\)/.test(await rij()), "andere kant om: 640 m (rest van de omtrek)");
  await p.click("#trekBochtOm"); await p.waitForTimeout(200);
  ok(/80 m/.test(await rij()), "nog eens: weer de korte kant");
  // Ander perceel / ver weg
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.mouse.click(r[0] + r[2] / 2, r[1] + r[3] / 2); await p.waitForTimeout(200);
  ok(/dichter bij de rand/.test(await p.textContent("#trekHint")), "midden in het perceel: melding");
  // Zelf een bocht tikken: 4 punten in een boog door het perceel
  await p.click("#trekBocht"); await p.click("#trekTik"); await p.waitForTimeout(100);
  ok(await p.isVisible("#trekSoortBox"), "Zelf lijn maken: keuze Recht / Bocht zichtbaar");
  await p.click("#trekSoortBocht"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);
  const boog = [[40, 10], [110, 45], [190, 45], [260, 10]];
  for (let i = 0; i < 2; i++) { await p.mouse.click(...scherm(...boog[i])); await p.waitForTimeout(120); }
  ok(await p.isDisabled("#trekVbKlaar"), "met 2 punten: Bocht klaar nog niet");
  for (let i = 2; i < 4; i++) { await p.mouse.click(...scherm(...boog[i])); await p.waitForTimeout(120); }
  await p.click("#trekVbTerug"); await p.waitForTimeout(100);
  ok(/3 punten/.test(await p.textContent("#trekVbKlaar")), "Laatste punt weg: 3 over");
  await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.click(...scherm(...boog[3])); await p.waitForTimeout(120);
  await p.click("#trekVbKlaar"); await p.waitForTimeout(200);
  console.log("   " + await rij());
  ok(/^perceel 1\/Bocht 2 \| bocht · \d+ m \(\d+ punten\)/.test(await rij()), "zelf getikte bocht in de lijst (Bocht 2, perceel 1)");
  fs.writeFileSync(path.join(UIT, "boog.json"), JSON.stringify(await p.evaluate(b => b, boog)));
  // Recht stuk en dan door in een bocht: Volgende stuk: recht, 2 punten, Volgende stuk: bocht, 2 punten
  await p.evaluate(() => window.scrollTo(0, 0));
  ok(/Volgende stuk: bocht/.test(await p.textContent("#trekStuk")), "knop Volgende stuk (staat op bocht)");
  await p.click("#trekStuk"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(80);
  await p.mouse.click(...scherm(20, 30)); await p.waitForTimeout(80); await p.mouse.click(...scherm(120, 30)); await p.waitForTimeout(80);
  await p.click("#trekStuk"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(80);
  await p.mouse.click(...scherm(180, 45)); await p.waitForTimeout(80); await p.mouse.click(...scherm(230, 20)); await p.waitForTimeout(80);
  await p.click("#trekVbKlaar"); await p.waitForTimeout(200);
  const rb = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen")).slice(-1)[0]);
  const lat0 = rb.knopen[0][1], f0 = lat0 * Math.PI / 180, kyy = 111132.92 - 559.82 * Math.cos(2 * f0);
  const opRecht = rb.pts.filter(q => q[0] <= rb.knopen[1][0] + 1e-9).map(q => Math.abs(q[1] - (rb.knopen[0][1] + (rb.knopen[1][1] - rb.knopen[0][1]) * (q[0] - rb.knopen[0][0]) / (rb.knopen[1][0] - rb.knopen[0][0]))) * kyy);
  console.log("   recht+bocht: " + rb.pts.length + " punten, recht = " + JSON.stringify(rb.recht) + ", afwijking op het rechte stuk max " + Math.max(...opRecht).toFixed(3) + " m");
  ok(JSON.stringify(rb.recht) === "[true,false,false]" && Math.max(...opRecht) < 0.01, "recht stuk en dan door in een bocht: rechte stuk ligt recht, bewaard met de lijn");
  ok(/Volgende stuk: bocht/.test(await p.textContent("#trekStuk")) || await p.isHidden("#trekStuk"), "knop staat weer goed");
  // Zelf getikte bocht aanpassen: punt 2 slepen, de bocht rekent mee
  const voor = await p.$eval("#trekLijst li:nth-last-child(2)", li => [...li.querySelectorAll("input")].map(i => i.value).join("/") + " | " + li.querySelector(".meta").textContent);
  await p.click("#trekLijst li:nth-last-child(2) .pas"); await p.waitForTimeout(150);
  ok(await p.isVisible("#trekEditBox") && /Bocht 2/.test(await p.textContent("#trekEditTxt")), "✎: aanpassen van Bocht 2");
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100);
  const m2 = (await p.$$eval(".leaflet-marker-icon .abl", a => a.filter(e => e.textContent === "2").map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })))[0];
  await p.mouse.move(m2[0], m2[1]); await p.mouse.down(); await p.mouse.move(m2[0], m2[1] + 25, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(250);
  const rij2 = async () => p.$eval("#trekLijst li:nth-last-child(2)", li => [...li.querySelectorAll("input")].map(i => i.value).join("/") + " | " + li.querySelector(".meta").textContent);
  console.log("   " + voor + "  →  " + await rij2());
  ok(await rij2() !== voor && /Bocht 2 \| bocht · \d+ m/.test(await rij2()), "punt gesleept: bocht veranderd");
  await p.click("#trekEditKlaar"); await p.waitForTimeout(100);
  ok(await p.isHidden("#trekEditBox"), "Klaar met aanpassen");
  // Recht: A en B, dan B slepen
  await p.click("#trekTik"); await p.click("#trekSoortRecht"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100);
  await p.mouse.click(...scherm(100, 20)); await p.waitForTimeout(100); await p.mouse.click(...scherm(200, 20)); await p.waitForTimeout(200);
  const recht = await rij();
  ok(/AB 1 \| koers 90,0\d\d° · 100 m/.test(recht), "Recht: A en B getikt (" + recht + ")");
  await p.click("#trekTik"); await p.click("#trekLijst li:last-child .pas"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);
  const mB = (await p.$$eval(".leaflet-marker-icon .abl", a => a.filter(e => e.textContent === "B").map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })))[0];
  await p.mouse.move(mB[0], mB[1]); await p.mouse.down(); await p.mouse.move(mB[0], mB[1] - 30, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(250);
  console.log("   " + recht + "  →  " + await rij());
  ok(!/koers 90,0/.test(await rij()), "B gesleept: koers veranderd");
  await p.click("#trekEditKlaar");
  ok(!(await p.isDisabled("#trekLijst li:first-child .pas")), "bocht langs de rand: ✎ kan nu ook (wordt omgezet naar punten)");
  // Klaar met lijn maken / Terug slaan de getikte bocht op (zonder Bocht klaar)
  const aantal = async () => (await p.$$("#trekLijst li")).length;
  const tikBocht = async pts => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(60); for (const q of pts) { await p.mouse.click(...scherm(...q)); await p.waitForTimeout(70); } };
  let n0 = await aantal();
  await p.click("#trekTik"); if (await p.getAttribute("#trekSoortBocht", "aria-pressed") !== "true") await p.click("#trekSoortBocht");
  await tikBocht([[30, 50], [80, 40], [130, 50]]);
  await p.click("#trekTik"); await p.waitForTimeout(150);
  ok(await aantal() === n0 + 1 && /opgeslagen/.test(await p.textContent("#trekHint")), "3 punten + Klaar met lijn maken: bocht opgeslagen (" + await p.textContent("#trekHint") + ")");
  n0 = await aantal();
  await p.click("#trekTik"); await tikBocht([[30, 50], [80, 40]]);
  await p.click("#trekTik"); await p.waitForTimeout(150);
  ok(await aantal() === n0 && /niet opgeslagen/.test(await p.textContent("#trekHint")), "2 punten + Klaar: niet opgeslagen, met melding");
  await p.click("#trekTik"); await tikBocht([[150, 50], [200, 40], [250, 50]]);
  await p.click("#tabPerc"); await p.waitForTimeout(150);
  ok(/opgeslagen/.test(await p.textContent("#hint")), "3 punten + ander tabblad: opgeslagen (" + await p.textContent("#hint") + ")");
  await p.click("#tabTrek"); await p.waitForTimeout(200);
  ok(await aantal() === n0 + 1, "na Terug staat hij in de lijst");
  // Exporteren
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#trekDown")]);
  await dl.saveAs(path.join(UIT, "bocht.zip"));
  await p.screenshot({ path: path.join(__dirname, "uit", "bocht.png") }); ok(await p.isHidden("#trekVbBox"), "niet aan het tikken: knoppen Bocht klaar enz. verborgen");
  // Bochten verbergen
  await p.click("#bInst"); await p.click("#bExpert"); await p.waitForTimeout(150);
  ok(await p.isHidden("#tabTrek") && await p.isHidden("#paneelTrek"), "Expert uit: tabblad weg (ook als je erop stond)");
  await p.click("#bExpert"); await p.click("#bInst"); await p.click("#tabTrek"); await p.waitForTimeout(200);
  ok((await p.$$("#trekLijst li")).length === 6, "Expert weer aan: de lijnen staan er nog");
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
