// Veiligheid van de opslag en de groep (CLAUDE.md, "gebruikers mogen niks kwijtraken"):
// 1. database gaat niet open -> groepSync doet niks (dbNietOpen); daarna weer open = alles terug
// 2. veel bedrijven tegelijk weg (hier of in de groep) -> niet doorgegeven/overgenomen (VEEL_WEG); één weg gaat wel door
// 3. overzetting localStorage -> IndexedDB, met reservekopie; lukt schrijven niet, dan blijft alles in localStorage
// 4. back-up maken en terugzetten op een andere telefoon levert precies dezelfde opslag op (en de oude stand als reserve)
// 5. back-up zonder groep terugzetten: je blijft in de groep, en de groep gaat voor bij verschil
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
fs.mkdirSync(path.join(__dirname, "uit"), { recursive: true });
const { maak } = require("./groep-harness.js");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180, ky = 111132.92 - 559.82 * Math.cos(2 * f), kx = 111412.84 * Math.cos(f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, x) => { const geometry = poly([[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]]); return { key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
const bedrijven = (pre, n) => Array.from({ length: n }, (_, i) => ({ naam: pre + " " + (i + 1), ts: i + 1, sel: [P(pre.toLowerCase() + i, i * 150)] }));
const G = maak({ props: { GROEPSCODE: "testcode", BEHEERCODE: "beheer-123456" } });
const data = () => G.blad("data") || [];
const inGroep = () => data().slice(1).filter(r => r[1] === "naam" && !String(r[6]).trim()).map(r => r[0]).sort();
let posts = 0;
// Een "telefoon": eigen context (eigen localStorage en IndexedDB). init draait alleen bij de eerste keer laden;
// staat localStorage "testBreekIdb" aan, dan gaat de database niet open (indexedDB.open gooit een fout).
async function telefoon(browser, init) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true });
  await ctx.route("**/*", async r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.startsWith("https://script.google.com/")) {
      const isPost = r.request().method() === "POST"; if (isPost) posts++;
      const out = isPost ? G.post(JSON.parse(r.request().postData())) : G.get(Object.fromEntries(new URL(u).searchParams));
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(out) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  await ctx.addInitScript(d => {
    if (!localStorage.getItem("testKlaar")) { localStorage.setItem("testKlaar", 1);
      Object.entries(d.ls || {}).forEach(([k, v]) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)));
      localStorage.setItem("kaartTestView", JSON.stringify({ lat: 52.68, lon: 5.21, z: 15 })); }
    if (localStorage.getItem("testBreekIdb")) window.indexedDB.open = () => { throw new Error("test: database kapot"); };
    if (localStorage.getItem("testBreekPut")) IDBObjectStore.prototype.put = function () { throw new Error("test: schrijven kapot"); };
  }, init || {});
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(3500);
  return { ctx, p };
}
const herlaad = async p => { await p.reload(); await p.waitForTimeout(3500); };
const bijwerken = async p => { await p.click("#bInst"); await p.click("#grSync"); await p.waitForTimeout(2500); const st = await p.textContent("#grStatus"); await p.click("#bInst"); return st; };
const namenVan = p => p.evaluate(() => JSON.parse(Opslag.getItem("kaartNamen") || "[]").map(n => n.naam).sort());
// Ruwe inhoud van de database (store "kv"), los van de app gelezen
const dbInhoud = p => p.evaluate(() => new Promise((res, rej) => {
  const rq = indexedDB.open("perceelkaart"); rq.onerror = () => rej(rq.error);
  rq.onsuccess = () => { const d = rq.result, st = d.transaction("kv").objectStore("kv"), uit = {}, c = st.openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { uit[cur.key] = cur.value; cur.continue(); } else { d.close(); res(uit); } }; };
}));
// Bedrijven weghalen zoals een kapotte opslag of iemand die veel weghaalt: rechtstreeks in de opslag, dan herladen
const houdOver = async (p, aantal) => { await p.evaluate(async n => { Opslag.setItem("kaartNamen", JSON.stringify(JSON.parse(Opslag.getItem("kaartNamen")).slice(0, n))); await Opslag.bewaard(); }, aantal); await herlaad(p); };

(async () => {
  const browser = await chromium.launch();
  const groep = naam => ({ kaartGroep: { aan: true, naam, code: "testcode", apparaat: "app-" + naam.toLowerCase() } });

  // ---------- 1. Database gaat niet open ----------
  console.log("1. database gaat niet open");
  const piet = await telefoon(browser, { ls: Object.assign(groep("Piet"), { kaartNamen: bedrijven("Boer", 6) }) });
  ok(await piet.p.evaluate(() => Opslag.modus) === "idb" && inGroep().length === 6, "Piet: 6 bedrijven in de database en in de groep");
  await piet.p.evaluate(() => localStorage.setItem("testBreekIdb", "1"));
  posts = 0; await herlaad(piet.p);
  ok(await piet.p.evaluate(() => Opslag.modus) === "localStorage", "database kapot: app draait op localStorage");
  ok(/database van de app ging niet open/i.test(await piet.p.textContent("#hint")), "melding: database ging niet open, verander niks");
  const st1 = await bijwerken(piet.p);
  ok(posts === 0, "groepSync stuurt niks naar de groep (0 keer POST)");
  ok(/database van de app is niet open/i.test(st1), "groepsstatus zegt waarom: " + st1.slice(0, 80));
  ok(inGroep().length === 6, "groep heeft nog alle 6 bedrijven");
  await piet.p.evaluate(() => localStorage.removeItem("testBreekIdb")); await herlaad(piet.p);
  ok(await piet.p.evaluate(() => Opslag.modus) === "idb" && (await namenVan(piet.p)).length === 6, "database weer open: alle 6 bedrijven terug");

  // ---------- 2. Veel tegelijk weg ----------
  console.log("2. veel bedrijven tegelijk weg");
  await houdOver(piet.p, 1); // 5 van de 6 weg op deze telefoon; de app werkt bij het starten de groep al bij
  const st2 = await piet.p.textContent("#grStatus");
  ok(/5 bedrijven tegelijk verdwenen op dit apparaat/.test(st2), "waarschuwing in de groepsstatus: " + st2.slice(0, 70));
  await bijwerken(piet.p);
  ok(inGroep().length === 6, "5 van 6 hier weg: niet doorgegeven, groep heeft er nog 6");
  ok((await namenVan(piet.p)).length === 6, "ze zijn op de telefoon teruggezet uit de groep");
  // In de sheet bij 4 van de 6 kolom "weg" ingevuld: niet overnemen, de telefoon zet ze terug in de groep
  const rijen = G.blad("data").slice(1).filter(r => r[1] === "naam").slice(0, 4); rijen.forEach(r => { r[6] = "ja"; });
  const st3 = await bijwerken(piet.p);
  ok((await namenVan(piet.p)).length === 6, "4 van 6 uit de groep verdwenen: hier niet weggehaald");
  ok(/4 bedrijven tegelijk uit de groep verdwenen/.test(st3), "waarschuwing: uit de groep verdwenen, niet overgenomen");
  rijen.forEach(r => { r[6] = ""; }); await bijwerken(piet.p);
  // Eén bedrijf bewust weghalen gaat wel gewoon door
  await houdOver(piet.p, 5); await bijwerken(piet.p);
  ok(inGroep().length === 5 && !inGroep().includes("naam:boer 6"), "één bedrijf weghalen gaat wel naar de groep (5 over)");
  await piet.ctx.close();

  // ---------- 3. Overzetting naar IndexedDB ----------
  console.log("3. overzetting naar IndexedDB");
  const X = bedrijven("Oud", 3), Y = bedrijven("Nieuwer", 2);
  const oud = await telefoon(browser, { ls: { kaartNamen: X, kaartTestSelectie: [P("s1", 0)], kaartMetingen: [] } });
  let db = await dbInhoud(oud.p);
  ok(await oud.p.evaluate(() => Opslag.modus) === "idb", "oude stand in localStorage: app gaat over op de database");
  const kort = t => JSON.parse(t || "[]").map(n => n.naam + ":" + (n.sel || []).map(q => q.key).join("+")).join(",");
  ok(kort(db.kaartNamen) === kort(JSON.stringify(X)) && JSON.parse(db.kaartTestSelectie || "[]").map(q => q.key).join() === "s1", "bedrijven (met percelen) en selectie staan in de database");
  ok(await oud.p.evaluate(() => localStorage.getItem("kaartNamen") === null && localStorage.getItem("kaartTestSelectie") === null && localStorage.getItem("kaartOpslag") === "idb"),
    "daarna pas uit localStorage gehaald, merkteken kaartOpslag = idb");
  ok(await oud.p.evaluate(() => localStorage.getItem("kaartMetingen")) === "[]", "kleine sleutels blijven in localStorage");
  // Een oude versie van de app schrijft toch weer iets in localStorage: database wint, het andere wordt reserve
  await oud.p.evaluate(y => localStorage.setItem("kaartNamen", y), JSON.stringify(Y)); await herlaad(oud.p);
  db = await dbInhoud(oud.p);
  const res = Object.keys(db).filter(k => /^reserve:kaartNamen:\d+$/.test(k));
  ok(kort(db.kaartNamen) === kort(JSON.stringify(X)), "database wint: bedrijven nog steeds de oude stand");
  ok(res.length === 1 && db[res[0]] === JSON.stringify(Y), "het andere staat als reserve:kaartNamen:<tijd> in de database");
  ok(await oud.p.evaluate(() => localStorage.getItem("kaartNamen")) === null && JSON.stringify(await namenVan(oud.p)) === JSON.stringify(X.map(n => n.naam).sort()), "localStorage weer leeg, app toont de bedrijven uit de database");
  await oud.ctx.close();
  // Schrijven naar de database lukt niet: niks uit localStorage halen
  const kapot = await telefoon(browser, { ls: { kaartNamen: X, testBreekPut: "1" } });
  ok(await kapot.p.evaluate(() => Opslag.modus) === "localStorage", "schrijven in de database lukt niet: app blijft op localStorage");
  ok(kort(await kapot.p.evaluate(() => localStorage.getItem("kaartNamen"))) === kort(JSON.stringify(X)) && await kapot.p.evaluate(() => localStorage.getItem("kaartOpslag")) === null,
    "bedrijven staan nog in localStorage, geen merkteken idb");
  ok((await namenVan(kapot.p)).length === 3, "app toont de 3 bedrijven");
  await kapot.ctx.close();

  // ---------- 4. Back-up maken en terugzetten ----------
  console.log("4. back-up maken en terugzetten");
  const A = await telefoon(browser, { ls: {
    kaartNamen: [{ naam: "Back-upboer", ts: 5, sel: [P("b1", 0), P("b2", 150)], km: { wat: "UAN", lha: 150 }, erf: { lat: 52.68, lon: 5.2, adres: "Proefweg 1, 1234AB Testdorp" } }],
    kaartMetingen: [{ id: "m1", naam: "Hoekje", ts: 3, vlakken: [[ll(0, 0), ll(50, 0), ll(50, 50)]], m2: 1250, zaad: { mengsel: "Gras", manier: "nieuw", waarde: 40 } }],
    kaartTrekLijnen: [{ id: "t1", veld: "perceel 1", naam: "AB 1", a: ll(0, 10), b: ll(100, 10) }],
    kaartTankL: "1200", kaartGroepUitnodiging: { code: "nietmee", ts: 1 } } });
  await A.p.evaluate(() => Opslag.setItem("kaartValtraGrens", JSON.stringify([{ veld: "Proefveld", randen: [[[5.2, 52.6], [5.201, 52.6], [5.201, 52.601]]] }])));
  await A.p.click("#bInst");
  const [dl] = await Promise.all([A.p.waitForEvent("download"), A.p.click("#bBackup")]);
  const buPad = path.join(__dirname, "uit", "veilig-backup.json"); await dl.saveAs(buPad);
  const bu = JSON.parse(fs.readFileSync(buPad, "utf8"));
  ok(bu.app === "perceelkaart" && bu.soort === "back-up" && /^perceelkaart-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()), "back-up gemaakt: " + dl.suggestedFilename());
  const ks = Object.keys(bu.sleutels);
  ok(["kaartNamen", "kaartMetingen", "kaartTrekLijnen", "kaartTankL", "kaartValtraGrens"].every(k => ks.includes(k)), "erin: bedrijven, metingen, AB-lijnen, instellingen, buitenlijnen");
  ok(!ks.some(k => ["kaartOpslag", "kaartBackupTs", "kaartGroepUitnodiging", "perceelCache", "perceelCacheRef"].includes(k)), "niet erin: kaartOpslag, kaartBackupTs, uitnodiging, perceelcache");
  const standA = await A.p.evaluate(k => Object.fromEntries(k.map(x => [x, Opslag.getItem(x)])), ks);
  ok(ks.every(k => bu.sleutels[k] === standA[k]), "back-up = letterlijk wat er in de opslag staat");
  // Andere telefoon met andere gegevens: terugzetten
  const B = await telefoon(browser, { ls: { kaartNamen: bedrijven("Ander", 2), kaartAlleenHier: "x" } });
  const voorB = await B.p.evaluate(() => Opslag.getItem("kaartNamen"));
  await B.p.click("#bInst"); await B.p.setInputFiles("#backupBestand", buPad); await B.p.waitForTimeout(300);
  ok(/1 bedrijven, 1 metingen, 1 buitenlijnen uit de Valtra/.test(await B.p.textContent("#backupWat")), "eerst laten zien wat erin staat: " + (await B.p.textContent("#backupWat")).slice(0, 60));
  await B.p.click("#bBackupJa"); await B.p.waitForTimeout(200);
  ok(await B.p.evaluate(() => Opslag.getItem("kaartNamen")) === voorB, "één tik: nog niks vervangen (armed)");
  await Promise.all([B.p.waitForNavigation(), B.p.click("#bBackupJa")]); await B.p.waitForTimeout(3500);
  const standB = await B.p.evaluate(k => Object.fromEntries(k.map(x => [x, Opslag.getItem(x)])), ks);
  const anders = ks.filter(k => standB[k] !== bu.sleutels[k]);
  ok(!anders.length, "na terugzetten: alle sleutels precies gelijk aan de back-up" + (anders.length ? " (anders: " + anders.join(", ") + ")" : ""));
  ok(await B.p.evaluate(() => localStorage.getItem("kaartAlleenHier")) === null, "wat niet in de back-up stond is weg");
  ok(JSON.stringify(await namenVan(B.p)) === '["Back-upboer"]', "app toont het bedrijf uit de back-up");
  db = await dbInhoud(B.p);
  const rv = Object.keys(db).find(k => /^reserve:voorTerugzetten:\d+$/.test(k));
  ok(rv && JSON.parse(db[rv]).kaartNamen === voorB && JSON.parse(db[rv]).kaartAlleenHier === "x", "oude stand bewaard als reserve:voorTerugzetten in de database");
  // Rondje: van B weer een back-up maken = dezelfde sleutels met dezelfde inhoud
  await B.p.click("#bInst");
  const [dl2] = await Promise.all([B.p.waitForEvent("download"), B.p.click("#bBackup")]);
  const bu2 = JSON.parse(fs.readFileSync(await dl2.path(), "utf8"));
  const verschil = [...new Set([...ks, ...Object.keys(bu2.sleutels)])].filter(k => bu.sleutels[k] !== bu2.sleutels[k]);
  ok(!verschil.length, "rondje A → B → back-up: precies hetzelfde" + (verschil.length ? " (anders: " + verschil.join(", ") + ")" : ""));
  // Oude back-up (van vóór de buitenlijnen) terugzetten: de buitenlijnen die er nu staan blijven
  const oudB = JSON.parse(fs.readFileSync(buPad, "utf8")); delete oudB.sleutels.kaartValtraGrens; const oudPad = path.join(__dirname, "uit", "veilig-backup-oud.json"); fs.writeFileSync(oudPad, JSON.stringify(oudB));
  await B.p.setInputFiles("#backupBestand", oudPad); await B.p.waitForTimeout(300); await B.p.click("#bBackupJa"); await B.p.waitForTimeout(200);
  await Promise.all([B.p.waitForNavigation(), B.p.click("#bBackupJa")]); await B.p.waitForTimeout(2500);
  ok(await B.p.evaluate(() => Opslag.getItem("kaartValtraGrens")) === bu.sleutels.kaartValtraGrens, "oude back-up zonder buitenlijnen: de huidige blijven staan");
  await A.ctx.close(); await B.ctx.close();

  // ---------- 5. Back-up zonder groep terugzetten terwijl je in de groep zit ----------
  console.log("5. back-up zonder groep: in de groep blijven, de groep gaat voor");
  G.sheets.data.rows.splice(1);
  const meting = (id, naam) => ({ id, naam, ts: 3, vlakken: [[ll(0, 0), ll(50, 0), ll(50, 50)]], m2: 1250, zaad: { mengsel: "Gras", manier: "nieuw", waarde: 40 } });
  const nu5 = bedrijven("Boer", 9); nu5[0].km = { wat: "NIEUW", lha: 200 };
  const jan = await telefoon(browser, { ls: Object.assign(groep("Jan"), { kaartNamen: nu5, kaartMetingen: [meting("g1", "Nieuwe naam")] }) });
  await bijwerken(jan.p);
  const rij = id => { const r = data().slice(1).find(x => x[0] === id && !String(x[6]).trim()); return r ? JSON.stringify(r) : ""; };
  ok(inGroep().length === 9 && /NIEUW/.test(rij("naam:boer 1")) && /Nieuwe naam/.test(rij("meting:g1")), "Jan in de groep: 9 bedrijven en 1 meting");
  // Oude back-up: 7 van de 9 bedrijven (2 weg: te weinig voor VEEL_WEG), oude bemesting, extra perceel, bedrijf en meting die de groep niet kent
  const oud5 = bedrijven("Boer", 7).concat(bedrijven("Los", 1)); oud5[0].km = { wat: "OUD", lha: 100 }; oud5[1].sel.push(P("extra", 3000));
  const pad5 = path.join(__dirname, "uit", "veilig-backup-zondergroep.json");
  const schrijf5 = g => fs.writeFileSync(pad5, JSON.stringify({ app: "perceelkaart", soort: "back-up", v: 1, gemaakt: new Date().toISOString(), sleutels: {
    kaartNamen: JSON.stringify(oud5), kaartMetingen: JSON.stringify([meting("g1", "Oude naam"), meting("los", "Losse meting")]), kaartGroep: JSON.stringify(g) } }));
  const zetTerug = async () => {
    await jan.p.click("#bInst"); await jan.p.setInputFiles("#backupBestand", pad5); await jan.p.waitForTimeout(300);
    const wat = await jan.p.textContent("#backupWat");
    await jan.p.click("#bBackupJa"); await jan.p.waitForTimeout(200);
    await Promise.all([jan.p.waitForNavigation(), jan.p.click("#bBackupJa")]); await jan.p.waitForTimeout(3500);
    return wat;
  };
  const lees = k => jan.p.evaluate(x => JSON.parse(Opslag.getItem(x) || "null"), k);
  schrijf5({ aan: false, naam: "", code: "", apparaat: "ander-id" });
  // Eerst zonder verbinding met de groep: de voorrang moet blijven staan tot het bijwerken echt lukt
  await jan.ctx.route("https://script.google.com/**", r => r.abort());
  const wat5 = await zetTerug();
  ok(/je blijft gewoon in de groep/.test(wat5), "vooraf gemeld dat je in de groep blijft");
  const g5 = await lees("kaartGroep");
  ok(g5.aan && g5.naam === "Jan" && g5.code === "testcode" && g5.apparaat === "app-jan", "nog in de groep, met hetzelfde apparaat-id");
  ok((await namenVan(jan.p)).length === 8 && (await lees("kaartGroepBasis")).groepWint === true, "groep niet bereikbaar: back-up staat erin, voorrang voor de groep onthouden");
  await jan.ctx.unroute("https://script.google.com/**"); await herlaad(jan.p); await bijwerken(jan.p);
  const n5 = await lees("kaartNamen"), b5 = naam => n5.find(n => n.naam === naam) || {};
  ok(inGroep().length === 9 && !inGroep().includes("naam:los 1"), "groep heeft nog precies dezelfde 9 bedrijven");
  ok(/NIEUW/.test(rij("naam:boer 1")) && (b5("Boer 1").km || {}).wat === "NIEUW", "nieuwere bemesting uit de groep wint, in de groep en hier");
  ok(!/extra/.test(rij("naam:boer 2")) && !JSON.stringify(b5("Boer 2")).includes("extra"), "oud perceel gaat niet terug naar de groep");
  ok(n5.length === 10 && b5("Los 1").lokaal === true, "alles uit de groep staat hier, het onbekende bedrijf staat er als niet gedeeld bij");
  const m5 = await lees("kaartMetingen");
  ok(/Nieuwe naam/.test(rij("meting:g1")) && m5.find(m => m.id === "g1").naam === "Nieuwe naam" && m5.some(m => m.id === "los"), "meting: groep wint, losse meting blijft bestaan");
  ok(!(await lees("kaartGroepBasis")).groepWint, "voorrang geldt maar één keer");
  // Daarna gaat een eigen wijziging gewoon weer naar de groep
  await jan.p.evaluate(async () => { const l = JSON.parse(Opslag.getItem("kaartNamen")); l.find(n => n.naam === "Boer 1").km = { wat: "DAARNA", lha: 300 }; Opslag.setItem("kaartNamen", JSON.stringify(l)); await Opslag.bewaard(); });
  await herlaad(jan.p); await bijwerken(jan.p);
  ok(/DAARNA/.test(rij("naam:boer 1")), "daarna gaat een eigen wijziging weer naar de groep");
  // Zit er wel een groep in de back-up, dan komt die er gewoon in (zoals altijd)
  schrijf5({ aan: true, naam: "Kees", code: "testcode", apparaat: "app-kees" });
  const wat6 = await zetTerug(), g6 = await lees("kaartGroep");
  ok(/groep \(als Kees\)/.test(wat6) && !/je blijft gewoon/.test(wat6) && g6.naam === "Kees" && g6.apparaat === "app-kees", "back-up met groep: groepsinstelling uit de back-up");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
