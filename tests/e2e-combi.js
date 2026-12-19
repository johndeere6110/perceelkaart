// Bemesten: combineren over bedrijven heen, liters samen, past het in de tank
const { chromium, devices } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180;
const ky = 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, x, b, extra) => { const geometry = poly([[x, 0], [x + b, 0], [x + b, 100], [x, 100]]); return Object.assign({ key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }, extra || {}); };
// Jansen: standaard 250 l/ha; Bakker: geen standaard, één perceel met eigen 300 l/ha, één leeg; mest bij Jansen 30 m³/ha
const J = [P("j1", 0, 100), P("j2", 110, 200), P("j3", 320, 100)];
const B = [P("b1", 440, 150, { km: { lha: "300" } }), P("b2", 600, 100)];
const NAMEN = [{ naam: "Jansen", ts: 1, sel: J, km: { wat: "UAN", lha: "250" }, mest: { lha: "30" } }, { naam: "Bakker", ts: 2, sel: B }];
const l = v => Math.round(v).toLocaleString("nl-NL") + "\u00a0l";
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify(d.NAMEN)); localStorage.setItem("kaartTankL", "\"1000\""); localStorage.setItem("kaartTankM3", "\"20\"");
    localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.lat, lon: d.lon, z: 16 })); }, { NAMEN, lat: ll(350, 50)[1], lon: ll(350, 50)[0] });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabKm"); await p.waitForTimeout(400);
  await p.evaluate(() => window.scrollTo(0, 0));
  // Grijze percelen op volgorde: j1 j2 j3 b1 b2
  const vakken = await p.$$eval("#map path", a => a.filter(e => e.getAttribute("stroke") === "#9aa09a").map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  ok(vakken.length === 5, "vijf percelen op de kaart (" + vakken.length + ")");
  const tik = async i => { await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.click(vakken[i].x, vakken[i].y); await p.waitForTimeout(250); };
  // Eerst een perceel gekozen (invulscherm open), dan Combineren aan: dat perceel gaat als eerste erin, scherm dicht
  await tik(2); await p.waitForTimeout(200);
  ok(await p.isVisible("#kmKaart .kmk"), "perceel 3 gekozen: invulscherm open");
  await p.click("#kmCombiKnop"); await p.waitForTimeout(300);
  const oranjeNu = await p.$$eval("#map path", a => a.filter(e => e.getAttribute("stroke") === "#e8590c").length);
  ok(/Combinatie: 1 stuk/.test(await p.textContent("#kmCombiLbl")) && /Jansen · perceel 3/.test(await p.textContent("#kmCombiLijst")) && !(await p.$("#kmKaart .kmk")) && /Jansen/.test(await p.textContent("#kmKaart")) && (await p.$$(".leaflet-tooltip.kml")).length >= 3 && oranjeNu === 1 && /Combineren: tik percelen/.test(await p.textContent("#kmHint")), "Combineren aan: gekozen perceel zit erin, invulscherm dicht, boer Jansen blijft gekozen met liters, één oranje");
  await p.click("#kmCombiWis"); await p.waitForTimeout(200);
  ok(await p.textContent("#kmCombiKnop") === "Combineren: aan" && await p.isVisible("#kmCombi"), "Combineren aan: vak zichtbaar");
  const ha = i => [...J, ...B][i].ha;
  // Eerst naast een perceel tikken (melding), dan een goed perceel: melding weg
  await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.click(vakken[0].x, Math.max(130, vakken[0].y - 160)); await p.waitForTimeout(250);
  const fout = await p.textContent("#kmHint");
  await tik(0);
  ok(/Hier ligt geen perceel/.test(fout) && !/Hier ligt geen perceel/.test(await p.textContent("#kmHint")) && !(await p.$eval("#kmHint", e => e.classList.contains("warn"))), "melding 'geen perceel' verdwijnt bij een goed perceel");
  await tik(3);
  const L1 = 250 * ha(0) + 300 * ha(3);
  console.log("   " + await p.textContent("#kmCombiLbl") + " | " + await p.textContent("#kmCombiL") + " | " + await p.textContent("#kmCombiSub"));
  ok(await p.textContent("#kmCombiL") === l(L1) && /Combinatie: 2 stukken/.test(await p.textContent("#kmCombiLbl")), "Jansen 1 + Bakker 1: " + l(L1) + " (verschillende l/ha)");
  ok(await p.textContent("#kmCombiSub") === "Past in 1 tank: nog " + l(1000 - L1) + " over.", "past in de tank, rest klopt");
  ok((await p.$$eval("#map path", a => a.filter(e => e.getAttribute("stroke") === "#e8590c").length)) === 2, "twee oranje op de kaart");
  await tik(1); await tik(2);
  const L2 = L1 + 250 * (ha(1) + ha(2));
  console.log("   " + await p.textContent("#kmCombiL") + " | " + await p.textContent("#kmCombiSub"));
  ok(await p.textContent("#kmCombiL") === l(L2) && /Te veel voor 1 tank: 1 volle tank \+ /.test(await p.textContent("#kmCombiSub")), "vier stukken: te veel voor 1 tank");
  await tik(1);
  ok(await p.textContent("#kmCombiL") === l(L2 - 250 * ha(1)), "nog eens tikken: eruit");
  await tik(4);
  ok(/nog niks ingevuld/.test(await p.textContent("#kmCombiSub")) && /nog niet ingevuld/.test(await p.textContent("#kmCombiLijst")), "perceel zonder l/ha: waarschuwing");
  // × in de lijst
  await p.click("#kmCombiLijst li:last-child .x"); await p.waitForTimeout(200);
  ok(!/nog niks ingevuld/.test(await p.textContent("#kmCombiSub")) && (await p.$$("#kmCombiLijst li")).length === 3, "× haalt eruit");
  // Tank aanpassen
  await p.fill("#kmTank", "5000"); await p.waitForTimeout(200);
  ok(/^Past in 1 tank/.test(await p.textContent("#kmCombiSub")), "grotere tank: past nu");
  // Mest: m³
  await p.click("#soortMest"); await p.waitForTimeout(300);
  const M = 30 * (ha(0) + ha(2));
  console.log("   mest: " + await p.textContent("#kmCombiL") + " | " + await p.textContent("#kmCombiSub"));
  ok(/m³/.test(await p.textContent("#kmCombiL")) && /20/.test(await p.$eval("#kmTank", e => e.value)), "mest: in m³ met de mesttank");
  await p.click("#soortKm"); await p.waitForTimeout(200);
  // Uit: gewoon kiezen werkt weer, combinatie blijft zichtbaar tot wissen
  await p.click("#kmCombiKnop"); await p.waitForTimeout(200);
  await tik(0);
  ok(await p.isVisible("#kmKaart .kmk") && /Jansen/.test(await p.textContent("#kmKaart")), "Combineren uit: tik opent weer het perceel");
  await p.click("#kmCombiWis"); await p.waitForTimeout(200);
  ok(await p.isHidden("#kmCombi"), "Combinatie wissen (en uit): vak weg");
  await p.click("#kmCombiKnop"); await tik(0); await tik(3);
  const y = await p.$eval("#kmCombi", e => e.getBoundingClientRect().top + scrollY);
  await p.screenshot({ path: path.join(__dirname, "uit", "combi.png"), fullPage: true, clip: { x: 0, y: y - 60, width: 420, height: 380 } });
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
