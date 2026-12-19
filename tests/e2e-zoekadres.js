// Zoeken op adres/postcode/plaats met de echte PDOK Locatieserver (heeft internet nodig: api.pdok.nl); zonder internet een melding; tip in het locatiekaartje
const { chromium, devices } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  let offline = false;
  await ctx.route("**/*", r => { const u = r.request().url();
    if (u.startsWith("https://api.pdok.nl/bzk/locatieserver/")) return offline ? r.abort() : r.continue();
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
