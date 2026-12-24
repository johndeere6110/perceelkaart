// Afstand meten op het tabblad AB-lijnen: twee punten tikken, kiezen, slepen; komt niet in de lijst
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, ky = 111320, kx = 111320 * Math.cos(lat0 * Math.PI / 180);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const G = { type: "Polygon", coordinates: [[[0, 0], [200, 0], [200, 200], [0, 200], [0, 0]].map(p => ll(...p))] };
const Q = { key: "v", gewas: "Gras", jaar: 2026, ha: Perceel.oppervlakteHa(G), bron: "online", geometry: G, oever: {}, alt: { geen: true } };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, hasTouch: true });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartExpert", "true"); localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Jan", ts: 1, sel: [d.q] }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Jan"));
    localStorage.setItem("kaartTestSelectie", JSON.stringify([d.q])); localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 19 })); }, { q: Q, c: ll(0, 100) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabTrek"); await p.click("#trekMeet"); await p.waitForTimeout(400);
  // Midden van de kaart = op de linkerkant van het perceel; schaal bij zoom 19
  const bb = await p.locator("#map").boundingBox(), mpp = 40075016.686 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, 27);
  const X = bb.x + bb.width / 2, Y = bb.y + bb.height / 2, px = m => m / mpp;
  const tekst = () => p.textContent("#meetUit"), getal = async () => parseFloat(((await tekst()).match(/2([\d,.]+) m/) || [])[1].replace(",", "."));
  const rond = (a, b, t = 0.35) => Math.abs(a - b) <= t, hint = () => p.textContent("#trekHint");
  await p.touchscreen.tap(X, Y); await p.waitForTimeout(400);
  ok((await p.$$(".abl.meet")).length === 1 && /tweede punt/.test(await hint()), "eerste tik: punt 1, vraagt om punt 2");
  await p.touchscreen.tap(X + px(12), Y); await p.waitForTimeout(400);
  ok(rond(await getal(), 12), "tweede tik: 12 m (" + await tekst() + ")");
  ok(/punt 1 0,\d m, punt 2 1[12],\d m/.test(await tekst()), "afstand tot de perceelgrens per punt");
  ok(/1[12],\d m/.test(await p.textContent(".leaflet-tooltip.meet")) && (await p.$$(".abl.meet.vleugel")).length === 2, "afstand op de kaart en vleugeltjes");
  await p.touchscreen.tap(X + px(20), Y); await p.waitForTimeout(400);
  ok(rond(await getal(), 20), "nog een tik verplaatst het dichtstbijzijnde punt: 20 m (" + await getal() + ")");
  // Punt 1 kiezen en dicht bij punt 2 zetten
  await p.touchscreen.tap(X, Y); await p.waitForTimeout(400);
  ok((await p.$$(".abl.meet.gekozen")).length === 1 && /Punt 1 gekozen/.test(await hint()), "tik op punt 1 kiest het");
  await p.touchscreen.tap(X + px(10), Y); await p.waitForTimeout(400);
  ok(rond(await getal(), 10) && !(await p.$(".abl.meet.gekozen")), "gekozen punt komt op de tik: 10 m (" + await getal() + ")");
  // Slepen rekent live mee
  const m2 = await p.locator(".abl.meet", { hasText: "2" }).boundingBox(), mx = m2.x + m2.width / 2, my = m2.y + m2.height / 2;
  await p.mouse.move(mx, my); await p.mouse.down(); await p.mouse.move(mx + px(4), my, { steps: 5 });
  ok(rond(await getal(), 14), "tijdens het slepen: 14 m"); await p.mouse.up(); await p.waitForTimeout(400);
  ok(rond(await getal(), 14), "na het slepen: 14 m");
  await p.screenshot({ path: path.join(__dirname, "uit", "meet.png") });
  ok(!(await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]"))).length, "niets in de lijst met AB-lijnen");
  await p.click("#trekMeet"); await p.waitForTimeout(200);
  ok(!(await p.$(".abl.meet")) && !(await p.isVisible("#meetBox")) && /Het was (14|13,\d|14,\d) m/.test(await hint()), "Klaar met meten: van de kaart, afstand in de melding");
  await p.click("#trekMeet"); await p.waitForTimeout(200);
  ok((await p.$$(".abl.meet")).length === 2, "opnieuw openen: de meting staat er nog");
  await p.click("#meetWis"); ok(!(await p.$(".abl.meet")) && /eerste punt/.test(await hint()), "Meting wissen");
  await p.touchscreen.tap(X, Y); await p.waitForTimeout(400); await p.click("#tabPerc"); await p.waitForTimeout(200);
  ok(!(await p.$(".abl.meet")), "ander tabblad: meting van de kaart");
  await p.click("#tabTrek"); await p.click("#trekTik"); await p.waitForTimeout(200); await p.touchscreen.tap(X + 40, Y); await p.waitForTimeout(400);
  ok(!(await p.$(".abl.meet")) && !!(await p.$(".abl.vrijp")), "Zelf lijn maken werkt gewoon door");
  // Met de muis: links = punt 1, rechts = punt 2, ook als het andere punt dichterbij ligt
  await p.click("#trekMeet"); await p.click("#meetWis").catch(() => {}); await p.waitForTimeout(200);
  await p.mouse.click(X + px(12), Y, { button: "right" }); await p.waitForTimeout(400);
  ok((await p.$$eval(".abl.meet", m => m.map(e => e.textContent).join())) === "2" && await p.isVisible("#meetWis"), "rechtermuisknop zet punt 2, ook als eerste");
  await p.mouse.click(X, Y); await p.waitForTimeout(400); ok(rond(await getal(), 12), "linkermuisknop zet punt 1: 12 m");
  await p.mouse.click(X + px(7), Y); await p.waitForTimeout(400); ok(rond(await getal(), 5), "links dicht bij punt 2 verplaatst toch punt 1: 5 m");
  await p.mouse.click(X + px(2), Y, { button: "right" }); await p.waitForTimeout(400); ok(rond(await getal(), 5), "rechts verplaatst punt 2: 5 m aan de andere kant");
  // Markers: op twee plekken meten, daartussen een AB-lijn
  await p.click("#meetWis"); await p.waitForTimeout(200);
  const lijnen = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]")), marks = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartMeetMarkers") || "[]"));
  const klik = async (x, y, button = "left") => { await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.click(x, y, { button }); await p.waitForTimeout(400); };
  const voor = (await lijnen()).length;
  await klik(X, Y - px(30)); ok(await p.isDisabled("#markZet"), "marker kan pas met twee punten");
  await klik(X + px(6), Y - px(30), "right"); await p.click("#markZet"); await p.waitForTimeout(200);
  ok((await marks()).length === 1 && (await p.$$(".meetmark")).length === 1 && !(await p.$(".abl.meet")) && await p.isDisabled("#markLijn") && /Marker 1 staat, [56],\d m/.test(await hint()), "marker 1 blijft staan, meting leeg: " + await hint());
  const vb = await p.locator(".markvoet").boundingBox(), lb = await p.locator("path.marklijn").boundingBox();
  ok(rond(vb.x + vb.width / 2, X, 2) && rond(vb.y + vb.height / 2, Y - px(30), 2) && vb.height > 25, "streepje staat op de kant (punt 1), dwars op de lijn");
  ok(rond(lb.x, X, 3) && rond(lb.width, px(6), 5), "stippellijn van de kant naar de marker");
  await klik(X, Y + px(25)); await klik(X + px(6), Y + px(25), "right");
  await p.screenshot({ path: path.join(__dirname, "uit", "meet-marker.png") });
  await p.click("#markZet"); await p.waitForTimeout(200);
  ok((await marks()).length === 2 && await p.isEnabled("#markLijn") && /Marker 2 staat/.test(await hint()), "marker 2 staat");
  await p.reload(); await p.waitForTimeout(1200); await p.click("#tabTrek"); await p.waitForTimeout(300);
  ok((await p.$$(".meetmark")).length === 2 && await p.isEnabled("#markLijn"), "na herladen staan de markers er nog");
  await p.click("#tabPerc"); ok(!(await p.$(".meetmark")), "ander tabblad: geen markers"); await p.click("#tabTrek"); await p.waitForTimeout(200);
  // Slepen in de meetstand: afstand gaat mee
  await p.click("#trekMeet"); await p.waitForTimeout(300);
  const mb = await p.locator(".meetmark").first().boundingBox(); await p.mouse.move(mb.x + 13, mb.y + 13); await p.mouse.down(); await p.mouse.move(mb.x + 13 + px(4), mb.y + 13, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300);
  ok(/Marker 1: (9,[5-9]|10,\d) m/.test(await p.textContent("#markUit")), "marker slepen: " + await p.textContent("#markUit"));
  ok(rond((await p.locator("path.marklijn").first().boundingBox()).width, px(10), 5), "stippellijn gaat mee met slepen");
  const mk = await marks(); await p.screenshot({ path: path.join(__dirname, "uit", "meet-markers.png") });
  await p.click("#markLijn"); await p.waitForTimeout(300);
  const na = await lijnen(), l = na[na.length - 1];
  ok(na.length === voor + 1 && JSON.stringify([l.a, l.b]) === JSON.stringify(mk.map(q => q.c)), "AB-lijn precies van marker 1 naar marker 2");
  ok(!(await marks()).length && !(await p.$(".meetmark")) && !(await p.isVisible("#markBox")), "markers weg na het maken van de lijn");
  // Zelf lijn maken: tik op een marker = precies daar
  await p.evaluate(m => localStorage.setItem("kaartMeetMarkers", JSON.stringify(m)), mk); await p.reload(); await p.waitForTimeout(1200); await p.click("#tabTrek"); await p.click("#trekTik"); await p.waitForTimeout(300);
  await p.locator(".meetmark").nth(1).click(); await p.waitForTimeout(200); await klik(X + px(20), Y);
  const z = (await lijnen()).pop(); ok(JSON.stringify(z.a) === JSON.stringify(mk[1].c), "Zelf lijn maken: tik op een marker zet A precies daar");
  await p.click("#markWeg"); ok(!(await marks()).length && !(await p.$(".meetmark")), "Markers weg");
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
