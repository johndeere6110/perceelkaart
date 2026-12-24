// AB-lijnen exporteren: klant/bedrijf niet blijven hangen; zonder bedrijf op de kaart het bedrijf van het perceel
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180, ky = 111132.92 - 559.82 * Math.cos(2 * f), kx = 111412.84 * Math.cos(f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, x, b) => { const geometry = poly([[x, 0], [x + b, 0], [x + b, 100], [x, 100]]); return { key, gewas: "Mais", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Wim Testboer", ts: 1, sel: [d.p0] }, { naam: "Jan Bakker", ts: 2, sel: [d.p1, d.p2], erf: { lat: 52.68, lon: 5.2, adres: "Dijkweg 1, 1234AB Testdorp" } }]));
    localStorage.setItem("kaartTrimble", JSON.stringify({ klant: "00 test pad", bedrijf: "testdorp", klantZelf: true, bedrijfZelf: true }));
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "x", veld: "perceel 1", naam: "Bocht 1", a: d.r0, b: d.r2, pts: [d.r0, d.r1, d.r2] }]));
    localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d.m, b: d.b, s: "", links: false, k: "" })); },
    { p0: P("w1", -400, 100), p1: P("j1", 0, 100), p2: P("j2", 110, 200), a: ll(150, 10), m: ll(160, 50), b: ll(150, 90), r0: ll(310.4, 5), r1: ll(310.6, 50), r2: ll(310.3, 95) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  const open = async () => { await p.click("#tabPerc"); if (!(await p.isVisible("#trimNaar"))) await p.click("#bVrij"); await p.click("#trimNaar"); await p.waitForTimeout(250); };
  // geen bedrijf op de kaart: In de lijst voor de trekker → veld = perceelnummer bij het bedrijf van dat perceel (Jan: perceel 2)
  await p.click("#tabPerc"); if (!(await p.isVisible("button:has-text('In de lijst voor de trekker')"))) await p.click("#bVrij");
  await p.click("button:has-text('In de lijst voor de trekker')"); await p.waitForTimeout(200);
  const velden = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen")).map(l => l.veld + ":" + l.naam));
  ok(velden.includes("perceel 2:AB 1"), "veld zonder bedrijf op de kaart = perceel 2 van Jan Bakker (" + velden.join(", ") + ")");
  const kb = async () => [await p.inputValue("#trek_klant"), await p.inputValue("#trek_bedrijf")].join(" / ");
  await open();
  ok(await kb() === "Jan Bakker / Testdorp", "oude ingetypte namen weg; bocht óp de rand (net erbuiten) zonder bedrijf op de kaart: toch Jan Bakker (" + await kb() + ")");
  ok(await p.evaluate(() => typeof eigenaarBij) === "undefined", "(eigenaarBij niet globaal)");
  // zelf typen zonder bedrijf op de kaart: blijft na herladen
  await p.fill("#trek_klant", "Eigen naam"); await p.waitForTimeout(100);
  await p.reload(); await p.waitForTimeout(1200); await open();
  ok(await kb() === "Eigen naam / Testdorp", "zelf getypt (zonder bedrijf op de kaart) blijft: " + await kb());
  // bedrijf op de kaart zetten: dan weer de naam van dat bedrijf
  await p.click("#trekTerug").catch(() => {}); await p.click("#tabNamen"); await p.click("#namenLijstBox li:has-text('Wim Testboer')"); await p.waitForTimeout(400);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(250);
  const kop = await p.$$eval("#trekLijst .boerkop input", a => a.map(i => i.value).join(" / "));
  ok(await p.isHidden("#trek_klant") && kop === "Eigen naam / Testdorp" && /Nieuwe lijnen komen bij Wim Testboer/.test(await p.textContent("#trekKlantMeer")), "ander bedrijf op de kaart: lijnen van Jan blijven van Jan (" + kop + "), nieuwe bij Wim");
  // nieuwe lijn zelf tikken met Jan's perceel terwijl Wim op de kaart staat: veld blijft van Wim's objBijPunt (geen perceel) → "AB-lijn"
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
