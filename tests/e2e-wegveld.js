// AB-lijnen zonder bedrijf op de kaart: klant "0div locaties percelenkaart", bedrijf "div locaties", veld = plaats + dichtstbijzijnde weg + huisnummer (nagebootste Locatieserver)
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, kx = 111412.84 * Math.cos(lat0 * Math.PI / 180), ky = 111250;
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const P = (key, x) => { const geometry = { type: "Polygon", coordinates: [[ll(x, 0), ll(x + 100, 0), ll(x + 100, 200), ll(x, 200), ll(x, 0)]] }; return { key, gewas: "Mais", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  let bereik = true; const vragen = [];
  await ctx.route("**/*", r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.includes("/v3_1/reverse")) {
      const q = new URL(u).searchParams; vragen.push(q.get("type")); if (!bereik) return r.abort();
      const x = (+q.get("lon") - lon0) * kx, w = x < 105 || x > 400 ? "Dijkweg" : "Burgemeester van der Testlaan", V = "Verzonnendorp";
      const adres = (straatnaam, nr) => ({ weergavenaam: straatnaam + " " + nr + ", 1234AB " + V, straatnaam, woonplaatsnaam: V, huisnummer: parseInt(nr), huis_nlt: nr });
      // dichtstbijzijnde adres ligt aan een andere straat: dat nummer mag niet meedoen; losse lijnen (x > 400) krijgen per plek een ander nummer
      const docs = q.get("type") === "weg" ? [{ weergavenaam: w + ", " + V, straatnaam: w, woonplaatsnaam: V }] : x > 2000 ? [adres("Zijstraat", "99")] : [adres("Zijstraat", "99"), adres(w, x > 400 ? String(Math.round(x)) : "12a-U01"), adres(w, "14")];
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ response: { docs } }) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartExpert", "true"); localStorage.setItem("kaartTestSelectie", JSON.stringify(d.sel));
    localStorage.setItem("kaartTrimble", JSON.stringify({ klant: "perceelkaart", bedrijf: "perceelkaart" }));
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "oud", veld: "mijn veld", naam: "AB 1", a: d.a, b: d.b }])); },
    { sel: [P("p1", 0), P("p2", 110)], a: ll(20, 20), b: ll(20, 180) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  const lijnen = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen")).map(l => l.veld + "/" + l.naam + (l.wegBij ? "?" : "")));
  const erbij = async (x, y0, y1) => { // via AB-lijn meten, dan is de plek precies bekend
    await p.evaluate(d => localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d[0], b: d[1], s: "", links: false, k: "" })), [ll(x, y0), ll(x, y1)]);
    await p.reload(); await p.waitForTimeout(1000); await p.click("#tabPerc"); if (!(await p.isVisible("#trimKnop"))) await p.click("#bVrij");
    await p.click("#trimKnop"); await p.click("#trimNaar"); await p.waitForTimeout(500);
  };
  await erbij(50, 20, 180);
  ok(await p.inputValue("#trek_klant") === "0div locaties percelenkaart" && await p.inputValue("#trek_bedrijf") === "div locaties", "klant 0div locaties percelenkaart, bedrijf div locaties");
  let l = await lijnen();
  ok(l[0] === "mijn veld/AB 1", "bestaande lijn blijft: " + l[0]);
  // Naar de Valtra: die kent geen klant of bedrijf, zonder bedrijf op de kaart 00 ervoor
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#valtraDown")]), xml = require("fs").readFileSync(await dl.path(), "latin1");
  ok(xml.includes('C="00 Verzonnendorp Dijkweg 12a"') && /In de Valtra heet het: 00 mijn veld, 00 Verzonnendorp Dijkweg 12a\./.test(await p.textContent("#trekHint")), "Valtra: veld heet 00 Verzonnendorp Dijkweg 12a");
  // Met een klant: klant ervoor, ingekort tot het past (32 tekens), het veld blijft heel; staat de klant er al voor, dan niet dubbel
  const metKlant = async k => { await p.fill("#trek_klant", k); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#valtraDown")]); return [...require("fs").readFileSync(await d.path(), "latin1").matchAll(/<PFD [^>]*C="([^"]*)"/g)].map(m => m[1]); };
  const n1 = await metKlant("Maatschap Verzonnen Boer"), n2 = await metKlant("Mijn");
  ok(n1.join() === "Maatschap Verzonnen Bo mijn veld,Maatsc Verzonnendorp Dijkweg 12a" && n2[0] === "mijn veld", "Valtra: klant voor het veld, ingekort: " + n1.concat(n2[0]).join(" | "));
  await p.fill("#trek_klant", ""); await p.evaluate(() => document.getElementById("trek_klant").blur());
  ok(l[1] === "Verzonnendorp Dijkweg 12a/AB 1" && vragen.join() === "weg,adres", "veld = plaats en weg: " + l[1]);
  await erbij(60, 20, 180); l = await lijnen();
  ok(l[2] === "Verzonnendorp Dijkweg 12a/AB 2", "tweede lijn in hetzelfde veld: " + l[2]);
  await erbij(60, 20, 180); ok((await lijnen()).length === 3, "dezelfde lijn komt er niet dubbel in");
  // lange naam: past in 30 tekens
  await erbij(160, 20, 180); l = await lijnen();
  const v = l[3].split("/")[0]; ok(v.length <= 30 && v.startsWith("Verzonne Burg") && v.endsWith(" 12a"), "lange naam past: " + v);
  // zonder bereik: gewoon perceel n, later alsnog
  bereik = false; await erbij(70, 20, 180); l = await lijnen();
  ok(l[4] === "perceel 1/AB 1?", "zonder bereik: " + l[4]);
  bereik = true; await p.evaluate(() => window.dispatchEvent(new Event("online"))); await p.waitForTimeout(400); l = await lijnen();
  ok(l[4] === "Verzonnendorp Dijkweg 12a/AB 3", "bereik terug: alsnog de weg, naam niet dubbel: " + l[4]);
  // zelf getypt blijft
  bereik = false; await erbij(80, 20, 180);
  await p.fill("#trekLijst li:last-child input[aria-label=Veld]", "Achterste stuk");
  bereik = true; await p.evaluate(() => window.dispatchEvent(new Event("online"))); await p.waitForTimeout(400); l = await lijnen();
  ok(l[5].startsWith("Achterste stuk/"), "zelf getypt veld blijft: " + l[5]);
  // losse lijnen buiten een perceel: vlak bij elkaar = zelfde veld, verderop een ander nummer, geen huis aan die weg = zonder nummer
  await erbij(900, 20, 180); await erbij(940, 20, 180); await erbij(1000, 20, 180); await erbij(2500, 20, 180); l = (await lijnen()).slice(6);
  ok(/Dijkweg 900\/AB 1$/.test(l[0]) && /Dijkweg 900\/AB 2$/.test(l[1]) && /Dijkweg 1000\/AB 1$/.test(l[2]) && /Dijkweg\/AB 1$/.test(l[3]), "losse lijnen: " + l.join(", "));
  // Perceelgrens aanklikken: alle kanten in één veld, nog eens tikken = eruit
  await p.evaluate(c => localStorage.setItem("kaartTestView", JSON.stringify({ lat: c[1], lon: c[0], z: 17 })), ll(100, 100)); await p.reload(); await p.waitForTimeout(1000);
  await p.click("#tabPerc"); if (!(await p.isVisible("#trimNaar"))) await p.click("#bVrij"); await p.click("#trimNaar"); await p.waitForTimeout(300);
  await p.click("#trekWis"); await p.click("#trekWis"); await p.click("#trekKant"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  // tikplekken uit het getekende perceel: links en rechts halverwege, een paar pixels naar binnen
  const vak = await p.evaluate(() => { const r = [...document.querySelectorAll("#map path")].map(e => e.getBoundingClientRect()).filter(r => r.width > 20).sort((a, b) => a.x - b.x)[0]; return r && { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const tik = async x => { await p.mouse.click(x, vak.y + vak.h / 2); await p.waitForTimeout(600); };
  await tik(vak.x + 4); l = await lijnen(); ok(l.length === 1 && l[0] === "Verzonnendorp Dijkweg 12a/AB 1", "perceelgrens links: " + l.join(", "));
  await p.evaluate(() => window.scrollTo(0, 0)); await tik(vak.x + 4); l = await lijnen(); ok(l.length === 0, "nog eens tikken: eruit, ook nu het veld anders heet (" + l.join(", ") + ")");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
