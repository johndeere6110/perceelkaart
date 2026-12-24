// Tabblad Trekker: klant = bedrijf op de kaart, veld = perceelnummer, meerdere lijnen, één zip
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, ".."), UIT = path.join(__dirname, "uit", "trekker-uit");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180;
const ky = 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, pts) => { const geometry = poly(pts); return { key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
// perceel 1: lang smal (langste kant onder, 300 m), perceel 2: ernaast
const SEL = [P("p1", [[0, 0], [300, 0], [300, 60], [0, 60]]), P("p2", [[0, 80], [200, 80], [200, 180], [0, 180]])];
(async () => {
  fs.rmSync(UIT, { recursive: true, force: true }); fs.mkdirSync(UIT);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1); localStorage.setItem("kaartExpert", "true");
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Jan Testboer", ts: 1, opKaart: true, erf: { lat: 52.68, lon: 5.21, adres: "Akkerweg 22, 1234HK Testdorp" } }]));
    localStorage.setItem("kaartTrimble", JSON.stringify({ klant: "perceelkaart", bedrijf: "perceelkaart" })); localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "x", wie: "Jan Testboer", veld: "oud", naam: "AB 1", a: [5.1, 52.6], b: [5.101, 52.6] }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Jan Testboer"));
    localStorage.setItem("kaartTestSelectie", JSON.stringify(d.SEL)); localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 16 }));
    localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d.va, b: d.vb, s: "", links: false, k: "" })); },
    { SEL, c: ll(150, 90), va: ll(10, 100), vb: ll(190, 100) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1500);
  const openTrek = async () => { await p.click("#tabPerc"); await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(300); };
  ok((await p.$$(".tabs button:not([hidden])")).length === 5 && await p.isVisible("#tabTrek"), "Expert aan: vijf tabbladen, met AB-lijnen");
  await openTrek();
  ok(await p.isVisible("#paneelTrek") && /AB-lijnen voor de trekker/.test(await p.textContent("#paneelTrek h2")), "AB-lijnen exporteren open via de knop bij het bedrijf");
  ok(await p.inputValue("#trek_klant") === "Jan Testboer" && await p.inputValue("#trek_bedrijf") === "Testdorp", "klant = bedrijf op de kaart, bedrijf = plaats van de boerderij, ook met oude lijst en oude 'perceelkaart' (" + await p.inputValue("#trek_klant") + " / " + await p.inputValue("#trek_bedrijf") + ")");
  await p.click("#trekLijst li .x"); await p.waitForTimeout(150); // oude lijn weg
  ok(!(await p.$("#trekAlle")) && await p.textContent("#trekKant") === "Perceelgrens aanklikken", "geen knop voor alle randen tegelijk, wel Perceelgrens aanklikken");
  // Twee lijnen op de rand klaarzetten (langste rechte kant, 15 m van de hoeken af)
  const randLijnen = SEL.map((q, i) => { const r = Perceel.sporen(q.geometry, 3, {}).rand; return { id: "r" + i, veld: "perceel " + (i + 1), naam: "AB-kant", a: r[0], b: r[1] }; });
  await p.evaluate(l => localStorage.setItem("kaartTrekLijnen", JSON.stringify(l)), randLijnen); await p.reload(); await p.waitForTimeout(1200); await openTrek();
  const rijen = async () => p.$$eval("#trekLijst li", lis => lis.map(li => [...li.querySelectorAll("input")].map(i => i.value).join("/") + " | " + li.querySelector(".meta").textContent));
  console.log("   " + (await rijen()).join("\n   "));
  ok((await rijen()).length === 2 && /^perceel 1\/AB-kant \| koers 90,000° · 270 m/.test((await rijen())[0]) && /^perceel 2\/AB-kant/.test((await rijen())[1]), "twee lijnen in de lijst: perceel 1 (langste kant, 270 m: 15 m van de hoeken af) en perceel 2");
  // Zelf lijn maken in perceel 2
  await p.click("#trekTik"); await p.evaluate(() => window.scrollTo(0, 0));
  const px = async c => p.evaluate(c => { const m = document.getElementById("map").getBoundingClientRect(); const pt = window.__map ? null : null; return null; }, c);
  const scherm = await p.evaluate(([a, b]) => { const r = document.getElementById("map").getBoundingClientRect(); return { r: [r.x, r.y, r.width, r.height] }; }, [0, 0]);
  // tik op 1/4 en 3/4 van perceel 2 via de kaart-projectie
  const pt = await p.evaluate(pts => pts.map(c => { const lf = Object.values(window).find(v => v && v._leaflet_id && v.latLngToContainerPoint); return null; }), []);
  const bbox = await p.$$eval("#map path", a => a.map(e => e.getBoundingClientRect()).filter(r => r.width > 50).map(r => [r.x, r.y, r.width, r.height]));
  const p2 = bbox.sort((a, b) => a[1] - b[1])[0]; // bovenste = perceel 2 (noordelijker)
  await p.mouse.click(p2[0] + p2[2] * 0.2, p2[1] + p2[3] * 0.5); await p.waitForTimeout(200);
  ok(/A staat/.test(await p.textContent("#trekHint")), "A gezet");
  await p.mouse.click(p2[0] + p2[2] * 0.8, p2[1] + p2[3] * 0.5); await p.waitForTimeout(300);
  ok((await rijen()).length === 3 && /^perceel 2\/AB 1/.test((await rijen())[2]), "getikte lijn: veld perceel 2, naam AB 1 (" + (await rijen())[2] + ")");
  await p.click("#trekTik");
  ok(!(await p.$("#trekVrij")), "knop Lijn uit AB-lijn meten is weg");
  // Perceelgrens aanklikken: linkerkant en bovenkant van perceel 1 (onder op de kaart), en de linkerkant nog eens = eruit
  await p.click("#trekKant"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200);
  const vlakken = await p.$$eval("#map path", a => a.map(e => e.getBoundingClientRect()).filter(r => r.width > 50 && r.height > 20).map(r => [r.x, r.y, r.width, r.height]));
  const p1 = vlakken.sort((a, b) => b[1] - a[1])[0];
  const voor = (await rijen()).length;
  await p.mouse.click(p1[0] + 3, p1[1] + p1[3] * 0.5); await p.waitForTimeout(250);
  const hk1 = await p.textContent("#trekHint");
  await p.mouse.click(p1[0] + p1[2] * 0.5, p1[1] + 3); await p.waitForTimeout(250);
  const hk2 = await p.textContent("#trekHint");
  console.log("   " + hk1 + "\n   " + hk2);
  ok((await rijen()).length === voor + 2 && /koers (0,000|180,000)°/.test((await rijen())[voor]) && /koers (90,000|270,000)°/.test((await rijen())[voor + 1]) && /^perceel 1\//.test((await rijen())[voor]), "twee kanten van perceel 1 aangetikt: linkerkant (noord-zuid) en bovenkant (oost-west)");
  await p.mouse.click(p1[0] + 3, p1[1] + p1[3] * 0.4); await p.waitForTimeout(250);
  ok((await rijen()).length === voor + 1 && /Eruit gehaald/.test(await p.textContent("#trekHint")), "linkerkant nog eens: eruit");
  await p.mouse.click(Math.max(5, p1[0] - 90), p1[1] + p1[3] + 90); await p.waitForTimeout(250);
  ok(/dichter bij de rand/.test(await p.textContent("#trekHint")), "ver van een rand: melding");
  await p.click("#trekKant");
  // Naam aanpassen en één weghalen
  await p.fill("#trekLijst li:nth-child(1) input:nth-child(1)", "Testboer achter");
  await p.click("#trekLijst li:nth-child(2) .x"); await p.waitForTimeout(200);
  ok((await rijen()).length === 3, "× haalt een lijn weg");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#trekDown")]);
  await dl.saveAs(path.join(UIT, dl.suggestedFilename()));
  console.log("   " + dl.suggestedFilename() + " | " + await p.textContent("#trekHint"));
  ok(dl.suggestedFilename() === "trimble-Jan-Testboer.zip", "zip heet naar de klant");
  { const b = fs.readFileSync(path.join(UIT, dl.suggestedFilename())).toString("latin1"); ok(b.includes("AgGPS/Data/Jan Testboer/Testdorp/perceel 2/Swaths.shp"), "map in de zip: AgGPS/Data/Jan Testboer/Testdorp/perceel 2/"); }
  await p.fill("#trek_klant", "J Testboer"); await p.waitForTimeout(100);
  // Blijft bewaard na herladen
  await p.click("#tabPerc"); await p.waitForTimeout(200);
  ok(await p.isVisible("#paneelPerc") && await p.isHidden("#paneelTrek"), "tabblad Percelen: weer bij Percelen");
  await p.reload(); await p.waitForTimeout(1200); await openTrek();
  ok((await rijen()).length === 3 && /^Testboer achter/.test((await rijen())[0]), "lijst bewaard na herladen");
  ok(await p.inputValue("#trek_klant") === "J Testboer" && await p.inputValue("#trek_bedrijf") === "Testdorp", "zelf aangepaste klant blijft staan na herladen");
  // AB-lijn meten: knop In de lijst voor de trekker
  await p.click("#tabPerc"); await p.click("#bVrij"); await p.waitForTimeout(300);
  await p.click("#trimKnop"); await p.waitForTimeout(200);
  ok(/In de lijst gezet \(4 lijnen\)/.test(await p.textContent("#hint")), "vanuit AB-lijn meten in de lijst: " + await p.textContent("#hint"));
  await p.click("#trimNaar"); await p.waitForTimeout(300);
  ok(await p.isVisible("#paneelTrek"), "vanuit AB-lijn meten: knop AB-lijnen exporteren opent het scherm");
  const namen = (await rijen()).map(r => r.split(" | ")[0]);
  ok(new Set(namen).size === namen.length, "geen dubbele lijnnamen: " + namen.join(", "));
  await p.screenshot({ path: path.join(__dirname, "uit", "trekker.png"), fullPage: true }); console.log("   knoppen: " + [await p.textContent("#trekKant"), await p.textContent("#trekTik")].join(" | ")); ok(await p.isHidden("#trekSoortBox"), "zonder experimenteel: geen keuze Recht/Bocht"); console.log("   uitleg: " + await p.textContent("#trekUitleg"));
  await browser.close();
  fs.writeFileSync(path.join(UIT, "verwacht.json"), JSON.stringify({ p1: SEL[0].geometry, p2: SEL[1].geometry }));
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
