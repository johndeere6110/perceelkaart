// Zoeken op adres/postcode/plaats via de PDOK Locatieserver; zonder internet een melding; tip in het locatiekaartje.
// De Locatieserver wordt nagebootst (geen internet nodig). ECHT_PDOK=1 node e2e-zoekadres.js vraagt het echt aan api.pdok.nl.
const { chromium, devices } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  let offline = false;
  // Nagebootste antwoorden van /suggest (zelfde vorm als PDOK: response.docs met weergavenaam, type, centroide_ll)
  const NEP = [
    [/dam 1.*1012js/i, [{ weergavenaam: "Dam 1, 1012JS Amsterdam", type: "adres", centroide_ll: "POINT(4.8937 52.3733)" }]],
    [/^wervershoof$/i, [{ weergavenaam: "Wervershoof, Medemblik, Noord-Holland", type: "woonplaats", centroide_ll: "POINT(5.1594 52.7363)" },
                        { weergavenaam: "Wervershoofweg, Andijk", type: "weg", centroide_ll: "POINT(5.2001 52.7442)" }]],
  ];
  const nepPdok = r => { const q = new URL(r.request().url()).searchParams.get("q") || "";
    const hit = NEP.find(([re]) => re.test(q.trim()));
    return r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ response: { numFound: hit ? hit[1].length : 0, docs: hit ? hit[1] : [] } }) }); };
  await ctx.route("**/*", r => { const u = r.request().url();
    if (u.startsWith("https://api.pdok.nl/bzk/locatieserver/")) return offline ? r.abort() : process.env.ECHT_PDOK ? r.continue() : nepPdok(r);
    if (u.startsWith("https://app/")) { let p = path.join(ROOT, new URL(u).pathname); if (p.endsWith("/")) p += "index.html"; return fs.existsSync(p) ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(() => { navigator.geolocation.getCurrentPosition = (ok, fout) => setTimeout(() => fout({ code: 1 }), 50); });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1000);
  ok(await p.isVisible("#zoekAdres") && await p.getAttribute("#zoekAdres", "placeholder") === "Zoek adres of postcode", "zoekveld onder Mijn locatie");
  await p.fill("#zoekAdres", "dam 1 1012js amsterdam"); await p.waitForSelector("#zoekLijst li:not(.leeg)", { timeout: 15000 });
  const items = await p.$$eval("#zoekLijst li", a => a.map(x => x.textContent));
  console.log("   " + items.join(" | "));
  ok(/Dam 1, 1012JS Amsterdam/.test(items[0]), "adres gevonden");
  await p.click("#zoekLijst li >> nth=0"); await p.waitForTimeout(800);
  const v = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTestView")));
  console.log("   kaart:", JSON.stringify(v));
  ok(Math.abs(v.lat - 52.3733) < 0.002 && Math.abs(v.lon - 4.8937) < 0.002 && v.z === 17 && await p.isHidden("#zoekLijst") && /tik op een perceel/.test(await p.textContent("#hint")), "kaart springt naar het adres (zoom 17), lijst dicht");
  await p.fill("#zoekAdres", "wervershoof"); await p.waitForSelector("#zoekLijst li:not(.leeg)", { timeout: 15000 });
  await p.press("#zoekAdres", "Enter"); await p.waitForTimeout(800);
  const v2 = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTestView")));
  ok(Math.abs(v2.lat - 52.736) < 0.01 && v2.z === 14, "Enter kiest de eerste (plaats, zoom 14)");
  await p.fill("#zoekAdres", "xqzwy plopperdeplop"); await p.waitForSelector("#zoekLijst li", { timeout: 15000 }); await p.waitForTimeout(800);
  ok(/Niks gevonden/.test(await p.textContent("#zoekLijst")), "niks gevonden: uitleg");
  offline = true;
  await p.fill("#zoekAdres", "medemblik"); await p.waitForTimeout(1500);
  ok(/Zoeken lukte niet|zonder internet/.test(await p.textContent("#zoekLijst")), "geen verbinding: melding");
  // Locatiekaartje: tip voor de iPhone-zoekbalk en verwijzing naar het zoekveld
  await p.click("#bMij"); await p.waitForTimeout(400);
  ok(/typ bovenin bij Zoek "Locatievoorzieningen"/.test(await p.textContent("#locHulpTip")) && /Zoek dan bovenin op adres, postcode of plaats/.test(await p.textContent("#locHulp")), "locatiekaartje: tip Instellingen-zoeken en het zoekveld");
  await p.click("#locHulpDicht");
  offline = false;
  await p.fill("#zoekAdres", "dam 1 1012js amsterdam"); await p.waitForSelector("#zoekLijst li:not(.leeg)", { timeout: 15000 });
  await p.screenshot({ path: path.join(__dirname, "uit", "zoekadres.png") });
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
