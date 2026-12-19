// Bedrijf op de kaart: ⚙ naast Klaar met … met naam, boerderij, delen, offline, weghalen; route altijd in de hoofdrij
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  for (const [w, h, naam] of [[420, 900, "telefoon"], [1000, 800, "pc"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
    await ctx.addInitScript(() => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
      localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Albert Test", ts: 1, sel: [], erf: { lat: 52.7, lon: 5.1, adres: "Dijk 1" } }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Albert Test")); localStorage.setItem("kaartTestView", JSON.stringify({ lat: 52.7, lon: 5.1, z: 16 })); });
    const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
    await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
    const rij = () => p.$$eval("#namenBox .lijst:not(.bedrijfmenu) > .btn", b => b.map(x => x.textContent));
    console.log("   " + naam + ": " + (await rij()).join(" | "));
    ok((await rij()).join("|") === "Klaar met Albert Test|⚙︎|Percelen wijzigen|Route naar de boerderij|Boerderij doorsturen (WhatsApp)", naam + ": hoofdrij Klaar, ⚙, wijzigen, route, doorsturen (zonder Expert geen AB-lijnen)");
    { const u = new URL(await p.getAttribute("#erfWa", "href")), t = u.searchParams.get("text");
      ok(u.host === "wa.me" && t === "Albert Test\nDijk 1\nRoute: https://www.google.com/maps/dir/?api=1&destination=52.700000,5.100000", naam + ": doorsturen: naam, adres en route (" + JSON.stringify(t) + ")"); }
    await p.evaluate(() => window.scrollTo(0, 0)); await p.locator(".erf").click(); await p.waitForTimeout(300);
    ok(/wa\.me/.test(await p.getAttribute(".erfpop a:has-text('Doorsturen')", "href")), naam + ": huisje op de kaart: Doorsturen (WhatsApp) in het popupje");
    ok(!(await p.$("#bedrijfMenu")), naam + ": menu dicht");
    await p.click("#bBedrijfMenu"); await p.waitForTimeout(150);
    ok((await p.$$eval("#bedrijfMenu .btn", b => b.map(x => x.textContent))).join("|") === "Naam wijzigen|Boerderij|Delen|Kaart offline bewaren|Bedrijf weghalen", naam + ": ⚙ open met de vijf knoppen");
    await p.click("#bedrijfMenu .btn:has-text('Boerderij')"); await p.waitForTimeout(150);
    ok(await p.isVisible("#erfZoek") && await p.isVisible("#erfRoute"), naam + ": boerderijpaneel open, route blijft staan");
    await p.screenshot({ path: path.join(__dirname, "uit", "menu-" + naam + ".png"), clip: await p.$eval("#namenBox", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height }; }), fullPage: true });
    await p.click("#bBedrijfMenu"); await p.waitForTimeout(150);
    ok(!(await p.$("#bedrijfMenu")) && !(await p.$("#erfZoek")), naam + ": ⚙ dicht → paneel ook dicht");
    await p.click("#bBedrijfMenu"); await p.click("#bedrijfMenu .btn:has-text('Naam wijzigen')"); await p.waitForTimeout(150);
    ok(await p.isVisible("#hernoemNaam"), naam + ": naam wijzigen werkt vanuit ⚙");
    await p.click("#namenBox .btn:has-text('Klaar met Albert Test')"); await p.waitForTimeout(200);
    ok(!(await p.$("#bBedrijfMenu")), naam + ": Klaar met: menu weg");
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
