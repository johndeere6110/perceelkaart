// Percelen aantikken in het tabblad AB-lijnen: eigen keuze, los van Percelen; lijnen langs de grens gaan naar de goede boer
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, kx = 111412.84 * Math.cos(lat0 * Math.PI / 180), ky = 111250;
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky], vak = x => ({ type: "Polygon", coordinates: [[ll(x, 0), ll(x + 100, 0), ll(x + 100, 200), ll(x, 200), ll(x, 0)]] });
const P = (key, x) => { const geometry = vak(x); return { key, gewas: "Mais", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
(async () => {
  fs.mkdirSync(path.join(__dirname, "uit"), { recursive: true });
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  let brp = 0;
  await ctx.route("**/*", r => { const u = r.request().url();
    if (u.includes("/brp2026/")) return r.fulfill({ status: 404, body: "" }); // concept-BRP van de regio niet, anders komt het echte perceel
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.includes("/brpgewas/items")) { brp++; return r.fulfill({ contentType: "application/geo+json", body: JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", id: "77", properties: { gewas: "Grasland", jaar: 2026, category: "Grasland" }, geometry: vak(200) }] }) }); }
    return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartExpert", "true"); localStorage.setItem("kaartNaamActief", JSON.stringify("Boer Een")); localStorage.setItem("kaartTestSelectie", JSON.stringify([d.a]));
    localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 16 }));
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Boer Een", ts: 1, opKaart: true }, { naam: "Boer Twee", ts: 2, sel: [d.x, d.b] }])); },
    { a: P("a", 0), b: P("b", 100), x: P("x", 3000), c: ll(150, 100) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200); await p.click("#tabTrek"); await p.waitForTimeout(300);
  // Kaartmidden = (150, 100) m; zoom 16: meters per pixel
  const mpp = 40075016.686 * Math.cos(lat0 * Math.PI / 180) / 256 / 2 ** 16;
  const tik = async (x, y) => { await p.evaluate(() => window.scrollTo(0, 0)); const r = await p.$eval("#map", e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await p.mouse.click(r[0] + (x - 150) / mpp, r[1] - (y - 100) / mpp); await p.waitForTimeout(450); };
  const lees = k => p.evaluate(k => JSON.parse(Opslag.getItem(k) || localStorage.getItem(k) || "[]"), k), hint = () => p.textContent("#trekHint");
  const lijnen = async () => (await lees("kaartTrekLijnen")).map(l => [l.wie, l.veld, l.naam].join("/")), perc = async () => (await lees("kaartTrekPercelen")).map(q => q.wie + ":" + q.key);
  const selVoor = JSON.stringify(await lees("kaartTestSelectie")), namenVoor = JSON.stringify(await lees("kaartNamen"));
  await tik(50, 100); ok(/Perceel 1 van Boer Een staat al op de kaart/.test(await hint()) && !(await perc()).length, "perceel van het bedrijf op de kaart: al te gebruiken");
  await tik(150, 100); ok((await perc()).join() === "Boer Twee:b" && brp === 0 && /Perceel 2 van Boer Twee/.test(await hint()), "perceel van Boer Twee aangetikt, zonder internet: " + (await hint()).slice(0, 60));
  await tik(250, 100); ok((await perc()).join().startsWith("Boer Twee:b,:") && brp > 0 && /bij geen boer bewaard/.test(await hint()), "perceel dat nergens bewaard is: opgehaald bij de BRP (" + (await perc()).join() + ", " + brp + ", " + await hint() + ")");
  ok(/^2 percelen aangetikt/.test(await p.textContent("#trekPercTxt")), "telling: " + await p.textContent("#trekPercTxt"));
  // Grens tussen Boer Een (op de kaart) en Boer Twee ligt op x = 100: bovenkant van beide percelen is wel duidelijk
  await p.click("#trekKant"); await tik(150, 198); await tik(250, 198); await tik(50, 198);
  let l = await lijnen(); ok(l[0] === "Boer Twee/perceel 2/AB 1" && /^\/los perceel 2\/AB 1$/.test(l[1]) && l[2] === "Boer Een/perceel 1/AB 1", "perceelgrens: elke lijn bij de goede boer (" + l.join(" | ") + ")");
  await tik(299, 100); l = await lijnen(); ok(l.length === 4 && l[3] === "/los perceel 2/AB 2", "tweede kant van het losse perceel in hetzelfde veld: " + l[3]); await tik(299, 100); ok((await lijnen()).length === 3, "nog eens: eruit");
  await tik(201, 100); ok((await lijnen()).length === 4, "gezamenlijke grens geeft ook een lijn: " + (await lijnen())[3]); await p.click("#trekKant");
  await p.click("#trekTik"); await tik(130, 40); await tik(130, 160); await p.click("#trekTik"); ok((await lijnen())[4].startsWith("Boer Twee/perceel 2/"), "zelf getikt in het perceel: Boer Twee");
  await p.screenshot({ path: path.join(__dirname, "uit", "trekperceel.png") });
  ok(JSON.stringify(await lees("kaartTestSelectie")) === selVoor && JSON.stringify(await lees("kaartNamen")) === namenVoor, "Percelen en Bedrijven niet veranderd");
  await p.click("#tabPerc"); ok(await p.locator("#map .trekperc").count() === 0 || await p.locator("#map .trekperc").first().evaluate(e => getComputedStyle(e).opacity) === "0", "tabblad Percelen: niet te zien");
  await p.reload(); await p.waitForTimeout(1200); await p.click("#tabTrek"); await p.waitForTimeout(300); ok((await perc()).length === 2 && await p.locator("#map .trekperc").count() === 2, "blijft bewaard na opnieuw openen");
  await tik(150, 100); ok((await perc()).length === 1 && /weggehaald/.test(await hint()) && (await lijnen()).length === 5, "nog eens tikken: perceel weg, lijnen blijven");
  await p.click("#trekPercWeg"); ok(!(await perc()).length && await p.isHidden("#trekPercWeg"), "Percelen weg");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
