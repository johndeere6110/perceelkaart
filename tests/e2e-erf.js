// Boerderij per bedrijf: zetten (zoeken, aantikken, eigen locatie), route, huisje, bewaard na herladen, mee via de groep
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180;
const ky = 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, x, b) => { const geometry = poly([[x, 0], [x + b, 0], [x + b, 100], [x, 100]]); return { key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
const NAMEN = [{ naam: "Jansen", ts: 1, sel: [P("j1", 0, 100), P("j2", 110, 200)] }, { naam: "Bakker", ts: 2, sel: [P("b1", 440, 150)], erf: { lat: 52.681, lon: 5.21, adres: "Dijkweg 1, Testdorp" } }];
const SHEET = { rijen: {} }; // nep-Apps Script
const HUIS = { lat: 52.6795, lon: 5.2031 };
async function maakCtx(browser, groepNaam, metNamen) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, geolocation: { latitude: 52.6777, longitude: 5.1999 }, permissions: ["geolocation"] });
  await ctx.route("**/*", async r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.includes("/locatieserver/search/v3_1/suggest")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ response: { docs: [{ weergavenaam: "Dorpsstraat 12, 1234 AB Testdorp", type: "adres", centroide_ll: "POINT(" + HUIS.lon + " " + HUIS.lat + ")" }] } }) });
    if (u.includes("/locatieserver/search/v3_1/reverse")) { const q = new URL(u).searchParams; return r.fulfill({ contentType: "application/json", body: JSON.stringify({ response: { docs: [{ weergavenaam: "Tikweg " + Math.round(+q.get("lat") * 1e4 % 100) + ", Testdorp" }] } }) }); }
    if (u.startsWith("https://script.google.com/")) {
      if (r.request().method() === "POST") { const b = JSON.parse(r.request().postData()); (b.rijen || []).forEach(x => { if (x.weg) delete SHEET.rijen[x.id]; else SHEET.rijen[x.id] = { id: x.id, soort: x.soort, van: x.van, apparaat: x.apparaat, bijgewerkt: Date.now(), data: JSON.stringify(x.data) }; }); return r.fulfill({ contentType: "application/json", body: '{"ok":true}' }); }
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, rijen: Object.values(SHEET.rijen) }) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    if (d.namen) { localStorage.setItem("kaartNamen", JSON.stringify(d.namen)); }
    if (d.groep) localStorage.setItem("kaartGroep", JSON.stringify({ aan: true, naam: d.groep, code: "test" }));
    localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.lat, lon: d.lon, z: 16 })); }, { namen: metNamen ? NAMEN : null, groep: groepNaam, lat: ll(150, 50)[1], lon: ll(150, 50)[0] });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  return p;
}
const knop = (p, t) => p.locator("#namenBox .btn", { hasText: new RegExp("^" + t + "$") }).first();
(async () => {
  const browser = await chromium.launch();
  const p = await maakCtx(browser, null, true);
  ok((await p.$$(".erf")).length === 1, "huisje van Bakker op de kaart (al ingesteld)");
  ok(/⌂ boerderij/.test(await p.textContent("body")), "bedrijvenlijst: Bakker met boerderij");
  // Jansen op de kaart zetten
  await p.click("#tabNamen"); await p.click("#namenLijstBox li:has-text('Jansen')"); await p.waitForTimeout(400);
  ok(!(await p.$("#erfRoute")), "nog geen route bij Jansen");
  if (!(await p.$("#bedrijfMenu"))) await p.click("#bBedrijfMenu"); await knop(p, "Boerderij").click(); await p.waitForTimeout(200);
  ok(await p.isVisible("#erfZoek") && /Nog niet ingesteld/.test(await p.textContent("#erfNu")), "paneel open");
  await p.fill("#erfZoek", "Dorpsstraat 12 Testdorp"); await p.waitForTimeout(600);
  ok(/Dorpsstraat 12/.test(await p.textContent("#erfLijst")), "zoekresultaat");
  await p.click("#erfLijst li"); await p.waitForTimeout(300);
  const href = await p.getAttribute("#erfRoute", "href");
  ok(href === "https://www.google.com/maps/dir/?api=1&destination=52.679500,5.203100", "route naar het gekozen adres (" + href + ")");
  ok((await p.$$(".erf")).length === 2 && (await p.$$(".erf.actief")).length === 1, "twee huisjes, die van Jansen uitgelicht");
  await p.screenshot({ path: path.join(__dirname, "uit", "erf-route.png") });
  const zicht = () => p.$$eval(".leaflet-tooltip.erfnaam", a => a.filter(e => getComputedStyle(e).visibility !== "hidden").map(e => e.textContent).sort().join(","));
  await p.evaluate(() => window.scrollTo(0, 0));
  ok(await zicht() === "Bakker,Jansen", "zoom 16: namen bij beide huisjes (" + await zicht() + ")");
  for (let i = 0; i < 2; i++) { await p.click(".leaflet-control-zoom-out"); await p.waitForTimeout(400); }
  ok(await zicht() === "Jansen", "verder weg: alleen de naam op de kaart (" + await zicht() + ")");
  const gat = () => p.$$eval(".erf", hs => hs.map(h => { const r = h.getBoundingClientRect(), c = { x: r.x + r.width / 2 }; const t = [...document.querySelectorAll(".leaflet-tooltip.erfnaam")].find(e => { const q = e.getBoundingClientRect(); return Math.abs(q.x + q.width / 2 - c.x) < 2; }); return t ? Math.round(r.top - t.getBoundingClientRect().bottom) : "?"; }).join(","));
  ok(/^[5-8],[5-8]$/.test(await gat()), "zoom 14: naam vlak boven het (kleinere) huisje, gat in px: " + await gat());
  const maat = () => p.$$eval(".erf", hs => hs.map(h => (h.classList.contains("actief") ? "A" : "") + Math.round(h.getBoundingClientRect().width)).sort().join(","));
  await p.waitForTimeout(300);
  ok(await maat() === "18,A18", "zoom 14: huisjes kleiner (" + await maat() + ")");
  for (let i = 0; i < 4; i++) { await p.click(".leaflet-control-zoom-out"); await p.waitForTimeout(350); }
  await p.waitForTimeout(300);
  ok(await maat() === "8,A8", "zoom 10: stipje, ook het gele (" + await maat() + ")");
  ok(await zicht() === "", "zoom 10: geen namen meer (" + await zicht() + ")");
  for (let i = 0; i < 4; i++) { await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(350); }
  for (let i = 0; i < 2; i++) { await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(400); }
  await p.waitForTimeout(300);
  ok(await maat() === "30,A30", "zoom 16: weer vol (" + await maat() + ")");
  ok(/^[5-8],[5-8]$/.test(await gat()), "zoom 16: naam vlak boven het huisje, gat in px: " + await gat());
  const letter = () => p.$$eval(".leaflet-tooltip.erfnaam", a => a.map(e => getComputedStyle(e).fontSize).join(","));
  ok(await letter() === "11px,11px", "zoom 16: namen 11px (" + await letter() + ")");
  await p.click(".leaflet-control-zoom-in"); await p.waitForTimeout(400);
  ok(await letter() === "12px,12px", "zoom 17: namen 12px (" + await letter() + ")");
  await p.click(".leaflet-control-zoom-out"); await p.waitForTimeout(400);
  const midden = await p.$$eval(".erf", hs => hs.map(h => { const r = h.getBoundingClientRect(); return r.x + r.width / 2; }));
  const lbl = await p.$$eval(".leaflet-tooltip.erfnaam", a => a.map(e => { const r = e.getBoundingClientRect(); return r.x + r.width / 2; }));
  ok(midden.length === 2 && lbl.every(x => midden.some(m => Math.abs(m - x) < 1)), "na weer inzoomen staan de namen gecentreerd boven de huisjes (" + midden.map(Math.round) + " / " + lbl.map(Math.round) + ")");
  // Herladen: blijft
  await p.reload(); await p.waitForTimeout(1200);
  ok(await p.getAttribute("#erfRoute", "href") === href, "na herladen nog steeds de boerderij");
  // Aantikken op de kaart
  if (!(await p.$("#bedrijfMenu"))) await p.click("#bBedrijfMenu"); await knop(p, "Boerderij").click(); await knop(p, "Aantikken op de kaart").click(); await p.waitForTimeout(200);
  await p.evaluate(() => window.scrollTo(0, 0));
  const box = await p.$eval("#map", e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width * 0.3, y: r.y + r.height * 0.3 }; });
  await p.mouse.click(box.x, box.y); await p.waitForTimeout(600);
  const href2 = await p.getAttribute("#erfRoute", "href");
  ok(href2 && href2 !== href, "aangetikt: nieuwe plek (" + href2 + ")");
  if (!(await p.$("#bedrijfMenu"))) await p.click("#bBedrijfMenu"); await knop(p, "Boerderij").click(); await p.waitForTimeout(200);
  ok(/Tikweg/.test(await p.textContent("#erfNu")), "adres erbij via reverse: " + await p.textContent("#erfNu"));
  // Ik sta er nu
  await knop(p, "Ik sta er nu").click(); await p.waitForTimeout(800);
  ok(await p.getAttribute("#erfRoute", "href") === "https://www.google.com/maps/dir/?api=1&destination=52.677700,5.199900", "Ik sta er nu: GPS-plek");
  // Tik op huisje van Bakker: popup met route en Percelen tonen
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.locator(".erf:not(.actief)").click(); await p.waitForTimeout(300);
  ok(/Bakker/.test(await p.textContent(".erfpop")) && /destination=52\.681000,5\.210000/.test(await p.getAttribute(".erfpop a", "href")), "popup Bakker met route");
  await p.locator(".erfpop button").click(); await p.waitForTimeout(500);
  ok(/Klaar met Bakker/.test(await p.textContent("body")), "Percelen tonen: Bakker op de kaart");
  // Weghalen (twee keer tikken)
  if (!(await p.$("#bedrijfMenu"))) await p.click("#bBedrijfMenu"); await knop(p, "Boerderij").click(); await p.waitForTimeout(100);
  await knop(p, "Weghalen").click(); await p.waitForTimeout(100);
  ok((await p.$$(".erf")).length === 2, "eerste tik op Weghalen: nog niet weg");
  await p.locator(".erfpaneel button", { hasText: "Tik nog eens" }).click(); await p.waitForTimeout(300);
  ok((await p.$$(".erf")).length === 1 && !(await p.$("#erfRoute")), "weggehaald");
  await p.context().close();

  // Groep: telefoon A zet een boerderij, telefoon B krijgt hem
  const A = await maakCtx(browser, "Piet", true);
  await A.waitForTimeout(1500);
  await A.click("#tabNamen"); await A.click("#namenLijstBox li:has-text('Jansen')"); await A.waitForTimeout(300);
  if (!(await A.$("#bedrijfMenu"))) await A.click("#bBedrijfMenu"); await knop(A, "Boerderij").click(); await A.fill("#erfZoek", "Dorpsstraat"); await A.waitForTimeout(600); await A.click("#erfLijst li");
  await A.waitForTimeout(4500);
  const rij = SHEET.rijen["naam:jansen"];
  ok(rij && JSON.parse(rij.data).erf && JSON.parse(rij.data).erf.adres === "Dorpsstraat 12, 1234 AB Testdorp", "groep: boerderij van Jansen staat in de sheet");
  const B = await maakCtx(browser, "Klaas", false);
  await B.waitForTimeout(2500);
  ok((await B.$$(".erf")).length === 2, "telefoon B: twee huisjes (Jansen en Bakker)");
  await B.evaluate(() => window.scrollTo(0, 0));
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
