// Zoeken in de bedrijvenlijst
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const sq = (x) => ({ type: "Polygon", coordinates: [[[5.2 + x, 52.68], [5.201 + x, 52.68], [5.201 + x, 52.681], [5.2 + x, 52.681], [5.2 + x, 52.68]]] });
const P = (key, x) => ({ key, gewas: "Gras", jaar: 2026, status: "", ha: 0.7, bron: "online", ref: false, geometry: sq(x), oever: {}, alt: { geen: true } });
const mk = (naam, i, extra) => Object.assign({ naam, ts: i, sel: [P("k" + i, i * 0.002)] }, extra || {});
const VIJF = ["fam Bunnink", "Jansen", "Bakker", "Groot", "Visser"].map((n, i) => mk(n, i));
const ZES = VIJF.concat([mk("Boer Erik", 9, { erf: { lat: 52.69, lon: 5.25, adres: "Dijkweg 100, Testdorp" } }), mk("Zoë de Wit", 10, { km: { wat: "UAN", lha: "250" } })]);
async function open(browser, namen) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1); localStorage.setItem("kaartNamen", JSON.stringify(d)); }, namen);
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200); await p.click("#tabNamen"); await p.waitForTimeout(200);
  return p;
}
const zicht = p => p.$$eval("#namenLijstBox .namenlijst > li", a => a.filter(e => !e.hidden).map(e => e.querySelector(".name").textContent).join(","));
(async () => {
  const browser = await chromium.launch();
  let p = await open(browser, VIJF);
  ok(await p.isHidden("#namenZoekRij"), "5 bedrijven: geen zoekveld");
  await p.context().close();
  p = await open(browser, ZES);
  ok(await p.isVisible("#namenZoek"), "7 bedrijven: zoekveld");
  await p.fill("#namenZoek", "bunn");
  ok(await zicht(p) === "fam Bunnink" && await p.textContent("#namenZoekTel") === "1 van 7", "naamdeel: " + await zicht(p));
  await p.fill("#namenZoek", "TESTDORP");
  ok(await zicht(p) === "Boer Erik", "adres boerderij, hoofdletters: " + await zicht(p));
  await p.fill("#namenZoek", "zoe");
  ok(await zicht(p) === "Zoë de Wit", "zonder accent: " + await zicht(p));
  await p.fill("#namenZoek", "uan");
  ok(await zicht(p) === "Zoë de Wit", "middel: " + await zicht(p));
  await p.fill("#namenZoek", "erik boer");
  ok(await zicht(p) === "Boer Erik", "woorden in andere volgorde: " + await zicht(p));
  await p.fill("#namenZoek", "xyz");
  ok(await zicht(p) === "" && await p.textContent("#namenZoekTel") === "niks gevonden", "niks gevonden");
  await p.fill("#namenZoek", "");
  ok((await zicht(p)).split(",").length === 7 && await p.textContent("#namenZoekTel") === "", "leeg: alles");
  await p.fill("#namenZoek", "viss"); await p.press("#namenZoek", "Enter"); await p.waitForTimeout(500);
  ok(/Klaar met Visser/.test(await p.textContent("body")), "Enter bij één treffer opent Visser");
  await p.click("#tabNamen"); await p.waitForTimeout(200);
  ok(await p.inputValue("#namenZoek") === "" && (await zicht(p)).split(",").length === 7, "terug naar Bedrijven: zoekveld leeg, hele lijst");
  await p.fill("#namenZoek", "a");
  await p.screenshot({ path: path.join(__dirname, "uit", "namenzoek.png"), clip: { x: 0, y: await p.$eval("#namenZoekRij", e => e.getBoundingClientRect().top) - 60, width: 420, height: 420 } });
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
