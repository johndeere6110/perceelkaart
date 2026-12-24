// Valtra inlezen: Field_<naam>.zip (kml + ini) en ISOXML (TASKDATA.XML, velden aanvinken) → lijnen in de AB-lijnenlijst. Alles verzonnen.
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), zlib = require("zlib"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
// Kleine zip-maker (deflate of zonder compressie; crc staat op 0, de app kijkt er niet naar)
function zip(bestanden, los) {
  const delen = [], cent = []; let pos = 0;
  for (const [naam, inhoud] of bestanden) {
    const ruw = Buffer.from(inhoud), d = los ? ruw : zlib.deflateRawSync(ruw), nm = Buffer.from(naam), lh = Buffer.alloc(30), ch = Buffer.alloc(46);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(los ? 0 : 8, 8); lh.writeUInt32LE(d.length, 18); lh.writeUInt32LE(ruw.length, 22); lh.writeUInt16LE(nm.length, 26);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(los ? 0 : 8, 10); ch.writeUInt32LE(d.length, 20); ch.writeUInt32LE(ruw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(pos, 42);
    delen.push(lh, nm, d); cent.push(ch, nm); pos += 30 + nm.length + d.length;
  }
  const c = Buffer.concat(cent), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(bestanden.length, 8); e.writeUInt16LE(bestanden.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(pos, 16);
  return Buffer.concat([...delen, c, e]);
}
const lijn = (naam, soort, punten, extra = "", stijl = "WaylineStyle") => `<Placemark>\n  <name>${naam}</name>\n  <styleUrl>${stijl}</styleUrl>\n  <ExtendedData>\n<Data name="WaylineType">\n<value>${soort}</value>\n</Data>${extra}</ExtendedData>\n  <LineString>\n<coordinates>\n${punten.map(p => "      " + p[0] + "," + p[1] + ",0").join("\n")}\n</coordinates>\n</LineString>\n</Placemark>`;
const kml = (veld, inhoud) => `\uFEFF<kml>\n  <Document>\n    <name>${veld}</name>\n<Style id="PaddleA"></Style>\n${inhoud}\n<Placemark>\n  <name/>\n  <styleUrl>PaddleA</styleUrl>\n  <Point><coordinates>4.9,52.6,0</coordinates></Point>\n</Placemark>\n</Document>\n</kml>`;
const ini = "[General]\nMd5=@ByteArray(0)\nNAME=x\n";
const A = [4.9, 52.6], B = [4.9, 52.602], h = 1.2;
const bocht = [[4.91, 52.61], [4.91, 52.61], [4.9101, 52.6101], [4.9103, 52.6102], [4.9106, 52.61025]]; // eerste punt dubbel, zoals de Valtra doet
const veld1 = kml("Proefveld Een", lijn("links", 0, [A, B, [4.9, 52.5991], [4.9, 52.6081]]) +
  lijn("a plus", 2, [[4.905, 52.6], [4.9036, 52.5996], [4.9174, 52.6029]], `<Data name="WaylineHeading"><value>${h}</value></Data>`) +
  lijn("rare", 7, [A, B]) + lijn("", 5, [A, B, [4.901, 52.6], A], "", "BoundaryStyle"));
const veld2 = kml("Proefveld Twee", lijn("sluit", 3, bocht));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(() => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1); localStorage.setItem("kaartExpert", "true");
    // Een perceel van een bewaard bedrijf onder de lijn: de Valtra-veldnaam moet toch blijven staan
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Test Boer", ts: 1, sel: [{ key: "k1", ha: 3, geometry: { type: "Polygon", coordinates: [[[4.899, 52.599], [4.901, 52.599], [4.901, 52.603], [4.899, 52.603], [4.899, 52.599]]] } }] }])); });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabTrek"); await p.waitForTimeout(200);
  ok(await p.isVisible("#trekValtra"), "knop Valtra inlezen zichtbaar, ook met een lege lijst");
  ok(await p.evaluate(() => { const v = i => document.getElementById(i).getBoundingClientRect(); return !document.querySelector(".modi #trekValtra") && v("trekValtra").top > v("trekLijst").bottom; }), "Valtra inlezen staat onderaan, niet tussen de tekenknoppen");
  const kies = async files => { await p.setInputFiles("#trekValtraBestand", files.map(([name, buffer]) => ({ name, mimeType: "application/zip", buffer }))); await p.waitForFunction(() => !/Bezig/.test(document.getElementById("trekHint").textContent)); await p.waitForTimeout(200); };
  const lijnen = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]")), hint = () => p.textContent("#trekHint");
  await kies([["Field_Proefveld Een.zip", zip([["Field_Proefveld Een.kml", veld1], ["Field_Proefveld Een.ini", ini]])], ["Field_Proefveld Twee.zip", zip([["Field_Proefveld Twee.kml", veld2], ["Field_Proefveld Twee.ini", ini]], true)]]);
  let l = await lijnen(); console.log("   " + await hint());
  ok(l.length === 3 && l.map(x => x.veld + "/" + x.naam).join() === "Proefveld Een/links,Proefveld Een/a plus,Proefveld Twee/sluit", "3 lijnen met Valtra-veldnaam en lijnnaam (twee zips tegelijk)");
  ok(l.map(x => x.wie).join("|") === "Test Boer|Test Boer|", "veld blijft heel bij Test Boer, ook de lijn die net buiten zijn perceel ligt; het andere veld bij niemand");
  ok(JSON.stringify([l[0].a, l[0].b]) === JSON.stringify([A, B]), "AB-lijn: precies A en B, niet de verlenging");
  // Onafhankelijk nagerekend met de kromtestralen van WGS84
  const f = 52.6 * Math.PI / 180, e2 = 0.00669437999, W = 1 - e2 * Math.sin(f) ** 2, N = 6378137 / Math.sqrt(W), M = N * (1 - e2) / W;
  const dx = (l[1].b[0] - 4.905) * Math.PI / 180 * N * Math.cos(f), dy = (l[1].b[1] - 52.6) * Math.PI / 180 * M;
  ok(Math.abs(Math.atan2(dx, dy) - h) < 1e-5 && Math.abs(Math.hypot(dx, dy) - 200) < 0.05, "A + koers: goede richting, 200 m");
  ok(l[2].pts && l[2].pts.length === 4 && l[2].a[0] === 4.91 && l[2].b[0] === 4.9106, "bocht: alle punten, dubbel punt eruit");
  ok(/3 lijnen uit 2 Valtra-velden/.test(await hint()) && /De buitenlijn staat op de kaart/.test(await hint()) && /1 lijn van een onbekende soort/.test(await hint()), "melding: aantallen, grens en onbekende soort");
  await kies([["alles.zip", zip([["Field_Proefveld Twee.zip", zip([["Field_Proefveld Twee.kml", veld2]])]])]]);
  ok((await lijnen()).length === 3 && /Geen nieuwe lijnen\. 1 stond er al in/.test(await hint()), "zip in een zip, en nog eens inlezen geeft geen dubbele");
  await kies([["stuk.zip", Buffer.from("PK kapot bestand zonder inhoud......")], ["los.kml", Buffer.from(kml("Los veld", lijn("voor", 0, [[4.92, 52.6], [4.921, 52.6]])))]]);
  l = await lijnen();
  ok(l.length === 4 && l[3].veld === "Los veld" && /Niet gelukt: stuk\.zip/.test(await hint()), "kapotte zip gemeld, losse kml ernaast gewoon ingelezen");
  // Na de laatste import staat de kaart op "Los veld" (1,4 km verderop); na de tik op de koers van lijn 1 staat die in beeld
  const inBeeld = () => p.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(), e = [...document.querySelectorAll("#map .leaflet-tooltip, #map .leaflet-marker-icon")].find(x => x.textContent.includes("Proefveld Een · links")); if (!e) return null; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return x > m.left && x < m.right && y > m.top && y < m.bottom; });
  const voor = await inBeeld(); await p.click("#trekLijst .naarlijn >> nth=0"); await p.waitForTimeout(400);
  ok(voor === false && await inBeeld() === true && await p.evaluate(() => window.scrollY) === 0, "tik op de koers: die lijn komt in beeld");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#trekDown")]); const z = fs.readFileSync(await dl.path()).toString("latin1");
  ok(z.includes("/Proefveld Een/Swaths.shp") && z.includes("/Proefveld Twee/Swaths.shp") && z.includes("a plus"), "export naar de Trimble: de Valtra-velden zitten erin");
  // Naar de Valtra: ISOXML 4 uit dezelfde lijst, en weer in te lezen met dezelfde punten
  const [dlV] = await Promise.all([p.waitForEvent("download"), p.click("#valtraDown")]), vz = fs.readFileSync(await dlV.path()), vt = vz.toString("utf8");
  fs.mkdirSync(path.join(__dirname, "uit"), { recursive: true }); fs.writeFileSync(path.join(__dirname, "uit", "naar-valtra.zip"), vz);
  const ids = [...vt.matchAll(/ A="((?:PFD|GGP|GPN)-\d+)"/g)].map(m => m[1]);
  ok(/^valtra-.*\.zip$/.test(dlV.suggestedFilename()) && vt.includes("TASKDATA/TASKDATA.XML") && /VersionMajor="4"/.test(vt) && ids.length === 11 && new Set(ids).size === 11, "Naar de Valtra: zip met TASKDATA, elk veld en elke lijn een eigen nummer");
  const voorV = await lijnen(); await p.evaluate(() => { document.getElementById("trekWis").click(); document.getElementById("trekWis").click(); }); ok((await lijnen()).length === 0, "lijst leeg");
  await kies([["terug.zip", vz]]); await p.click("#valtraAlles"); await p.click("#valtraToe"); await p.click("#valtraStop");
  const kort = x => x.map(y => [y.veld, y.naam, (y.pts || [y.a, y.b]).map(c => c.map(d => d.toFixed(8)))].join("|")).sort().join("\n");
  ok(kort(await lijnen()) === kort(voorV.map(y => ({ ...y, veld: (y.wie || "00") + " " + y.veld }))), "heen en terug: zelfde velden (met de boer of 00 ervoor), namen en punten (rechte lijnen en bocht)");
  // ISOXML (TASKDATA.XML): veel bewerkt oppervlak ertussen (ruim 3 MB, zodat het in stukjes binnenkomt), lijnen moeten er allemaal uit
  const pnt = (c, s) => `<PNT A="${s}" C="${c[1]}" D="${c[0]}" E="0"/>`, gpn = (n, soort, punten, extra = "") => `<GGP A="GGP-1" B="${n}"><GPN A="GPN-1" B="${n}" C="${soort}"${extra}><LSG A="5">${punten}</LSG></GPN></GGP>`;
  const vlak = (n, soort) => Array.from({ length: n }, (_, i) => `<PLN A="${soort}" B="v${"x".repeat(i % 97)}"><LSG A="1">${pnt([4.9 + i / 1e6, 52.6], 2).repeat(12)}</LSG></PLN>`).join("\n");
  const pfd = (naam, inhoud) => `<PFD A="PFD-1" C="${naam}" D="0">${vlak(700, 8)}${inhoud}${vlak(300, 8)}</PFD>`;
  const iso = `\uFEFF<?xml version="1.0" encoding="UTF-8"?>\n<ISO11783_TaskData VersionMajor="4" VersionMinor="2">` +
    pfd("Iso &amp; Één", vlak(1, 1) + gpn("ab", 1, pnt(B, 7) + pnt(A, 6)) + gpn("plus", 2, pnt([4.905, 52.6], 6), ` G="${h * 180 / Math.PI}"`)) +
    pfd("Iso Twee", gpn("krom", 3, bocht.map((c, i) => pnt(c, i === 0 ? 6 : i === bocht.length - 1 ? 7 : 9)).join("")) + gpn("cirkel", 4, pnt(A, 6))) + pfd("Iso Leeg", "") +
    `<TSK A="TSK-1" B="taak" E="PFD-1"><GGP A="GGP-9" B="nep"/></TSK></ISO11783_TaskData>`;
  const isoZip = zip([["TASKDATA/LINKLIST.XML", "<x/>"], ["TASKDATA/TASKDATA.XML", iso]]);
  await kies([["CompletedTasks.zip", isoZip]]);
  ok((await lijnen()).length === 4 && /2 velden met samen 3 lijnen/.test(await hint()) && await p.isVisible("#valtraKies") && /1 lege/.test(await p.textContent("#valtraKop")) && await p.isDisabled("#valtraToe"), "ISOXML: eerst kiezen, nog niks in de lijst");
  ok(await p.evaluate(() => { const b = document.getElementById("valtraKies").getBoundingClientRect(); return b.top >= 0 && b.top < innerHeight; }), "keuzelijst in beeld");
  await p.fill("#valtraZoek", "één"); 
  ok(await p.locator("#valtraLijst label:visible").count() === 1, "zoeken in de velden"); await p.locator("#valtraLijst").scrollIntoViewIfNeeded(); await p.screenshot({ path: (fs.mkdirSync(path.join(__dirname, "uit"), { recursive: true }), path.join(__dirname, "uit", "valtra-kies.png")) });
  await p.click("#valtraLijst label:visible"); await p.fill("#valtraZoek", ""); await p.click("#valtraToe"); await p.waitForTimeout(200);
  l = (await lijnen()).slice(4);
  ok(l.length === 2 && l.every(x => x.veld === "Iso & Één") && JSON.stringify([l[0].a, l[0].b]) === JSON.stringify([A, B]) && l[1].naam === "plus" && /1 lege buitenlijn/.test(await hint()), "alleen het aangevinkte veld; A en B op soort, niet op volgorde");
  const ex = (l[1].b[0] - 4.905) * Math.PI / 180 * N * Math.cos(f), ey = (l[1].b[1] - 52.6) * Math.PI / 180 * M;
  ok(Math.abs(Math.atan2(ex, ey) - h) < 1e-5, "ISOXML A + koers: graden goed omgerekend");
  await p.click("#valtraAlles"); await p.click("#valtraToe"); await p.waitForTimeout(200); l = (await lijnen()).slice(6);
  ok(l.length === 1 && l[0].pts.length === 4 && /2 stonden er al in/.test(await hint()) && /1 lijn van een onbekende soort/.test(await hint()), "alles aanvinken: bocht erbij, geen dubbele, onbekende soort gemeld");
  await p.click("#valtraStop"); ok(!await p.isVisible("#valtraKies"), "Sluiten");
  await kies([["TASKDATA.XML", Buffer.from(iso)], ["x.rar", Buffer.from("Rar!\x1a\x07\x00")], ["half.xml", Buffer.from(iso.slice(0, 5e5))]]);
  ok(/2 velden met samen 3 lijnen/.test(await hint()) && /Niet gelukt: x\.rar, half\.xml/.test(await hint()) && /\.rar kan de app niet openen/.test(await hint()) && (await lijnen()).length === 7, "losse TASKDATA.XML ook; .rar en afgebroken bestand netjes gemeld");
  fs.mkdirSync(path.join(__dirname, "uit"), { recursive: true }); await p.screenshot({ path: path.join(__dirname, "uit", "valtra.png") });
  // ISOXML versie 3 van de kleine Trimble (Precision-IQ): LSG direct onder het veld
  const iso3 = `<ISO11783_TaskData VersionMajor="3" VersionMinor="0"><CTR A="CTR1" B="Test"/><PFD A="PFD1" C="Trimble veld" D="0" E="CTR1"><LSG A="5" B="AB01" D="100">${pnt([4.95, 52.6], 2) + pnt([4.951, 52.601], 2)}</LSG><LSG A="1">${pnt(A, 2) + pnt(B, 2)}</LSG><LSG A="5" B="krom">${bocht.map(c => pnt([c[0] + 0.05, c[1]], 2)).join("")}</LSG></PFD></ISO11783_TaskData>`;
  const was3 = (await lijnen()).length; await kies([["stick.zip", zip([["Output_AgData/TASKDATA/TASKDATA.XML", iso3]])]]); l = (await lijnen()).slice(was3);
  ok(l.length === 2 && l[0].veld === "Trimble veld" && l[0].naam === "AB01" && !l[0].pts && l[1].naam === "krom" && l[1].pts.length === 4, "ISOXML 3 van de kleine Trimble: rechte lijn en bocht");
  // Lange lijst (honderden lijnen): 40 rijen tegelijk, zoeken, en op de kaart alleen namen als er weinig in beeld zijn
  const veelIso = `<ISO11783_TaskData>` + Array.from({ length: 150 }, (_, i) => `<PFD A="PFD-${i}" C="Veel ${String(i).padStart(3, "0")}" D="0">` + gpn("n1", 1, pnt([4.7 + i / 1000, 52.5], 6) + pnt([4.7 + i / 1000, 52.502], 7)) + gpn("n2", 1, pnt([4.7 + i / 1000, 52.51], 6) + pnt([4.7 + i / 1000, 52.512], 7)) + "</PFD>").join("") + "</ISO11783_TaskData>";
  await kies([["TASKDATA.XML", Buffer.from(veelIso)]]); await p.click("#valtraAlles"); await p.click("#valtraToe"); await p.click("#valtraStop"); await p.waitForTimeout(400); // Leaflet laat oude bordjes 0,2 s uitdoven
  const rij = () => p.locator("#trekLijst li:not(.boerkop)").count(), bordjes = () => p.locator("#map .leaflet-tooltip.trekl").count();
  ok((await lijnen()).length === 309 && await rij() === 40 && await bordjes() === 0 && await p.isVisible("#trekMeer"), "309 lijnen: 40 in de lijst, geen naambordjes over elkaar op de kaart");
  await p.click("#trekMeer"); ok(await rij() === 80, "Toon er nog 40");
  await p.fill("#trekZoek", "veel 123"); ok(await rij() === 2 && /2 van 309/.test(await p.textContent("#trekZoekTel")) && !await p.isVisible("#trekMeer"), "zoeken op veldnaam");
  await p.click("#trekLijst .naarlijn >> nth=0"); await p.waitForTimeout(400);
  const nb = await bordjes(); ok(nb > 0 && nb <= 60 && await p.locator("#map .leaflet-tooltip.trekl", { hasText: "Veel 123 · n1" }).count() === 1, "ingezoomd: naambordjes van wat in beeld is (" + nb + ")");
  await p.locator("#trekLijst li button.x").first().click(); ok((await lijnen()).length === 308 && await rij() === 1, "lijn weghalen uit de gezochte lijst");
  const [dl2] = await Promise.all([p.waitForEvent("download"), p.click("#trekDown")]); const z2 = fs.readFileSync(await dl2.path()).toString("latin1");
  ok(z2.includes("/Veel 000/Swaths.shp") && z2.includes("/Veel 149/Swaths.shp"), "export: alle lijnen, ook die niet in de lijst of in beeld zijn");
  // Buitenlijnen: uit de KML (Proefveld Een, eerder ingelezen) en uit een ISOXML, ook van een veld zonder lijnen; uitgedund bewaard, op de kaart, niet in de export
  const db = () => p.evaluate(() => JSON.parse(Opslag.getItem("kaartValtraGrens") || "[]"));
  ok((await db()).map(v => v.veld).join() === "Proefveld Een" && (await db())[0].randen[0].length === 3, "buitenlijn uit de KML bewaard");
  const rx = 100 / (111320 * Math.cos(f)), ry = 200 / 111267, hoek = [[4.95, 52.6], [4.95 + rx, 52.6], [4.95 + rx, 52.6 + ry], [4.95, 52.6 + ry]]; // 100 x 200 m = 2 ha
  const rond = hoek.flatMap((c, i) => Array.from({ length: 250 }, (_, k) => { const z = hoek[(i + 1) % 4]; return [c[0] + (z[0] - c[0]) * k / 250, c[1] + (z[1] - c[1]) * k / 250]; }));
  const isoR = `<ISO11783_TaskData>` + ["Rand zonder lijn", "Rand met lijn"].map((n, i) => `<PFD A="PFD-${i}" C="${n}" D="0">${vlak(200, 8)}<PLN A="1" B="grens"><LSG A="1">${rond.map(c => pnt([c[0] + i / 100, c[1]], 2)).join("")}</LSG><LSG A="2">${pnt(A, 2) + pnt(B, 2)}</LSG></PLN>${vlak(200, 8)}${i ? gpn("ab", 1, pnt([4.96, 52.6], 6) + pnt([4.96, 52.601], 7)) : ""}</PFD>`).join("") + `</ISO11783_TaskData>`;
  const voorR = (await lijnen()).length; await kies([["rand.zip", zip([["TASKDATA/TASKDATA.XML", isoR]])]]);
  ok(/2 velden met samen 1 lijnen gevonden, 2 met een buitenlijn/.test(await hint()) && /2,00 ha/.test(await p.textContent("#valtraLijst")), "ISOXML: velden met een buitenlijn, ook zonder lijn, met hectares");
  await p.click("#valtraGrensAlle"); await p.waitForTimeout(300); const g = await db();
  ok(g.length === 3 && (await lijnen()).length === voorR && g.slice(1).every(v => v.randen.length === 1 && v.randen[0].length === 4), "alle buitenlijnen erbij, 1000 punten worden 4 hoeken, lijst niet veranderd");
  ok(await p.locator("#map path[stroke='#d6249f']").count() >= 2 && await p.locator("#valtraGrensNaar option").count() === 4, "roze stippellijnen op de kaart, velden in Ga naar");
  await p.selectOption("#valtraGrensNaar", { label: "Rand met lijn · 2,00 ha" }); await p.waitForTimeout(400);
  ok(await p.locator("#map .vgrens", { hasText: "Rand met lijn · 2,00 ha" }).count() === 1, "Ga naar: veld met naam en hectares in beeld");
  await p.click("#valtraGrensToon"); ok(await p.locator("#map path[stroke='#d6249f']").count() === 0, "uit te zetten"); await p.click("#valtraGrensToon");
  await p.click("#tabNamen"); ok(await p.locator("#map path[stroke='#d6249f']").count() === 0, "alleen op het tabblad AB-lijnen");
  await p.reload(); await p.waitForTimeout(1200); await p.click("#tabTrek"); await p.waitForTimeout(300);
  ok(await p.locator("#map path[stroke='#d6249f']").count() >= 1 && (await db()).length === 3, "na opnieuw openen staan ze er nog");
  await p.screenshot({ path: path.join(__dirname, "uit", "valtra-buitenlijn.png") });
  await p.click("#valtraGrensWis"); ok((await db()).length === 3, "wissen: eerst nog eens tikken"); await p.click("#valtraGrensWis");
  ok((await db()).length === 0 && !await p.isVisible("#valtraGrensBox") && (await lijnen()).length === voorR, "gewist, de AB-lijnen blijven");
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
