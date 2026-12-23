// Werkbreedte als band om de AB-lijnen, met de afstand van de rand tot de kant
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180, ky = 110574, kx = 111320 * Math.cos(f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const boog = (r, n) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI / 2 * i / n; return [r * Math.cos(t), r * Math.sin(t)]; });
const sector = [[0, 0]].concat(boog(120, 90)).map(p => ll(...p)); sector.push(ll(0, 0));
const vierkant = [[200, 0], [400, 0], [400, 200], [200, 200], [200, 0]].map(p => ll(...p));
const G = c => ({ type: "Polygon", coordinates: [c] });
const Q = (key, c) => ({ key, gewas: "Gras", jaar: 2026, ha: Perceel.oppervlakteHa(G(c)), bron: "online", geometry: G(c), oever: {}, alt: { geen: true } });
// De gekozen werkbreedte (kaartTrimble.breedte, leeg = geen machine)
const gekozen = p => p.evaluate(() => (JSON.parse(localStorage.getItem("kaartTrimble")) || {}).breedte || "");
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  const boogPts = boog(117, 40).map(p => ll(...p)).slice(3, 38); // 3 m binnen de ronde rand
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Jan", ts: 1, sel: [d.q1, d.q2] }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Jan"));
    localStorage.setItem("kaartTestSelectie", JSON.stringify([d.q1, d.q2])); localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 16 }));
    localStorage.setItem("kaartTrimble", JSON.stringify({ breedte: "" })); localStorage.setItem("kaartMachines", JSON.stringify([{ naam: "Zaaier", breedte: 6, rondes: 1 }, { naam: "Spuit", breedte: 27, rondes: 1 }]));
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([
      { id: "r", veld: "perceel 2", naam: "Binnen", a: d.ra, b: d.rb },
      { id: "o", veld: "perceel 2", naam: "Buiten", a: d.oa, b: d.ob },
      { id: "m", veld: "perceel 2", naam: "Midden", a: d.ma, b: d.mb },
      { id: "b", veld: "perceel 1", naam: "Bocht 1", a: d.bp[0], b: d.bp[d.bp.length - 1], pts: d.bp }])); },
    { q1: Q("s", sector), q2: Q("v", vierkant), c: ll(250, 90), ra: ll(396, 20), rb: ll(396, 180), oa: ll(199, 180), ob: ll(199, 20), ma: ll(300, 20), mb: ll(300, 180), bp: boogPts });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(300);
  ok((await p.$$("#trekBandKies .btn")).length === 4 && !(await gekozen(p)) && await p.getAttribute("#trekBandKies .btn:has-text('Band op de kaart')", "aria-pressed") === "false", "niks gekozen, knoppen Zaaier, Spuit, Band op de kaart (uit) en Knoppen aanpassen");
  ok(!(await p.$("#trek_breedte")), "geen typvakje meer");
  ok(!(await p.$(".bandt")), "zonder werkbreedte geen band");
  await p.click("#trekBandKies .btn:has-text('Zaaier')"); await p.waitForTimeout(300);
  await (await p.$("#trekBandKies")).scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(__dirname, "uit", "band-paneel.png") });
  ok(await gekozen(p) === "6" && await p.getAttribute("#trekBandKies .btn:has-text('Zaaier')", "aria-pressed") === "true" && await p.getAttribute("#trekBandKies .btn:has-text('Band op de kaart')", "aria-pressed") === "true", "Zaaier gekozen: werkbreedte 6, knop ingedrukt, band aan");
  const meta = await p.$$eval("#trekLijst li .meta", m => m.map(x => x.textContent));
  meta.forEach(m => console.log("   " + m));
  ok(/werkbreedte 6 m: rand 1 m van de kant$/.test(meta[0]), "lijn 4 m binnen de kant: rand 1 m van de kant");
  ok(/werkbreedte 6 m: steekt tot 4 m over de kant$/.test(meta[1]), "lijn 1 m buiten de kant: 4 m over de kant");
  ok(!/werkbreedte/.test(meta[2]), "lijn midden in het perceel: geen kant in de buurt");
  ok(/werkbreedte 6 m: rand 0(,\d)?(–0,\d)? m van de kant$/.test(meta[3]), "bocht 3 m binnen de ronde rand: rand ± 0 m van de kant");
  const lbl = await p.$$eval(".bandt", m => m.map(x => x.textContent + (x.classList.contains("over") ? " (rood)" : "")));
  console.log("   labels: " + lbl.join(" | "));
  ok(lbl.length === 3 && lbl.filter(t => /rood/.test(t)).length === 1 && lbl.includes("4 m over de kant (rood)") && lbl.includes("1 m van de kant"), "labels op de kaart, over de kant rood");
  const breedte = async () => ({ px: 6 / (40075016.686 * Math.cos(52.6808 * Math.PI / 180) / Math.pow(2, 24)), w: await p.$$eval("path[stroke='#3bc9db']", m => m.map(e => +e.getAttribute("stroke-width"))) });
  let b = await breedte(); ok(b.w.length === 4 && b.w.every(w => Math.abs(w - b.px) < 0.2), "4 banden, " + b.w[0].toFixed(1) + " px = 6 m");
  await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(800);
  let b2 = await breedte(); ok(Math.abs(b2.w[0] - 2 * b.w[0]) < 0.05, "inzoomen: band twee keer zo dik (" + b2.w[0].toFixed(1) + " px)");
  await p.click(".leaflet-control-zoom-out"); await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(__dirname, "uit", "band.png") });
  // Band per lijn: blauw knopje in de lijst
  const banden = async () => (await p.$$("path[stroke='#3bc9db']")).length;
  const bk = n => p.click("#trekLijst li:nth-child(" + n + ") .bandk").then(() => p.waitForTimeout(250));
  const bkAan = async () => (await p.$$eval("#trekLijst .bandk", k => k.map(x => x.getAttribute("aria-pressed") === "true" ? 1 : 0))).join("");
  const hoofd = () => p.getAttribute("#trekBandKies .btn:has-text('Band op de kaart')", "aria-pressed");
  ok(await bkAan() === "1111", "band aan: knopje bij alle lijnen aan");
  await bk(2);
  ok(await bkAan() === "1011" && await banden() === 3 && !/werkbreedte/.test(await p.textContent("#trekLijst li:nth-child(2) .meta")) && !(await p.$(".bandt.over")), "lijn 2 uit: 3 banden, zijn label en afstand weg");
  await p.screenshot({ path: path.join(__dirname, "uit", "band-perlijn.png"), fullPage: true });
  await p.click("#trekBandKies .btn:has-text('Spuit')"); await p.click("#trekBandKies .btn:has-text('Zaaier')"); await p.waitForTimeout(250);
  ok(await bkAan() === "1011", "andere machine: keuze per lijn blijft");
  await bk(1); await bk(3); await bk(4);
  ok(await bkAan() === "0000" && await hoofd() === "false" && await banden() === 0, "laatste uit: Band op de kaart ook uit");
  await bk(3);
  ok(await bkAan() === "0010" && await hoofd() === "true" && await banden() === 1, "band stond uit, tik bij lijn 3: alleen daar een band");
  ok(JSON.parse(await p.evaluate(() => localStorage.getItem("kaartTrekLijnen"))).map(l => l.geenBand ? 0 : 1).join("") === "0010", "bewaard bij de lijn");
  await p.click("#trekBandKies .btn:has-text('Band op de kaart')"); await p.click("#trekBandKies .btn:has-text('Band op de kaart')"); await p.waitForTimeout(250);
  ok(await bkAan() === "1111" && await banden() === 4, "Band op de kaart uit en aan: weer bij alle lijnen");
  // slepen met ✎: band gaat mee
  await p.click("#trekLijst li:nth-child(1) button[aria-label='Lijn aanpassen']"); await p.waitForTimeout(300);
  ok((await p.$$("path[stroke='#3bc9db']")).length === 1 && (await p.$$(".bandt")).length === 1, "bij ✎ alleen de band van die lijn");
  const mk = await p.$$(".leaflet-marker-draggable"); const bb = await mk[0].boundingBox();
  await p.mouse.move(bb.x + 13, bb.y + 13); await p.mouse.down(); await p.mouse.move(bb.x - 20, bb.y + 13, { steps: 5 });
  ok(!(await p.$$eval(".bandt", m => m.map(x => x.textContent))).includes("1 m van de kant"), "tijdens slepen: label van die lijn weg");
  await p.mouse.up(); await p.waitForTimeout(400);
  const m0 = await p.textContent("#trekLijst li:nth-child(1) .meta"); console.log("   na slepen: " + m0);
  ok(/werkbreedte 6 m: (rand|steekt)/.test(m0) && !/rand 1 m van/.test(m0), "na slepen nieuwe afstand");
  // Spuit 27 m en Uit
  await p.click("#trekBandKies .btn:has-text('Spuit')"); await p.waitForTimeout(300);
  ok(/werkbreedte 27 m: steekt tot 1[0-9],5 m over/.test(await p.textContent("#trekLijst li:nth-child(2) .meta")), "Spuit 27: lijn buiten steekt 14,5 m over");
  await p.click("#trekLijst li:nth-child(1) button[aria-label='Klaar met aanpassen']"); await p.waitForTimeout(200); await p.evaluate(() => window.scrollTo(0, 0));
  ok((await p.$$("path[stroke='#3bc9db']")).length === 4, "klaar met aanpassen: alle banden weer terug");
  await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(700); await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(700);
  await p.screenshot({ path: path.join(__dirname, "uit", "band2.png"), clip: { x: 0, y: 40, width: 420, height: 500 } });
  await p.click("#trekBandKies .btn:has-text('Band op de kaart')"); await p.waitForTimeout(300);
  ok(!(await p.$(".bandt")) && !(await p.$("path[stroke='#3bc9db']")) && await gekozen(p) === "27", "band uit: band weg, breedte blijft 27");
  ok(JSON.parse(await p.evaluate(() => localStorage.getItem("kaartTrimble"))).bandAan === false, "bewaard in kaartTrimble.bandAan");
  ok(/krapste bocht/.test(await p.textContent("#trekLijst li:nth-child(4) .meta")) && !/werkbreedte/.test(await p.textContent("#trekLijst li:nth-child(4) .meta")), "band uit: geen afstand in de lijst");
  await p.click("#trekBandKies .btn:has-text('Band op de kaart')"); await p.click("#trekMachPas"); await p.fill("#trekMach .machrij:nth-of-type(3) input[aria-label='Breedte in m']", "3,5"); await p.click("#trekMachPas"); await p.waitForTimeout(300);
  ok(/werkbreedte 3,5 m/.test(await p.textContent("#trekLijst li:nth-child(2) .meta")), "gekozen machine op 3,5 zetten");
  // bocht tikken: band ook tijdens het tikken
  await p.click("#trekTik"); await p.click("#trekSoortBocht"); await p.waitForTimeout(200); await p.evaluate(() => window.scrollTo(0, 0));
  const r = await p.$eval("#map", e => e.getBoundingClientRect().toJSON());
  for (const [x, y] of [[.3, .3], [.5, .45], [.7, .5]]) { await p.mouse.click(r.x + r.width * x, r.y + r.height * y); await p.waitForTimeout(200); }
  ok((await p.$$("path[stroke='#3bc9db']")).length === 1, "tijdens bocht tikken alleen de band van de nieuwe bocht");
  // omzetten van de oude band-sleutel
  const c2 = await browser.newContext(); await c2.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const q = path.join(ROOT, new URL(u).pathname); return fs.existsSync(q) && fs.statSync(q).isFile() ? r.fulfill({ path: q }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await c2.addInitScript(() => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1); localStorage.setItem("kaartTrimble", JSON.stringify({ klant: "K", bedrijf: "B", breedte: "", band: "9,5" })); });
  const p2 = await c2.newPage(); p2.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; }); await p2.goto("https://app/index.html"); await p2.waitForTimeout(1200);
  const t2 = JSON.parse(await p2.evaluate(() => localStorage.getItem("kaartTrimble")));
  ok(t2.breedte === "9,5" && t2.bandAan === true && !("band" in t2) && t2.klant === "K", "oude band 9,5 → werkbreedte 9,5 en band aan");
  // Zelfgetypte breedte van voor versie 236 die bij geen machine hoort: eigen knop, uit te zetten
  const stand = () => p2.evaluate(() => JSON.parse(localStorage.getItem("kaartTrimble")));
  await p2.evaluate(() => { localStorage.setItem("kaartExpert", "true"); localStorage.setItem("kaartTrimble", JSON.stringify({ klant: "K", bedrijf: "B", breedte: "12", bandAan: true })); });
  await p2.reload(); await p2.waitForTimeout(1200); await p2.click("#tabTrek"); await p2.waitForTimeout(300);
  const los = await p2.$$eval("#trekBandKies .btn", k => k.map(x => x.textContent + (x.getAttribute("aria-pressed") === "true" ? "*" : ""))); console.log("   " + los.join(" | "));
  ok(los.includes("12 m*"), "oude breedte 12 zonder machine: eigen knop 12 m");
  await p2.click("#trekBandKies .btn:text-is('12 m')");
  let tk = await stand();
  ok(tk.breedte === "" && tk.bandAan === false && !(await p2.$("#trekBandKies .btn:text-is('12 m')")) && !(await gekozen(p2)), "nog eens tikken: breedte en band uit, knop weg");
  await p2.click("#trekBandKies .btn:has-text('Maiszaaier')"); await p2.click("#trekMachPas"); await p2.click("#trekMach .machrij:nth-of-type(4) button"); await p2.click("#trekMachPas");
  tk = await stand();
  ok(tk.breedte === "" && !(await p2.$("#trekBandKies .btn:has-text('Maiszaaier')")), "gekozen machine weggehaald: niks meer gekozen");
  await p2.evaluate(() => localStorage.setItem("kaartMachines", "null")); // weer de standaard machines
  // Knoppen aanpassen, ook als er nog geen lijnen in de lijst staan
  const knoppen = () => p2.$$eval("#trekBandKies .btn", k => k.map(x => x.textContent + (x.getAttribute("aria-pressed") === "true" ? "*" : "")));
  await p2.evaluate(() => localStorage.setItem("kaartExpert", "true"));
  await p2.reload(); await p2.waitForTimeout(1200); await p2.click("#tabTrek"); await p2.waitForTimeout(300);
  ok((await p2.$$("#trekLijst li")).length === 0, "geen lijnen in de lijst");
  ok(!(await p2.isVisible("#trekMachBox")), "vakje met machines eerst dicht");
  await p2.click("#trekBandKies .btn:has-text('Spuit')"); await p2.click("#trekMachPas");
  ok(await p2.isVisible("#trekMachBox") && await p2.textContent("#trekMachPas") === "Klaar met aanpassen", "Knoppen aanpassen: vakje open");
  const rij = n => "#trekMach .machrij:nth-of-type(" + n + ")"; // 1 = kopjes
  await p2.fill(rij(3) + " input[aria-label='Naam machine']", "Veldspuit");
  await p2.focus(rij(3) + " input[aria-label='Breedte in m']"); await p2.keyboard.press("Control+A"); await p2.keyboard.press("Backspace"); await p2.keyboard.type("28,5");
  let kn = await knoppen(); console.log("   " + kn.join(" | "));
  ok(kn.includes("Veldspuit 28,5 m*") && await gekozen(p2) === "28,5", "naam en breedte op de knop, gekozen machine: werkbreedte gaat mee");
  await p2.fill(rij(4) + " input[aria-label='Breedte in m']", "4,5"); kn = await knoppen();
  ok(kn.includes("Maiszaaier 4,5 m") && await gekozen(p2) === "28,5", "andere machine aanpassen: werkbreedte blijft");
  await (await p2.$("#trekBandKies")).scrollIntoViewIfNeeded(); await p2.screenshot({ path: path.join(__dirname, "uit", "band-knoppen.png") });
  await p2.click("#trekMachPas"); ok(!(await p2.isVisible("#trekMachBox")) && /Knoppen aanpassen/.test(await p2.textContent("#trekMachPas")), "Klaar met aanpassen: vakje dicht");
  await p2.reload(); await p2.waitForTimeout(1200);
  const mm = JSON.parse(await p2.evaluate(() => localStorage.getItem("kaartMachines"))), tb = JSON.parse(await p2.evaluate(() => localStorage.getItem("kaartTrimble")));
  ok(mm[1].naam === "Veldspuit" && mm[1].breedte === 28.5 && mm[1].rondes === 1 && mm[2].breedte === 4.5 && tb.breedte === "28,5", "na herladen bewaard");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
