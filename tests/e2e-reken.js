// Rekensommen vastleggen: meten (zakken zaad), water (bufferstrook en netto ha, strook vanaf de insteek) en bemesten (grenzen)
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
const clip = require(path.join(ROOT, "vendor/polygon-clipping/polygon-clipping.umd.min.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180;
const ky = 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const ring = pts => pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])]);
const poly = pts => ({ type: "Polygon", coordinates: [ring(pts)] });
const rechthoek = (x, y, b, h) => poly([[x, y], [x + b, y], [x + b, y + h], [x, y + h]]);
// Perceel van b × h m met linksonder (x, 0); zijden: s0 onder, s1 rechts, s2 boven, s3 links
const P = (key, x, b, h, oever) => { const geometry = rechthoek(x, 0, b, h); return { key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: oever || {}, alt: { geen: true } }; };
const bijna = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------- Water in perceel.js (zonder browser) ----------
console.log("water: strook vanaf de insteek (perceel.js)");
{
  const perceel = rechthoek(0, 0, 100, 100);
  const sloot = { droog: false, geometry: rechthoek(0, -4, 100, 3) }; // water van y = -4 tot -1, 1 m van de perceelrand
  const s1 = Perceel.waterStrook(perceel, [sloot], 3, clip);
  ok(bijna(s1.m2, 200, 3) && bijna(s1.vanLijn, s1.m2, 0.01), "3 m vanaf de waterlijn, sloot 1 m buiten het perceel: 2 m × 100 m = 200 m² binnen het perceel (" + s1.m2.toFixed(1) + ")");
  const talud = { talud: true, geometry: rechthoek(0, -1, 100, 1.5) }; // talud van y = -1 tot 0,5: insteek 0,5 m in het perceel
  const s2 = Perceel.waterStrook(perceel, [sloot, talud], 3, clip);
  ok(bijna(s2.m2, 300, 3) && bijna(s2.vanTalud, s2.m2, 3), "met talud: 3 m vanaf de insteek, het talud zelf telt niet: 300 m², alles van het talud (" + s2.m2.toFixed(1) + ")");
  const s3 = Perceel.waterStrook(perceel, [Object.assign({}, sloot, { droog: true })], 3, clip);
  ok(s3.m2 === 0, "droge sloot: geen strook");
  const s4 = Perceel.waterStrook(perceel, [sloot], 3, clip, { zijden: ["p0r0s2"] });
  ok(s4.m2 === 0, "alleen langs de bovenkant gevraagd (daar is geen water): geen strook");
  const ti = Perceel.totInsteek(perceel, [sloot], clip);
  ok(bijna(ti.m2, 100, 5), "tot de insteek: 1 m × 100 m tussen perceelrand en water = 100 m² (" + ti.m2.toFixed(1) + ")");
}

(async () => {
  const browser = await chromium.launch();
  const pagina = async (ls, view) => {
    const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
    await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
    await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
      Object.entries(d.ls).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
      localStorage.setItem("kaartTestView", JSON.stringify(d.view)); }, { ls, view });
    const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
    await p.goto("https://app/index.html"); await p.waitForTimeout(1500);
    return p;
  };

  // ---------- Water in de app: bufferstrook en netto ----------
  console.log("water: bufferstrook en netto ha in de lijst");
  {
    const sel = [
      P("w1", 0, 100, 100, { p0r0s0: "nat" }),                 // 1 ha, 100 m nat: 3 m = 300 m² (3 % van 1 ha: blijft 3 m)
      P("w2", 150, 250, 40, { p0r0s0: "nat", p0r0s2: "nat" }), // 1 ha, 500 m nat: 3 m en 1 m te veel (> 4 %), dus 0,5 m = 250 m²
      P("w3", 450, 100, 100, { p0r0s1: "lang" }),              // lang droog: altijd 1 m = 100 m²
      P("w4", 600, 100, 100, { p0r0s1: "droog" })];            // droge sloot: 0 m
    const p = await pagina({ kaartTestSelectie: sel }, { lat: ll(350, 50)[1], lon: ll(350, 50)[0], z: 15 });
    const txt = await p.$$eval(".w.num small", a => a.map(e => e.textContent));
    const ha = q => q.ha.toLocaleString("nl-NL", { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false });
    const netto = (q, af) => (q.ha - af).toLocaleString("nl-NL", { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false });
    console.log("   " + txt.map(t => t.replace(/\n/g, " | ")).join("  //  "));
    ok(txt.length === 4, "vier percelen in de lijst");
    ok(txt[0] === "bruto\nnetto " + netto(sel[0], 0.03) + "\n− bufferstrook 0,030", "100 m nat langs 1 ha: bufferstrook 3 m = 0,030 ha");
    ok(txt[1] === "bruto\nnetto " + netto(sel[1], 0.025) + "\n− bufferstrook 0,025", "500 m nat langs 1 ha: 3 m en 1 m zijn > 4 %, dus 0,5 m = 0,025 ha");
    ok(txt[2] === "bruto\nnetto " + netto(sel[2], 0.01) + "\n− bufferstrook 0,010", "100 m lang droog: 1 m = 0,010 ha");
    ok(txt[3] === "bruto\ngeen bufferstrook (droge sloot)", "droge sloot: geen bufferstrook");
    ok(ha(sel[0]) === "1,000", "het perceel is echt 1,000 ha (" + ha(sel[0]) + ")");
    await p.context().close();
  }

  // ---------- Meten: zakken zaad ----------
  console.log("meten: zakken zaad");
  {
    // Vierkant van precies 1 ha (de rekenvlakte van de test wijkt iets af van die van perceel.js: zijde bijstellen)
    const vk = z => [[0, 0], [z, 0], [z, z], [0, z]], z = 100 * Math.sqrt(10000 / Perceel.oppervlakteM2({ type: "Polygon", coordinates: [ring(vk(100))] }));
    const vlak = ring(vk(z)).slice(0, -1), m2 = Perceel.oppervlakteM2({ type: "Polygon", coordinates: [ring(vk(z))] });
    const p = await pagina({ kaartMetConcept: [vlak] }, { lat: ll(50, 50)[1], lon: ll(50, 50)[0], z: 17 });
    await p.click("#tabMet"); await p.waitForTimeout(400);
    const zaad = async (w, ex, zak) => { await p.fill("#metZaadW", w); await p.fill("#metExtra", ex); await p.fill("#metZak", zak); await p.waitForTimeout(200); return (await p.textContent("#metZaadUit")).replace(/\u00a0/g, " ").replace(/^[^:]*: /, "").replace(" zaad", ""); }; // zonder mengselnaam
    console.log("   oppervlakte " + m2.toFixed(1) + " m²");
    let t = await zaad("40", "10", "15");
    ok(/^44 kg \(incl\. 10 % extra\) = 3 zakken van 15 kg \(1 kg over\)$/.test(t), "1 ha, 40 kg/ha + 10 %: 44 kg = 3 zakken van 15 kg, 1 kg over (geen stiekeme 4e zak): " + t);
    t = await zaad("40", "", "15");
    ok(/^40 kg = 3 zakken van 15 kg \(5 kg over\)$/.test(t), "zonder extra: 40 kg = 3 zakken (5 kg over): " + t);
    t = await zaad("40", "", "");
    ok(t === "40 kg", "zonder zakgrootte: alleen kg: " + t);
    t = await zaad("35,5", "", "25");
    ok(/^35,5 kg = 2 zakken van 25 kg \(14,5 kg over\)$/.test(t), "komma als decimaalteken: 35,5 kg = 2 zakken: " + t);
    t = await zaad("", "10", "15");
    ok(t === "", "geen kg/ha: niks");
    await p.context().close();
  }

  // ---------- Bemesten: grenzen tegen typfouten ----------
  console.log("bemesten: grenzen");
  {
    const p = await pagina({ kaartNamen: [{ naam: "Rekenboer", ts: 1, sel: [P("r1", 0, 100, 100)] }] }, { lat: ll(50, 50)[1], lon: ll(50, 50)[0], z: 16 });
    await p.click("#tabKm"); await p.waitForTimeout(400);
    const vak = await p.$$eval("#map path", a => a.filter(e => e.getAttribute("stroke") === "#9aa09a").map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
    await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.click(vak[0].x, vak[0].y); await p.waitForTimeout(400);
    ok(!!(await p.$("#kmLhaStd")), "perceel aangetikt: invulvak l/ha alle");
    const opslag = () => p.evaluate(() => JSON.parse(Opslag.getItem("kaartNamen"))[0]);
    const fout = () => p.$eval("#kmLhaStd", e => { const f = e.closest(".advice").querySelector(".warn4"); return f.hidden ? "" : f.textContent; });
    await p.fill("#kmLhaStd", "30"); await p.waitForTimeout(200);
    ok(/Onder 50 l\/ha kan niet/.test(await fout()) && await p.$eval("#kmLhaStd", e => e.classList.contains("fout")), "kunstmest 30 l/ha: rood, 'onder 50 l/ha kan niet'");
    await p.click("#kmWat"); await p.waitForTimeout(500);
    ok(await p.inputValue("#kmLhaStd") === "" && /30 kan niet, weer leeg/.test(await fout()), "veld verlaten: terug naar leeg");
    await p.fill("#kmLhaStd", "0"); await p.waitForTimeout(200);
    ok(await fout() === "", "0 l/ha = niet: mag");
    await p.fill("#kmLhaStd", "250"); await p.waitForTimeout(1500);
    ok(await fout() === "" && ((await opslag()).km || {}).lha === "250", "250 l/ha: mag, bewaard");
    // Mest: tot 200 m³/ha gewoon, daarboven eerst "Ja, klopt"
    await p.click("#soortMest"); await p.waitForTimeout(300);
    await p.fill("#kmLhaStd", "180"); await p.waitForTimeout(200);
    ok(await fout() === "", "mest 180 m³/ha: mag");
    await p.fill("#kmLhaStd", "250"); await p.waitForTimeout(200);
    ok(/250 m³\/ha is wel veel\. Klopt het\?/.test(await fout()), "mest 250 m³/ha: 'is wel veel, klopt het?'");
    await p.click("button:visible:has-text('Ja, klopt')"); await p.waitForTimeout(1500);
    ok(await fout() === "" && ((await opslag()).mest || {}).lha === "250", "na 'Ja, klopt': 250 m³/ha bewaard");
    ok(((await opslag()).km || {}).lha === "250", "kunstmest bleef 250 l/ha");
    await p.context().close();
  }
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
