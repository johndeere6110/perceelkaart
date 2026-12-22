// Richting van de foto: rijrichting op de luchtfoto zoeken en als AB-lijn voorstellen (verzonnen luchtfoto met strepen)
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180, ky = 111320, kx = 111320 * Math.cos(f); // de bol, zoals Perceel.koers
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const RIJ = 37; // koers van de rijen op de verzonnen foto
const strepen = [[0, 0], [200, 0], [200, 120], [0, 120], [0, 0]].map(p => ll(...p)); // perceel 1: rijen
const egaal = [[260, 0], [460, 0], [460, 120], [260, 120], [260, 0]].map(p => ll(...p)); // perceel 2: geen rijen
const stroken = [[0, -200], [200, -200], [200, -80], [0, -80], [0, -200]].map(p => ll(...p)); // perceel 3: smalle rijen (RIJ) met brede stroken schuin erover (RIJ + 4)
const lang = [[600, -300], [660, -300], [660, 300], [600, 300], [600, -300]].map(p => ll(...p)); // perceel 4: lang en smal, folie op 177,2°
const G = c => ({ type: "Polygon", coordinates: [c] });
const Q = (key, c) => ({ key, gewas: "Gras", jaar: 2026, ha: Perceel.oppervlakteHa(G(c)), bron: "online", geometry: G(c), oever: {}, alt: { geen: true } });
(async () => {
  const browser = await chromium.launch();
  // Tegels tekenen in een eigen pagina: binnen perceel 1 strepen om de 3 m met koers RIJ, binnen 2 egaal, daarbuiten donker
  const teken = await (await browser.newContext()).newPage();
  const tegel = (z, x, y) => teken.evaluate(([z, x, y, d]) => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 256; const g = cv.getContext("2d"), im = g.createImageData(256, 256);
    const n = 256 * 2 ** z, b = d.rij * Math.PI / 180; let ruis = 12345;
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const lon = (x * 256 + i + 0.5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y * 256 + j + 0.5) / n))) * 180 / Math.PI;
      const mx = (lon - d.lon0) * d.kx, my = (lat - d.lat0) * d.ky; ruis = (ruis * 1103515245 + 12345) % 2147483648;
      let v = 40, dr = 0, db = 0;
      if (mx > 0 && mx < 200 && my > 0 && my < 120) v = 128 + 90 * Math.sin(2 * Math.PI * (mx * Math.cos(b) - my * Math.sin(b)) / 3);
      else if (mx > 260 && mx < 460 && my > 0 && my < 120) v = 150;
      else if (mx > -60 && mx <= 0 && my > 140 && my < 200) { // tuin met drie bedden van 12 × 8 m (gras ertussen 2 m), 3° gedraaid: gras en grond even licht, alleen de kleur verschilt
        const a3 = 3 * Math.PI / 180, bx = (mx + 50) * Math.cos(a3) - (my - 160) * Math.sin(a3), by = (mx + 50) * Math.sin(a3) + (my - 160) * Math.cos(a3), bed = by > 0 && by < 8 && bx > 0 && bx < 40 && bx % 14 < 12;
        v = 95; if (bed) { dr = 12; db = 8; } else { dr = -14; db = -2; } }
      else if (mx > 5 && mx < 195 && my > 135 && my < 205) { v = mx > 120 && mx < 130 ? 90 : Math.abs(my - 160 - (mx - 100) ** 2 / 800) < 1 ? 60 : 120; dr = -10; } // flauw gebogen sloot van 2 m door gras, straal 400 m, 190 m lang
      else if (mx > 50 && mx < 150 && my > -78 && my < -10) { // rond pad van 3 m door de grond: halve cirkel, straal 40 m om (100, -75)
        const rr = Math.hypot(mx - 100, my + 75); v = 95; if (rr > 37 && rr < 40) { dr = -14; db = -2; } else { dr = 12; db = 8; } }
      else if (mx > -60 && mx <= 0 && my > -20 && my < 140) { const ny = Math.abs(my / 2 - Math.round(my / 2)) * 2, nx = Math.abs(mx / 4 - Math.round(mx / 4)) * 4; v = ny < 0.06 || nx < 0.06 ? 60 : 170; } // stelconplaten links naast perceel 1: 2 × 4 m, donkere naden (12 cm)
      else if (mx > -60 && mx <= 0 && my > -80 && my < -30) { const a5 = 85 * Math.PI / 180, dd = (mx + 30) * Math.cos(a5) - (my + 55) * Math.sin(a5); v = 70 + 60 * Math.max(0, Math.min(1, (dd + 0.6) / 1.2)); } // rand gras/grond, 1,2 m vaag, koers 85° door (-30, -55)
      else if (mx > 600 && mx < 660 && my > -300 && my < 300) { const b4 = 177.2 * Math.PI / 180; v = 128 + 80 * Math.sin(2 * Math.PI * (mx * Math.cos(b4) - my * Math.sin(b4)) / 2); }
      else if (mx > 0 && mx < 200 && my > -200 && my < -80) { const b2 = b + 4 * Math.PI / 180; v = 128 + 25 * Math.sin(2 * Math.PI * (mx * Math.cos(b) - my * Math.sin(b)) / 1.8) + 70 * Math.sin(2 * Math.PI * (mx * Math.cos(b2) - my * Math.sin(b2)) / 25); }
      else { const g = 12 * Math.PI / 180, dw = (mx - 330) * Math.cos(g) - (my + 140) * Math.sin(g), la = (mx - 330) * Math.sin(g) + (my + 140) * Math.cos(g); if (Math.abs(dw) < 0.5 && Math.abs(la) < 35) v = 230; } // goot buiten de percelen: 70 m, 1 m breed, koers 12°
      v += (ruis / 2147483648 - 0.5) * 30;
      const k = 4 * (j * 256 + i); im.data[k] = v + dr; im.data[k + 1] = v - (0.299 * dr + 0.114 * db) / 0.587; im.data[k + 2] = v + db; im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return cv.toDataURL("image/png").split(",")[1];
  }, [z, x, y, { rij: RIJ, lon0, lat0, kx, ky }]);
  let fotoTegels = 0;
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", async r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    const m = u.match(/luchtfotorgb\/.*\/(\d+)\/(\d+)\/(\d+)\.jpeg$/);
    if (m) { fotoTegels++; return r.fulfill({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: Buffer.from(await tegel(+m[1], +m[2], +m[3]), "base64") }); }
    return r.fulfill({ status: 404, body: "" });
  });
  await ctx.addInitScript(d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
    localStorage.setItem("kaartNamen", JSON.stringify([{ naam: "Jan", ts: 1, sel: [d.q1, d.q2, d.q3, d.q4] }])); localStorage.setItem("kaartNaamActief", JSON.stringify("Jan"));
    localStorage.setItem("kaartTestSelectie", JSON.stringify([d.q1, d.q2, d.q3, d.q4])); localStorage.setItem("kaartTestView", JSON.stringify({ lat: d.c[1], lon: d.c[0], z: 17 }));
    localStorage.setItem("kaartTrimble", JSON.stringify({ breedte: "" })); localStorage.setItem("kaartTrekLijnen", "[]"); localStorage.setItem("kaartExpert", "true"); },
    { q1: Q("s", strepen), q2: Q("e", egaal), q3: Q("t", stroken), q4: Q("l", lang), c: ll(100, 60) });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(300);
  ok(await p.isVisible("#trekFoto") && await p.textContent("#trekFoto") === "Richting van de foto", "knop Richting van de foto");
  ok(!(await p.isVisible("#fotoSoort")), "lijstje Zoeken verborgen zolang Richting van de foto uit staat");
  await p.click("#trekFoto"); await p.waitForTimeout(200);
  ok(await p.getAttribute("#trekFoto", "aria-pressed") === "true" && /Tik op de luchtfoto op een rij/.test(await p.textContent("#trekHint")), "modus aan, uitleg in de hint");
  // midden van de kaart = midden van perceel 1
  const box = await p.$eval("#map", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await p.mouse.click(box.x + box.w / 2, box.y + box.h / 2);
  await p.waitForFunction(() => !/bekijken/.test(document.getElementById("trekHint").textContent), null, { timeout: 20000 });
  const hint = await p.textContent("#trekHint"); console.log("   " + hint);
  const lijnen = await p.evaluate(async () => (await Opslag.klaar, JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]")));
  ok(fotoTegels > 0, "luchtfoto-tegels opgehaald (" + fotoTegels + ")");
  ok(lijnen.length === 1 && lijnen[0].veld === "perceel 1", "één lijn erbij in perceel 1");
  if (lijnen.length) {
    const k = Perceel.koers(lijnen[0].a, lijnen[0].b).koers % 180;
    ok(Math.abs(k - RIJ) < 0.2, "koers " + k.toFixed(2) + "° = richting van de rijen (" + RIJ + "°)");
    const xy = q => [(q[0] - lon0) * kx, (q[1] - lat0) * ky], A = xy(lijnen[0].a), B = xy(lijnen[0].b);
    const opRand = q => Math.min(Math.abs(q[0]), Math.abs(q[0] - 200), Math.abs(q[1]), Math.abs(q[1] - 120)) < 0.5 && q[0] > -0.5 && q[0] < 200.5 && q[1] > -0.5 && q[1] < 120.5;
    ok(opRand(A) && opRand(B), "lijn loopt tot de rand van het perceel (A " + A.map(v => v.toFixed(1)) + ", B " + B.map(v => v.toFixed(1)) + ")");
    ok(/koers 3[67],\d{3}° volgens de foto \(zekerheid \d+%/.test(hint) && !(await p.$eval("#trekHint", e => e.classList.contains("warn"))), "melding met koers en zekerheid, geen waarschuwing");
  }
  // Stelconplaten naast perceel 1 (naden oost-west om de 2 m, noord-zuid om de 4 m): één tik buiten een perceel
  const fijnTik = (x, y) => p.evaluate(([x, y]) => { const m = document.getElementById("map"); for (const t of ["mousedown", "mouseup", "click"]) m.dispatchEvent(new MouseEvent(t, { clientX: x, clientY: y, bubbles: true, button: 0 })); }, [x, y]);
  const mpp17 = 40075016.686 * Math.cos(lat0 * Math.PI / 180) / 256 / 2 ** 17, p1 = (await p.$$eval("path", (ps, w) => ps.map(e => e.getBoundingClientRect()).filter(r => Math.abs(r.width - w) < 3).map(r => ({ x: r.x, y: r.y, w: r.width, h: r.height })), 200 / mpp17))[0];
  // Schermpunt via de omlijning van perceel 1 (0..200 × 0..120 m); Leaflet rondt die af op hele pixels, de tik valt zo ± 0,25 m noordelijker
  const scr = (x, y) => [p1.x + x / 200 * p1.w, p1.y + (120 - y) / 120 * p1.h];
  const lijnNa = async (x, y, wat) => { await fijnTik(...scr(x, y)); await p.waitForFunction(() => !/bekijken/.test(document.getElementById("trekHint").textContent), null, { timeout: 20000 });
    const h = await p.textContent("#trekHint"); console.log("   " + wat + ": " + h); const l = (await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]"))).pop();
    return { h, k: Perceel.koers(l.a, l.b).koers % 180, len: Perceel.koers(l.a, l.b).afstand, x: (((l.a[0] + l.b[0]) / 2) - lon0) * kx, y: (((l.a[1] + l.b[1]) / 2) - lat0) * ky }; };
  // Eén tik net naast een oost-west-naad (de test-tik valt door afronden een paar dm noordelijker): koers, op de naad, 40 m
  const n1 = await lijnNa(-30, 59.8, "platen");
  // 40 m naad van 12 cm op 9 cm-pixels: 0,1° = 7 cm scheef over de hele lengte
  ok(Math.abs(n1.k - 90) < 0.1 && Math.abs(n1.y - Math.round(n1.y / 2) * 2) < 0.1 && n1.len > 40 && n1.len < 66 && /langs de naad/.test(n1.h), "één tik op een naad: koers " + n1.k.toFixed(3) + "° (90°), op de naad (y " + n1.y.toFixed(2) + " m), " + n1.len.toFixed(1) + " m");
  // Op een noord-zuid-naad getikt (om de 4 m): die naad, niet de oost-west-naden die er meer zijn
  const n2s = await lijnNa(-36.1, 81, "dwarsnaad");
  ok(Math.min(n2s.k, 180 - n2s.k) < 0.15 && Math.abs(n2s.x + 36) < 0.1, "tik op een noord-zuid-naad: koers " + n2s.k.toFixed(3) + "° (0°), op de naad (x " + n2s.x.toFixed(2) + " m)");
  // Vage rand (gras naar grond, 1,2 m breed) net naast getikt: lijn midden op de overgang
  const nr = await lijnNa(-30, -55.3, "rand");
  const drand = (nr.x + 30) * Math.cos(85 * Math.PI / 180) - (nr.y + 55) * Math.sin(85 * Math.PI / 180);
  ok(Math.abs(nr.k - 85) < 0.15 && Math.abs(drand) < 0.15 && /langs de rand/.test(nr.h), "vage rand: koers " + nr.k.toFixed(3) + "° (85°), " + drand.toFixed(2) + " m van het midden van de overgang");
  // Bedden in het gras die alleen van kleur verschillen: de onderrand loopt door over de drie bedden, ook met gras ertussen
  const bedP = (bx, by) => { const a3 = 3 * Math.PI / 180; return [-50 + bx * Math.cos(a3) + by * Math.sin(a3), 160 - bx * Math.sin(a3) + by * Math.cos(a3)]; };
  const nb = await lijnNa(...bedP(20, 0), "bedden"), a3 = 3 * Math.PI / 180, dBed = (nb.x + 50) * Math.sin(a3) + (nb.y - 160) * Math.cos(a3);
  ok(Math.abs(nb.k - 93) < 0.15 && Math.abs(dBed) < 0.1 && nb.len > 36 && nb.len < 46, "rand van bedden (alleen kleur): koers " + nb.k.toFixed(3) + "° (93°), " + dBed.toFixed(2) + " m ernaast, gevolgd over " + nb.len.toFixed(1) + " m");
  // Hoek van een bed: twee lijnen onder de tik, Andere lijn wisselt en maakt geen extra lijn
  const nLijn = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]").length), nh = await lijnNa(...bedP(0.1, 0.1), "hoek"), vóór = await nLijn();
  ok(await p.isVisible("#trekFotoOm") && /Tik Andere lijn \(1 van \d\)/.test(nh.h), "hoek van een bed: knop Andere lijn");
  await p.click("#trekFotoOm"); await p.waitForTimeout(200); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100);
  const na = (await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]"))).pop(), kNa = Perceel.koers(na.a, na.b).koers % 180, dk = Math.abs(kNa - nh.k) % 180;
  ok(Math.abs(dk - 90) < 3 && await nLijn() === vóór, "Andere lijn: de andere kant van de hoek (" + nh.k.toFixed(1) + "° → " + kNa.toFixed(1) + "°), zelfde lijn in de lijst");
  // Lijstje Zoeken: rechte lijn of bocht (Expert staat aan)
  const lst = () => p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]")), klaar = () => p.waitForFunction(() => !/bekijken/.test(document.getElementById("trekHint").textContent), null, { timeout: 20000 });
  const kies = async v => { await p.selectOption("#fotoSoort", v); await p.waitForTimeout(150); await klaar(); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100); };
  ok(await p.isVisible("#fotoSoortBox") && await p.inputValue("#fotoSoort") === "recht", "lijstje Zoeken zichtbaar, begint op Rechte lijn");
  const tikP = async (x, y) => { await fijnTik(...scr(x, y)); await p.waitForTimeout(120); }, pxy = l => (l.pts || []).map(q => [(q[0] - lon0) * kx, (q[1] - lat0) * ky]);
  // Zoek bocht: begin en eind tikken, App zoekt. Rond pad (halve cirkel, straal 40 m)
  const opPad = (h, d) => [100 + 40 * Math.cos(h), -75 + d + 40 * Math.sin(h)], nb0 = (await lst()).length;
  await kies("zoek"); ok(/beginpunt/.test(await p.textContent("#trekHint")), "Bocht: app zoekt: vraagt het beginpunt");
  await tikP(...opPad(0.3, -0.2)); ok(/eindpunt/.test(await p.textContent("#trekHint")) && (await lst()).length === nb0, "beginpunt staat: vraagt het eindpunt");
  await tikP(...opPad(2.8, -0.2)); await klaar(); const pad = (await lst()).pop(), hp = await p.textContent("#trekHint"); console.log("   rond pad: " + hp);
  const rs = pxy(pad).map(([x, y]) => Math.hypot(x - 100, y + 75)), mis = Math.max(...rs.map(v => Math.min(Math.abs(v - 40), Math.abs(v - 37)))), pLang = +(hp.match(/foto, (\d+) m/) || [])[1];
  ok(/^Bocht /.test(pad.naam) && Math.abs(pLang - 100) < 3 && mis < 0.15, "rond pad: " + pad.naam + " van begin tot eind (" + pLang + " m, echt 100), hoogstens " + mis.toFixed(2) + " m van de rand");
  // Beide tikken ruim 1 m naast de rand: toch de rand van het pad
  await tikP(...opPad(0.5, 1.2)); await tikP(...opPad(2.6, 1.2)); await klaar(); const pad2 = (await lst()).pop(), r2 = pxy(pad2).map(([x, y]) => Math.hypot(x - 100, y + 75)), m2 = Math.max(...r2.map(v => Math.min(Math.abs(v - 40), Math.abs(v - 37))));
  ok(pad2.id !== pad.id && r2.length > 35 && m2 < 0.15, "ruim 1 m naast de rand getikt: toch op de rand (hoogstens " + m2.toFixed(2) + " m)");
  // Flauwe sloot (straal 400 m) met een gat van 10 m (struik): langer dan één stuk foto, het gat wordt overbrugd
  await tikP(15, 160 + 85 ** 2 / 800 + 0.9); await tikP(180, 160 + 80 ** 2 / 800 + 0.9); await klaar(); const sloot = (await lst()).pop(), hs = await p.textContent("#trekHint"); console.log("   sloot: " + hs);
  const sp = pxy(sloot), sMis = Math.max(...sp.map(([x, y]) => Math.abs(Math.abs(y - 160 - (x - 100) ** 2 / 800) - 1))), sLang = sp.length ? Math.abs(sp[sp.length - 1][0] - sp[0][0]) : 0;
  ok(/^Bocht /.test(sloot.naam) && Math.abs(sLang - 165) < 3 && sMis < 0.4 && /niet te zien en is vloeiend overbrugd/.test(hs), "flauwe sloot met een struik erover: " + sLang.toFixed(0) + " m, hoogstens " + sMis.toFixed(2) + " m van de slootkant, gat gemeld");
  // Toch liever zelf: de gevonden bocht gaat eruit, tussenpunten in willekeurige volgorde
  const nv = (await lst()).length; await kies("punten"); ok((await lst()).length === nv - 1 && await p.isVisible("#trekVbBox") && !(await p.isVisible("#trekSoortBox")), "Punten aantikken: gevonden bocht weg, begin en eind blijven staan");
  for (const x of [130, 60, 100]) await tikP(x, 161 + (x - 100) ** 2 / 800);
  await p.click("#trekVbTerug"); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100); await tikP(98, 161);
  await p.click("#trekVbKlaar"); await p.waitForTimeout(200); await p.evaluate(() => window.scrollTo(0, 0)); const zelf = (await lst()).pop(), kx0 = (zelf.knopen || []).map(q => Math.round((q[0] - lon0) * kx));
  ok(kx0.length === 5 && kx0.every((v, i) => !i || v > kx0[i - 1]) && /beginpunt/.test(await p.textContent("#trekHint")), "tussenpunten in de goede volgorde (x " + kx0 + "), daarna het volgende beginpunt");
  await kies("zoek");
  // Rechte naad met Zoek bocht: gewoon een AB-lijn
  await tikP(-50, 69.8); await tikP(-10, 69.8); await klaar(); const rn = (await lst()).pop(), hr = await p.textContent("#trekHint"); console.log("   rechte naad: " + hr);
  ok(!rn.pts && /niet krom/.test(hr), "rechte naad met Zoek bocht: een gewone AB-lijn");
  await kies("recht");
  // Midden op een plaat, tussen de naden: geen lijn verzinnen en niet naar een naad 1 m verder springen
  const vm = await nLijn(), nm = await lijnNa(-26, 101, "tussen naden");
  ok(await nLijn() === vm && /geen duidelijke lijn/.test(nm.h) && !(await p.isVisible("#trekFotoOm")), "tussen twee naden getikt: geen lijn, met uitleg");
  await p.screenshot({ path: path.join(__dirname, "uit", "fotorichting.png") });
  // Perceel 2 is egaal: geen richting, geen lijn
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click(".leaflet-control-zoom-out"); await p.waitForTimeout(600); // perceel 2 in beeld
  // positie van perceel 2 op het scherm: midden van zijn label/omlijning via de svg-paden
  const paden = await p.$$eval("path", ps => ps.map(e => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; }).filter(b => b.w > 40 && b.w < 300));
  const rechts = paden.sort((a, b) => b.x - a.x)[0]; console.log("   paden: " + JSON.stringify(paden));
  await p.mouse.click(rechts.x, rechts.y);
  await p.waitForFunction(() => !/bekijken/.test(document.getElementById("trekHint").textContent), null, { timeout: 20000 });
  const hint2 = await p.textContent("#trekHint"); console.log("   " + hint2);
  const n2 = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]").length);
  ok(/Geen duidelijke richting/.test(hint2) && n2 === vm, "egaal perceel: geen duidelijke richting, geen lijn erbij");
  // Perceel 3: brede stroken 4° schuin over de rijen; de tensor gaat daar scheef, fijn afstellen haalt de rijen
  await p.evaluate(() => window.scrollTo(0, 0));
  const p3 = (await p.$$eval("path", ps => ps.map(e => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; }).filter(b => b.w > 40 && b.w < 300))).sort((a, b) => b.y - a.y)[0];
  await p.mouse.click(p3.x, p3.y);
  await p.waitForFunction(() => !/bekijken/.test(document.getElementById("trekHint").textContent), null, { timeout: 20000 });
  console.log("   " + await p.textContent("#trekHint"));
  const l3 = (await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]"))).find(l => l.veld === "perceel 3" && !l.pts);
  const k3 = l3 && Perceel.koers(l3.a, l3.b).koers % 180;
  ok(l3 && Math.abs(k3 - RIJ) < 0.06, "rijen met schuine brede stroken: koers " + (k3 || 0).toFixed(2) + "° = de rijen (" + RIJ + "°), niet de stroken");
  // Buiten de percelen: een goot op het erf (70 m, koers 12°); één tik op de goot
  const voor = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]").length), sc = rechts.w / 200;
  const gs = (t) => [rechts.x + (330 + t * Math.sin(12 * Math.PI / 180) - 360) * sc, rechts.y + (60 + 140 - t * Math.cos(12 * Math.PI / 180)) * sc];
  await p.mouse.click(...gs(5));
  await p.waitForFunction(() => !/bekijken/.test(document.getElementById("trekHint").textContent), null, { timeout: 20000 });
  const hg = await p.textContent("#trekHint"); console.log("   goot: " + hg);
  const lg = await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]"));
  const g = lg.length === voor + 1 && lg[lg.length - 1], kg = g && Perceel.koers(g.a, g.b).koers % 180, lenG = g && Perceel.koers(g.a, g.b).afstand;
  const gm = g && [((g.a[0] + g.b[0]) / 2 - lon0) * kx, ((g.a[1] + g.b[1]) / 2 - lat0) * ky], gd = g ? (gm[0] - 330) * Math.cos(12 * Math.PI / 180) - (gm[1] + 140) * Math.sin(12 * Math.PI / 180) : 9;
  ok(g && Math.abs(kg - 12) < 0.1 && Math.abs(lenG - 70) < 4 && Math.abs(gd) < 0.15, "goot buiten een perceel: koers " + (kg || 0).toFixed(3) + "° (12°), lijn " + (lenG || 0).toFixed(1) + " m, " + gd.toFixed(2) + " m van het midden van de goot");
  // Perceel 4: lang (600 m) en smal; gemeten op meer plekken over de hele lengte
  await p.evaluate(c => localStorage.setItem("kaartTestView", JSON.stringify({ lat: c[1], lon: c[0], z: 16 })), ll(630, 0));
  await p.reload(); await p.waitForTimeout(1500);
  await p.click("#namenBox .btn:has-text('AB-lijnen exporteren')"); await p.waitForTimeout(300); await p.click("#trekFoto"); await p.waitForTimeout(200);
  const box4 = await p.$eval("#map", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await p.mouse.click(box4.x + box4.w / 2, box4.y + box4.h / 2);
  await p.waitForFunction(() => !/bekijken/.test(document.getElementById("trekHint").textContent), null, { timeout: 30000 });
  const h4 = await p.textContent("#trekHint"); console.log("   " + h4);
  const l4 = (await p.evaluate(() => JSON.parse(localStorage.getItem("kaartTrekLijnen") || "[]"))).find(l => l.veld === "perceel 4");
  const k4 = l4 && Perceel.koers(l4.a, l4.b).koers % 180, len4 = l4 && Perceel.koers(l4.a, l4.b).afstand;
  ok(l4 && Math.abs(k4 - 177.2) < 0.03 && len4 > 590, "lang perceel: koers " + (k4 || 0).toFixed(3) + "° (177,2°), lijn " + (len4 || 0).toFixed(0) + " m");
  ok(/Nagemeten op 4 andere plekken langs de lijn \(60\d m\): hoogstens 0(,\d+)?° verschil/.test(h4), "melding: nagemeten op 4 andere plekken over de hele lengte");
  await p.click("#trekFoto"); await p.waitForTimeout(200);
  ok(await p.getAttribute("#trekFoto", "aria-pressed") === "false", "Klaar met de foto: modus uit");
  ok(!(await p.isVisible("#fotoSoort")), "lijstje Zoeken weer weg na Klaar met de foto");
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
