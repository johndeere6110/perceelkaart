// Vleugeltjes aan A en B: streepjes dwars op de lijn door het punt (het blokje dekt het punt zelf af)
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  const a = [5.2000, 52.6800], b = [5.2012, 52.6812], k = Perceel.koers(a, b).koers;
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartExpert", "true"); localStorage.setItem("kaartTestView", JSON.stringify({ lat: 52.6806, lon: 5.2006, z: 18 }));
    localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d.a, b: d.b, s: "", links: false, k: "" }));
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "x", veld: "pad", naam: "AB 1", a: d.a, b: d.b }])); }, { a, b });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  const hoeken = () => p.$$eval(".abl.vrijp.vleugel", m => m.map(e => parseFloat(e.style.getPropertyValue("--vh"))));
  // AB-lijn meten
  await p.click("#tabPerc"); await p.click("#bVrij"); await p.waitForTimeout(300);
  let h = await hoeken(); console.log("   AB-lijn meten: " + h.join(", ") + " (koers " + k.toFixed(3) + ")");
  ok(h.length === 2 && h.every(x => Math.abs(x - k) < 0.002), "AB-lijn meten: vleugeltjes bij A en B, dwars op de lijn");
  const breed = await p.$eval(".abl.vrijp.vleugel", e => parseFloat(getComputedStyle(e, "::before").width));
  ok(breed > 26, "vleugeltjes steken buiten het blokje uit (" + breed + " px)");
  await p.screenshot({ path: path.join(__dirname, "uit", "vleugel-meten.png") });
  // Slepen: hoek gaat mee
  const mk = await p.$$(".leaflet-marker-draggable"); const bb = await mk[1].boundingBox();
  await p.mouse.move(bb.x + 13, bb.y + 13); await p.mouse.down(); await p.mouse.move(bb.x + 80, bb.y + 13, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300);
  const v = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartVrijAB"))), k2 = Perceel.koers(v.a, v.b).koers;
  h = await hoeken(); ok(Math.abs(k2 - k) > 1 && h.length === 2 && h.every(x => Math.abs(x - k2) < 0.002), "na slepen draaien de vleugeltjes mee (" + k2.toFixed(3) + "°)");
  // ✎ bij een AB-lijn
  await p.click("#trimNaar"); await p.waitForTimeout(300);
  await p.click("#trekLijst li:nth-child(1) button[aria-label='Lijn aanpassen']"); await p.waitForTimeout(300);
  h = await hoeken(); ok(h.length === 2 && h.every(x => Math.abs(x - k) < 0.002), "✎ bij een AB-lijn: vleugeltjes bij A en B");
  await p.screenshot({ path: path.join(__dirname, "uit", "vleugel-pas.png") });
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
