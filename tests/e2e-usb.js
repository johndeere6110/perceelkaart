// Op de USB-stick zetten (nagebootste stick via een nep-showDirectoryPicker)
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(() => {
    class FakeFile { constructor(n) { this.kind = "file"; this.name = n; this.data = null; } async getFile() { return new Blob(this.data || []); } async createWritable() { const f = this, c = []; return { write: async d => { c.push(d); }, close: async () => { f.data = c; } }; } }
    class FakeDir {
      constructor(n) { this.kind = "directory"; this.name = n; this.kids = new Map(); }
      async getDirectoryHandle(n, o = {}) { let k = this.kids.get(n); if (!k) { if (!o.create) throw new DOMException("weg", "NotFoundError"); k = new FakeDir(n); this.kids.set(n, k); } return k; }
      async getFileHandle(n, o = {}) { let k = this.kids.get(n); if (!k) { if (!o.create) throw new DOMException("weg", "NotFoundError"); k = new FakeFile(n); this.kids.set(n, k); } return k; }
      async *entries() { for (const e of [...this.kids]) yield e; }
      async removeEntry(n) { this.kids.delete(n); }
    }
    const maak = (dir, pad) => { let d = dir; const delen = pad.split("/"), naam = delen.pop(); for (const p of delen) { if (!d.kids.get(p)) d.kids.set(p, new FakeDir(p)); d = d.kids.get(p); } d.kids.set(naam, new FakeFile(naam)); };
    const root = new FakeDir("USB");
    maak(root, "AgGPS/Data/bijman/achter huis/achter Glas/Swaths.shp");
    window.__usb = root; window.__maak = maak;
    window.__lijst = (d = root, pre = "") => [...d.kids].flatMap(([n, k]) => k.kind === "file" ? [pre + n] : window.__lijst(k, pre + n + "/"));
    window.showDirectoryPicker = async () => window.__kies || root;
    if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Test Boer", ts: 1, opKaart: true }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Test Boer"));
    localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "a", wie: "Test Boer", veld: "perceel 1", naam: "AB 1", a: [5.1, 52.6], b: [5.101, 52.6] }, { id: "b", wie: "Test Boer", veld: "perceel 2", naam: "AB 1", a: [5.11, 52.6], b: [5.111, 52.6] }]));
  });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(200);
  ok(await p.isVisible("#trekUsb"), "pc (Chrome): knop Op de USB-stick zetten zichtbaar");
  await p.click("#trekUsb"); await p.waitForTimeout(300);
  let l = await p.evaluate(() => window.__lijst());
  console.log("   " + await p.textContent("#trekHint"));
  ok(l.includes("AgGPS/Data/Test Boer/Test Boer/perceel 1/Swaths.shp") && l.includes("AgGPS/Data/Test Boer/Test Boer/perceel 2/origin.kml") && l.filter(x => x.startsWith("AgGPS/Data/Test Boer/")).length === 12, "beide velden op de stick (12 bestanden)");
  ok(l.includes("AgGPS/Data/bijman/achter huis/achter Glas/Swaths.shp"), "wat er al op stond (bijman) blijft staan");
  // Nog eens, en er is niks aan veranderd sinds de app het erop zette: meteen vervangen
  await p.click("#trekUsb"); await p.waitForTimeout(300);
  ok(/Op de USB-stick gezet/.test(await p.textContent("#trekHint")) && !/overschrijven/.test(await p.textContent("#trekUsb")), "eigen velden, niks veranderd: in één keer erop");
  // Een ander (de FmX) heeft er iets bij gezet → eerst melden
  await p.evaluate(() => window.__maak(window.__usb, "AgGPS/Data/Test Boer/Test Boer/perceel 1/9.99999E99.99999N.pos"));
  await p.click("#trekUsb"); await p.waitForTimeout(250);
  ok(/staat al het veld perceel 1 /.test(await p.textContent("#trekHint")) && /overschrijven/.test(await p.textContent("#trekUsb")), "veranderd veld: eerst melden (alleen dat veld), knop vraagt nog eens tikken");
  await p.click("#trekUsb"); await p.waitForTimeout(300);
  l = await p.evaluate(() => window.__lijst());
  ok(/Op de USB-stick gezet/.test(await p.textContent("#trekHint")) && !l.some(x => x.includes("9.99999E")) && l.filter(x => x.startsWith("AgGPS/Data/Test Boer/")).length === 12, "nog eens tikken: overschreven, oud .pos-bestandje weg");
  // Map AgGPS gekozen in plaats van de stick: niet AgGPS/AgGPS
  await p.evaluate(() => { const r = new window.__usb.constructor("USB2"); window.__usb2 = r; const ag = new window.__usb.constructor("AgGPS"); r.kids.set("AgGPS", ag); window.__kies = ag; });
  await p.click("#trekUsb"); await p.waitForTimeout(300);
  l = await p.evaluate(() => window.__lijst(window.__usb2));
  ok(l.includes("AgGPS/Data/Test Boer/Test Boer/perceel 1/Swaths.shp") && !l.some(x => x.includes("AgGPS/AgGPS")), "map AgGPS gekozen: komt in AgGPS/Data, niet dubbel");
  // Valtra: TASKDATA/TASKDATA.XML op de stick; een export van een trekker die er al staat blijft heel
  const xml = r => p.evaluate(r => { const t = window[r].kids.get("TASKDATA"), f = t && t.kids.get("TASKDATA.XML"); return f && f.data ? new TextDecoder().decode(f.data[0]) : null; }, r);
  await p.evaluate(() => { window.__v = window.__kies = new window.__usb.constructor("USB3"); });
  await p.click("#valtraUsb"); await p.waitForTimeout(300);
  let x = await xml("__v"); ok(x && x.includes('C="Test Boer perceel 1"') && (x.match(/<GPN /g) || []).length === 2 && /USB - Taakdata/.test(await p.textContent("#trekHint")), "Valtra: TASKDATA op de stick, klant voor de veldnaam");
  await p.click("#valtraUsb"); await p.waitForTimeout(300); ok(await xml("__v") !== x && /Op de USB-stick gezet/.test(await p.textContent("#trekHint")), "Valtra: eigen bestand van de vorige keer, in één keer vervangen");
  await p.evaluate(() => { window.__v.kids.get("TASKDATA").kids.get("TASKDATA.XML").data = [new TextEncoder().encode("<ISO11783_TaskData ManagementSoftwareManufacturer=\"AGCO\"/>")]; });
  await p.click("#valtraUsb"); await p.waitForTimeout(3500); ok(/AGCO/.test(await xml("__v")) && /overschrijven/.test(await p.textContent("#valtraUsb")), "Valtra: bestand van een ander, eerst melden (en ruim 3 seconden de tijd)");
  await p.click("#valtraUsb"); await p.waitForTimeout(300); ok(/Perceelkaart/.test(await xml("__v")) && /Op de USB-stick gezet/.test(await p.textContent("#trekHint")), "Valtra: nog eens tikken = vervangen");
  await p.evaluate(() => { window.__v2 = window.__kies = new window.__usb.constructor("USB4"); window.__maak(window.__v2, "TASKDATA/TASKDATA.XML"); window.__maak(window.__v2, "TASKDATA/LINKLIST.XML"); });
  await p.click("#valtraUsb"); await p.waitForTimeout(300); ok(await xml("__v2") === null && /Daar kom ik niet aan/.test(await p.textContent("#trekHint")), "Valtra: export van een trekker op de stick blijft staan");
  // Telefoon zonder showDirectoryPicker: knop verborgen
  const p2 = await ctx.newPage(); await p2.addInitScript(() => { delete window.showDirectoryPicker; Object.defineProperty(window, "showDirectoryPicker", { value: undefined }); });
  await p2.goto("https://app/index.html"); await p2.waitForTimeout(1000);
  await p2.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p2.waitForTimeout(200);
  ok(await p2.isHidden("#trekUsb") && await p2.isHidden("#valtraUsb"), "zonder die mogelijkheid (telefoon): knop verborgen");
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
