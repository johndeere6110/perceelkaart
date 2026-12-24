// AB-lijnen van meer boeren in één lijst: elke lijn houdt zijn eigen boer, en alles gaat in één keer naar de Trimble, de Valtra en de USB-stick
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, kx = 111412.84 * Math.cos(lat0 * Math.PI / 180), ky = 111250;
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const P = (key, x) => { const geometry = { type: "Polygon", coordinates: [[ll(x, 0), ll(x + 100, 0), ll(x + 100, 200), ll(x, 200), ll(x, 0)]] }; return { key, gewas: "Mais", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
(async () => {
  fs.mkdirSync(path.join(__dirname, "uit"), { recursive: true });
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => {
    // Nagebootste USB-stick
    class F { constructor() { this.kind = "file"; this.data = []; } async getFile() { return new Blob(this.data); } async createWritable() { const f = this, c = []; return { write: async x => { c.push(x); }, close: async () => { f.data = c; } }; } }
    class D { constructor(n) { this.kind = "directory"; this.name = n; this.kids = new Map(); }
      async pak(n, o, K) { let k = this.kids.get(n); if (!k) { if (!o || !o.create) throw new DOMException("weg", "NotFoundError"); k = new K(n); this.kids.set(n, k); } return k; }
      getDirectoryHandle(n, o) { return this.pak(n, o, D); } getFileHandle(n, o) { return this.pak(n, o, F); }
      async *entries() { for (const e of [...this.kids]) yield e; } async removeEntry(n) { this.kids.delete(n); } }
    const root = new D("USB"); window.showDirectoryPicker = async () => root;
    window.__lijst = (m = root, pre = "") => [...m.kids].flatMap(([n, k]) => k.kind === "file" ? [pre + n] : window.__lijst(k, pre + n + "/"));
    if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartExpert", "true"); localStorage.setItem("kaartNaamActief", JSON.stringify("Boer Een")); localStorage.setItem("kaartTestSelectie", JSON.stringify([d.a]));
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Boer Een", ts: 1, opKaart: true, erf: { lat: 52.68, lon: 5.2, adres: "Dijkweg 1, 1234AB Eendorp" } }, { naam: "Boer Twee", ts: 2, sel: [d.b], erf: { lat: 52.68, lon: 5.23, adres: "Laan 2, 1234AB Tweedorp" } }]));
  }, { a: P("a", 0), b: P("b", 2000) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1000);
  const lijnen = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]")), kort = async () => (await lijnen()).map(l => [l.wie, l.veld, l.naam].join("/")).join(" | ");
  const erbij = async x => { // via AB-lijn meten, dan is de plek precies bekend
    await p.evaluate(d => localStorage.setItem("kaartVrijAB", JSON.stringify({ a: d[0], b: d[1], s: "", links: false, k: "" })), [ll(x, 20), ll(x, 180)]);
    await p.reload(); await p.waitForTimeout(900); await p.click("#tabPerc"); if (!(await p.isVisible("#trimKnop"))) await p.click("#bVrij");
    await p.click("#trimKnop"); await p.click("#trimNaar"); await p.waitForTimeout(300);
  };
  const koppen = () => p.$$eval("#trekLijst .boerkop", a => a.map(li => [...li.querySelectorAll("input")].map(i => i.value).join("/") + " " + li.querySelector(".meta").textContent).join(" | "));
  await erbij(50);
  ok(await kort() === "Boer Een/perceel 1/AB 1" && await p.inputValue("#trek_klant") === "Boer Een" && await koppen() === "", "één boer: vakjes bovenaan, geen kopjes");
  // Boer Een blijft op de kaart staan, lijn in het perceel van Boer Twee
  await erbij(2050);
  ok(await kort() === "Boer Een/perceel 1/AB 1 | Boer Twee/perceel 1/AB 1", "lijn bij een andere boer zonder hem te selecteren: " + await kort());
  ok(await koppen() === "Boer Een/Eendorp 1 lijn | Boer Twee/Tweedorp 1 lijn" && await p.isHidden("#trek_klant"), "kopje per boer: " + await koppen());
  // Ver van iedereen: niet bij het bedrijf op de kaart; vlak naast zijn perceel ook niet
  await erbij(9000); await erbij(150);
  let l = await lijnen(); ok(l[2].wie === "" && l[2].veld === "AB-lijn" && l[3].wie === "", "buiten een perceel: geen boer, ver weg en ook vlak ernaast (" + await kort() + ")");
  const zip = async knop => { const [d] = await Promise.all([p.waitForEvent("download"), p.click(knop)]); return { naam: d.suggestedFilename(), t: fs.readFileSync(await d.path()).toString("latin1") }; };
  const z = await zip("#trekDown");
  ok(z.naam === "trimble-3-klanten.zip" && ["Boer Een/Eendorp/perceel 1", "Boer Twee/Tweedorp/perceel 1", "0div locaties percelenkaart/div locaties/AB-lijn"].every(m => z.t.includes("AgGPS/Data/" + m + "/Swaths.shp")), "Trimble: één zip met elke boer in zijn eigen map");
  ok(/4 lijnen in 3 velden van 3 klanten/.test(await p.textContent("#trekHint")), "melding: " + (await p.textContent("#trekHint")).slice(0, 140));
  const v = await zip("#valtraDown"), pfd = [...v.t.matchAll(/<PFD [^>]*C="([^"]*)"/g)].map(m => m[1]);
  ok(pfd.includes("Boer Een perceel 1") && pfd.includes("Boer Twee perceel 1") && pfd.includes("00 AB-lijn") && new Set(pfd).size === pfd.length, "Valtra: " + pfd.join(", "));
  await p.click("#trekUsb"); await p.waitForTimeout(400); const u = await p.evaluate(() => window.__lijst());
  ok(u.includes("AgGPS/Data/Boer Een/Eendorp/perceel 1/Swaths.shp") && u.includes("AgGPS/Data/Boer Twee/Tweedorp/perceel 1/Swaths.shp") && /Op de USB-stick gezet \(USB\/AgGPS\/Data\)/.test(await p.textContent("#trekHint")), "USB-stick: beide boeren in één keer");
  await p.click("#trekUsb"); await p.waitForTimeout(400); ok(/Op de USB-stick gezet/.test(await p.textContent("#trekHint")), "nog eens: in één keer vervangen");
  // Naam aanpassen bij één boer raakt de ander niet, en blijft bewaard
  await p.locator("#trekLijst .boerkop", { hasText: "Klant" }).nth(1).locator("input").first().fill("Mts Twee"); await p.reload(); await p.waitForTimeout(900); await p.click("#tabTrek"); await p.waitForTimeout(200);
  ok(/^Boer Een\/Eendorp 1 lijn \| Mts Twee\/Tweedorp 1 lijn/.test(await koppen()), "klantnaam per boer aangepast en bewaard: " + await koppen());
  await p.screenshot({ path: path.join(__dirname, "uit", "meerboeren.png"), fullPage: true });
  // ✎ > Hoort bij: lijn naar een andere boer
  await p.locator("#trekLijst li:not(.boerkop)", { hasText: "koers" }).last().locator(".pas").click(); await p.selectOption("#trekLijst .boerrij select", "Boer Twee"); await p.waitForTimeout(200);
  l = await lijnen(); ok(l[3].wie === "Boer Twee" && /staat nu bij Mts Twee/.test(await p.textContent("#trekHint")), "Hoort bij: lijn naar Boer Twee gezet");
  await p.click("#trekLijst .pas[aria-pressed=true]");
  // Naam van het bedrijf wijzigen: de lijnen gaan mee
  await p.click("#tabPerc"); if (!(await p.isVisible("button:has-text('Naam wijzigen')"))) await p.click("#bBedrijfMenu"); await p.click("button:has-text('Naam wijzigen')"); await p.waitForTimeout(100);
  await p.fill("#hernoemNaam", "Boer Uno"); await p.press("#hernoemNaam", "Enter"); await p.waitForTimeout(200);
  ok((await lijnen()).filter(x => x.wie === "Boer Uno").length === 1, "bedrijf andere naam: lijnen gaan mee");
  // Klaar met de eerste boer, los perceel van iemand die niet bewaard is: nieuwe lijn niet bij de vorige boer
  await p.click("button:has-text('Klaar met Boer Uno')"); await p.evaluate(q => { Opslag.setItem("kaartTestSelectie", JSON.stringify([q])); }, P("c", 5000));
  await p.waitForTimeout(300); await erbij(5050); l = await lijnen();
  ok(l.length === 5 && l[4].wie === "" && l[4].veld === "perceel 1" && (await koppen()).includes("0div locaties percelenkaart/div locaties 2 lijnen"), "los perceel van een onbekende boer: eigen kopje, niet bij de vorige (" + await koppen() + ")");
  // Los perceel (van niemand) tegen het perceel van Boer Twee aan, kant op de gezamenlijke grens: niet bij de buurman, ook na herladen niet
  await p.evaluate(q => { Opslag.setItem("kaartTestSelectie", JSON.stringify([q])); localStorage.setItem("kaartTestView", JSON.stringify({ lat: q.geometry.coordinates[0].reduce((t, c) => t + c[1], 0) / 5, lon: q.geometry.coordinates[0][1][0], z: 17 })); localStorage.setItem("kaartTrekLijnen", "[]"); }, P("d", 1900));
  await p.waitForTimeout(200); await p.reload(); await p.waitForTimeout(900); await p.click("#tabTrek"); await p.click("#trekKant"); await p.waitForTimeout(200);
  const vk = (await p.$$eval("#map path", a => a.map(e => e.getBoundingClientRect()).filter(r => r.width > 30 && r.height > 60).map(r => [r.x, r.y, r.width, r.height])))[0];
  await p.mouse.click(vk[0] + vk[2] - 2, vk[1] + vk[3] / 2); await p.waitForTimeout(300); l = await lijnen();
  ok(l.length === 1 && l[0].wie === "", "kant op de grens met Boer Twee: niet bij de buurman (" + await kort() + ")");
  await p.reload(); await p.waitForTimeout(900); await p.click("#tabTrek"); await p.waitForTimeout(200); ok((await lijnen())[0].wie === "", "ook na herladen niet");
  // Lijst van voor versie 273 (lijnen zonder boer, klant zelf getypt)
  await p.evaluate(d => { localStorage.setItem("kaartTrekLijnen", JSON.stringify([{ id: "o1", veld: "perceel 1", naam: "AB 1", a: d[0], b: d[1] }, { id: "o2", veld: "perceel 1", naam: "AB 2", a: d[2], b: d[3] }])); localStorage.setItem("kaartTrimble", JSON.stringify({ klant: "Eigen naam", bedrijf: "x", klantZelf: true, zelfVoor: "" })); }, [ll(50, 20), ll(50, 180), ll(2050, 20), ll(2050, 180)]);
  await p.reload(); await p.waitForTimeout(900); await p.click("#tabTrek"); await p.waitForTimeout(200);
  ok((await lijnen()).map(x => x.wie).join() === "Boer Uno,Boer Twee" && !/Eigen naam/.test(await koppen()), "oude lijst: elke lijn krijgt alsnog zijn boer en klant (" + await koppen() + ")");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
