// Twee lijnen in één veld: zelfde veldnaam → één map met twee lijnen
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, ".."), UIT = path.join(__dirname, "uit", "eenveld-uit");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  fs.mkdirSync(UIT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(() => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartTrimble", JSON.stringify({ klant: "00 test pad", bedrijf: "testdorp", klantZelf: true, bedrijfZelf: true, zelfVoor: "" }));
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([
      { id: "a", veld: "rondje pad start goot", naam: "Bocht 1", a: [5.16017, 52.6382], b: [5.1611, 52.6381], pts: [[5.16017, 52.6382], [5.1606, 52.6380], [5.1611, 52.6381]], knopen: [[5.16017, 52.6382], [5.1606, 52.6380], [5.1611, 52.6381]] },
      { id: "b", veld: "AB-lijn recht goot", naam: "AB 1", a: [5.16016915, 52.63820323], b: [5.16117778, 52.63811736] }]));
    localStorage.setItem("kaartVrijAB", JSON.stringify({ a: [5.16016915, 52.63820323], b: [5.16117778, 52.63811736], s: "", links: false, k: "" })); });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabPerc"); await p.click("#bVrij"); await p.click("#trimNaar"); await p.waitForTimeout(250);
  ok(await p.isVisible("#trekKop") && /Veld \(perceel\)/.test(await p.textContent("#trekKop")), "kopjes Veld (perceel) / Lijnnaam");
  ok((await p.$$eval("#trekVelden option", o => o.map(x => x.value))).join("|") === "rondje pad start goot|AB-lijn recht goot", "keuzelijst met de velden uit de lijst");
  ok(/2 lijnen in 2 velden/.test(await p.textContent("#trekTel")), "eerst: 2 velden");
  await p.fill("#trekLijst li:nth-child(1) input:nth-child(1)", "pad"); await p.press("#trekLijst li:nth-child(1) input:nth-child(1)", "Tab");
  await p.fill("#trekLijst li:nth-child(2) input:nth-child(1)", "pad"); await p.press("#trekLijst li:nth-child(2) input:nth-child(1)", "Tab");
  await p.waitForTimeout(150);
  ok(/2 lijnen in 1 veld/.test(await p.textContent("#trekTel")), "zelfde veldnaam: 2 lijnen in 1 veld");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#trekDown")]);
  await dl.saveAs(path.join(UIT, "pad.zip"));
  const b = fs.readFileSync(path.join(UIT, "pad.zip")).toString("latin1");
  const mappen = [...new Set([...b.matchAll(/AgGPS\/Data\/([^\/]+)\/([^\/]+)\/([^\/]+)\/Swaths\.shp/g)].map(m => m.slice(1).join("/")))];
  ok(mappen.length === 1 && mappen[0] === "00 test pad/testdorp/pad", "zip: één veldmap " + mappen.join(", "));
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
