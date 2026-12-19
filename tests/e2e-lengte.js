// Namen voor de FmX: klant/bedrijf/veld max 30, lijn max 25
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, ".."), UIT = path.join(__dirname, "uit", "lengte-uit");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  fs.mkdirSync(UIT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(() => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Gebroeders van der Langenaam Hoogwoud BV", ts: 1, opKaart: true }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Gebroeders van der Langenaam Hoogwoud BV"));
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "a", veld: "achter langedijk einde pad recht en nog verder", naam: "hoofdlijn langs de sloot aan de westkant", a: [5.1, 52.6], b: [5.101, 52.6] }])); });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(200);
  ok(await p.getAttribute("#trek_klant", "maxlength") === "30" && await p.$eval("#trekLijst li input:nth-child(1)", i => i.maxLength) === 30 && await p.$eval("#trekLijst li input:nth-child(2)", i => i.maxLength) === 25, "invoervelden: max 30 / 30 / 25");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#trekDown")]);
  const zip = path.join(UIT, "lang.zip"); await dl.saveAs(zip);
  const b = fs.readFileSync(zip).toString("latin1");
  const m = /AgGPS\/Data\/([^/]+)\/([^/]+)\/([^/]+)\/Swaths\.dbf/.exec(b);
  console.log("   mappen: " + m.slice(1).map(x => x + " (" + x.length + ")").join(" / "));
  ok(m[1].length <= 30 && m[2].length <= 30 && m[3].length <= 30, "klant, bedrijf en veld in de zip max 30 tekens");
  const dbf = b.slice(b.indexOf("PK AB") >= 0 ? 0 : 0);
  ok(/ingekort/.test(await p.textContent("#trekHint")), "melding dat namen zijn ingekort: " + (await p.textContent("#trekHint")).slice(0, 130));
  fs.writeFileSync(path.join(UIT, "pad.txt"), m.slice(1).join("/"));
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
