// Nieuwe telefoon met eigen bedrijven: niks vanzelf naar de groep; samenvoegen / delen / weghalen; mogelijk dubbel; waarschuwing bij bewaren
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const { maak } = require("./groep-harness.js");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180, ky = 111132.92 - 559.82 * Math.cos(2 * f), kx = 111412.84 * Math.cos(f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, x) => { const geometry = poly([[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]]); return { key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
const G = maak({ props: { GROEPSCODE: "testcode", BEHEERCODE: "beheer-123456" } });
const data = () => G.blad("data") || [];
const inGroep = id => data().some(r => r[0] === id && !String(r[6]).trim());
async function telefoon(browser, d) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", async r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.startsWith("https://script.google.com/")) { const out = r.request().method() === "POST" ? G.post(JSON.parse(r.request().postData())) : G.get(Object.fromEntries(new URL(u).searchParams)); return r.fulfill({ contentType: "application/json", body: JSON.stringify(out) }); }
    return r.fulfill({ status: 404, body: "" });
  });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartGroep", JSON.stringify(d.groep)); localStorage.setItem("kaartNamen", JSON.stringify(d.namen)); if (d.selectie) localStorage.setItem("kaartTestSelectie", JSON.stringify(d.selectie));
    localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 15 })); }, Object.assign({ c: ll(300, 50) }, d));
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(3500);
  return p;
}
const bijwerken = async p => { await p.click("#bInst"); await p.click("#grSync"); await p.waitForTimeout(2500); await p.click("#bInst"); };
const namenVan = p => p.evaluate(() => JSON.parse(Opslag.getItem("kaartNamen") || "[]").map(n => n.naam + (n.lokaal ? "*" : "")).sort().join(","));
(async () => {
  const browser = await chromium.launch();
  // Piet: begint de groep (leeg), met per ongeluk al twee keer hetzelfde bedrijf
  const piet = await telefoon(browser, { groep: { aan: true, naam: "Piet", code: "testcode", apparaat: "app-piet" }, namen: [
    { naam: "Joris Testboer", ts: 1, sel: [P("j1", 0), P("j2", 110)], erf: { lat: 52.68, lon: 5.2, adres: "Akkerweg 16A, 1234HG Testdorp" } },
    { naam: "Joris dubbel", ts: 2, sel: [P("j1", 0), P("j2", 110)] },
    { naam: "Kees", ts: 3, sel: [P("k1", 400)] }] });
  ok(inGroep("naam:joris testboer") && inGroep("naam:joris dubbel") && inGroep("naam:kees"), "groep was leeg: Piet deelt gewoon alles (ook zijn dubbele)");
  // Johan: nieuwe telefoon met eigen bedrijven
  const johan = await telefoon(browser, { groep: { aan: true, naam: "Johan", code: "testcode", apparaat: "app-johan" }, namen: [
    { naam: "ruiter", ts: 5, sel: [P("j1", 0), P("j2", 110), P("j3", 220)], km: { wat: "UAN", lha: 200 } },
    { naam: "Nieuwboer", ts: 6, sel: [P("n1", 800)] },
    { naam: "kees", ts: 7, sel: [P("k1", 400)] }] });
  ok(!inGroep("naam:ruiter") && !inGroep("naam:nieuwboer"), "Johan in de groep: zijn eigen bedrijven gaan NIET vanzelf mee");
  console.log("   Johan: " + await namenVan(johan));
  ok(await namenVan(johan) === "Joris Testboer,Joris dubbel,Kees,Nieuwboer*,ruiter*", "Johan: groep binnen, eigen bedrijven op 'niet gedeeld' (kees = Kees, samengevoegd)");
  await johan.click("#tabNamen"); await johan.waitForTimeout(300);
  await (await johan.$("#nietGedeeld")).screenshot({ path: __dirname + "/dub-nietgedeeld.png" });
  const ng = await johan.textContent("#nietGedeeld");
  console.log("   " + ng.replace(/\s+/g, " ").slice(0, 300));
  ok(/Niet gedeeld met de groep \(2\)/.test(ng) && /ruiter.*lijkt op Joris (Testboer|dubbel) \(2 van 3 percelen gelijk\)/.test(ng) && /Nieuwboer.*lijkt op geen bedrijf/.test(ng), "Bedrijven: kaartje Niet gedeeld, ruiter lijkt op Joris (2 van 3)");
  // Samenvoegen: ruiter → Joris (perceel j3 en de kunstmest gaan mee)
  await johan.click("#nietGedeeld .btn:has-text('Samenvoegen met')"); await johan.waitForTimeout(300);
  const nJ = await johan.evaluate(() => JSON.parse(Opslag.getItem("kaartNamen")).filter(n => /^Joris/.test(n.naam)).map(n => n.naam + ":" + n.sel.length + (n.km ? ":km" : "")).join(","));
  console.log("   " + nJ);
  ok(!/ruiter/.test(await namenVan(johan)) && /:3:km/.test(nJ), "samengevoegd: ruiter weg, Joris heeft nu 3 percelen en de kunstmest");
  // Nieuwboer delen
  await johan.click("#nietGedeeld .btn:has-text('Delen met de groep')"); await johan.waitForTimeout(200);
  await bijwerken(johan);
  ok(inGroep("naam:nieuwboer") && !inGroep("naam:ruiter"), "Nieuwboer gedeeld: nu in de groep; ruiter nooit in de groep geweest");
  const jr = data().find(r => r[0] === "naam:joris testboer" || r[0] === "naam:joris dubbel" && JSON.parse(r[7]).p && Object.keys(JSON.parse(r[7]).p).length === 3);
  ok(data().some(r => /^naam:joris/.test(r[0]) && Object.keys(JSON.parse(r[7]).p).length === 3 && JSON.parse(r[7]).km), "groep: de samengevoegde Joris heeft de 3 percelen en de kunstmest");
  ok(await johan.$("#nietGedeeld") === null, "niks meer 'niet gedeeld'");
  // Piet: mogelijk dubbel (Joris Testboer en Joris dubbel)
  await bijwerken(piet); await piet.click("#tabNamen"); await piet.waitForTimeout(300);
  await (await piet.$("#dubbelBox")).screenshot({ path: __dirname + "/dub-dubbel.png" });
  const db = await piet.textContent("#dubbelBox");
  console.log("   " + db.replace(/\s+/g, " "));
  ok(/Mogelijk dubbel \(1\)/.test(db) && /Joris dubbel weghalen \(staat al in Joris Testboer\)/.test(db) && /Joris Testboer weghalen \(1 perceel gaat naar Joris dubbel\)/.test(db) && !/Samenvoegen in/.test(db), "Piet: Mogelijk dubbel, precies gelijk: knoppen 'Joris dubbel weghalen (staat al in Joris Testboer)' Andersom blijft (Joris Testboer heeft er 1 meer)");
  await piet.click("#dubbelBox .btn:has-text('Joris dubbel weghalen')"); await piet.waitForTimeout(300);
  await bijwerken(piet);
  ok(!inGroep("naam:joris dubbel") && inGroep("naam:joris testboer"), "samengevoegd: Joris dubbel ook uit de groep, Joris Testboer blijft");
  ok(await piet.$("#dubbelBox") === null, "geen dubbel meer");
  // Bewaren: waarschuwing als de percelen al bij een bedrijf horen
  await bijwerken(johan); await johan.click("#tabNamen"); await johan.waitForTimeout(200);
  console.log("   Johan na alles: " + await namenVan(johan));
  ok(!/Joris dubbel/.test(await namenVan(johan)), "Johan: Joris dubbel ook bij hem weg");
  // Simon: nieuw in de groep zonder eigen bedrijven, tikt percelen aan die al bij Joris horen en bewaart ze onder een nieuwe naam
  const simon = await telefoon(browser, { groep: { aan: true, naam: "Simon", code: "testcode", apparaat: "app-simon" }, namen: [], selectie: [P("j1", 0), P("j2", 110)] });
  await simon.fill("input[placeholder^='Bedrijf, bijv']", "Joris R");
  await simon.click("button:has-text('Bewaar onder bedrijf')"); await simon.waitForTimeout(200);
  const hint = await simon.evaluate(() => document.body.innerText);
  ok(/horen al bij Joris Testboer/.test(hint) && await simon.$("button:has-text('Toch apart bewaren')") !== null && !/Joris R\b/.test(await namenVan(simon)), "bewaren: eerst waarschuwing 'horen al bij Joris Testboer', knop Toch apart bewaren, nog niks bewaard");
  await simon.click("button:has-text('Toch apart bewaren')"); await simon.waitForTimeout(300);
  ok(/(^|,)Joris R(,|$)/.test(await namenVan(simon)), "nog eens tikken: toch apart bewaard");
  await bijwerken(simon);
  ok(inGroep("naam:joris r"), "Simon zat al in de groep: zijn nieuwe bedrijf gaat gewoon mee");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
