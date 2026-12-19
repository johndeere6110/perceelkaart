// Locatie geweigerd/uit: kaartje met de stappen voor deze telefoon, Opnieuw proberen werkt na toestaan
const { chromium, devices } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
async function telefoon(browser, toestel, ua) {
  const ctx = await browser.newContext(Object.assign({ ...devices[toestel] }, ua ? { userAgent: ua } : {}));
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { let p = path.join(ROOT, new URL(u).pathname); if (p.endsWith("/")) p += "index.html"; return fs.existsSync(p) ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  // Geen toestemming: de browser weigert (zoals na "Weiger" op de telefoon)
  await ctx.addInitScript(() => {
    const echt = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, fout, o) => window.__weiger ? setTimeout(() => fout({ code: window.__weiger }), 50) : echt(ok, fout, o);
    window.__weiger = 1;
  });
  const page = await ctx.newPage(); page.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await page.goto("https://app/index.html"); await page.waitForTimeout(1000);
  return page;
}
(async () => {
  const browser = await chromium.launch();
  // iPhone Safari
  let p = await telefoon(browser, "iPhone 13");
  ok(await p.isHidden("#locHulp"), "eerst geen uitleg");
  await p.click("#bMij"); await p.waitForTimeout(400);
  console.log("   " + (await p.textContent("#locHulp")).replace(/\s+/g, " ").slice(0, 300));
  ok(await p.isVisible("#locHulp") && /iPhone, Safari/.test(await p.textContent("#locHulpWaar")) && /Safari-websites/.test(await p.textContent("#locHulpStappen")) && /Instellingen → Apps → Safari/.test(await p.textContent("#locHulpStappen")), "iPhone Safari: stappen voor Safari");
  ok(/niet toegestaan: zie de uitleg onderin/.test(await p.textContent("#hint")), "melding verwijst naar de uitleg");
  await p.screenshot({ path: path.join(__dirname, "uit", "lochulp-iphone.png") });
  // Nu toegestaan (locatie bij Testdorp) en Opnieuw proberen
  await p.context().grantPermissions(["geolocation"], { origin: "https://app" });
  await p.context().setGeolocation({ latitude: 52.74, longitude: 5.2 });
  await p.evaluate(() => { window.__weiger = 0; });
  await p.click("#locHulpOpnieuw"); await p.waitForTimeout(1200);
  ok(await p.isHidden("#locHulp") && await p.$(".me") && /Tik op een perceel/.test(await p.textContent("#hint")), "na toestaan: Opnieuw proberen zet je op de kaart, uitleg weg");
  await p.context().close();
  // iPhone Chrome
  p = await telefoon(browser, "iPhone 13", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1");
  await p.click("#bMij"); await p.waitForTimeout(400);
  ok(/iPhone, Chrome/.test(await p.textContent("#locHulpWaar")) && /Chrome<\/b>: kies/.test(await p.innerHTML("#locHulpStappen")), "iPhone Chrome: stappen voor Chrome");
  await p.context().close();
  // Android, locatie staat uit (code 2)
  p = await telefoon(browser, "Pixel 7");
  await p.evaluate(() => { window.__weiger = 2; });
  await p.click("#bMij"); await p.waitForTimeout(400);
  ok(/staat uit/.test(await p.textContent("#locHulpKop")) && /Android, Chrome/.test(await p.textContent("#locHulpWaar")) && /tegel Locatie/.test(await p.textContent("#locHulpStappen")), "Android, locatie uit: stappen voor Android");
  await p.click("#locHulpDicht"); await p.waitForTimeout(100);
  ok(await p.isHidden("#locHulp"), "Sluiten werkt");
  // AB-lijn: GPS bij A
  await p.click("text=AB-lijn meten"); await p.waitForTimeout(300);
  await p.click("#vrijAgps"); await p.waitForTimeout(400);
  ok(await p.isVisible("#locHulp") && await p.textContent("#vrijAgps") === "GPS", "AB-lijn GPS-knop: zelfde uitleg, knop weer bruikbaar");
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
