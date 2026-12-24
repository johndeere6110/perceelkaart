// Groepsbeheer van begin tot eind: app (twee telefoons) + beheer.html, tegen het echte groepsscript (in Node nagebootst)
const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const GB = process.env.GROEPSBEHEER || require("path").join(__dirname, "..", "..", "groepsbeheer"); // repo johndeere6110/groepsbeheer ernaast
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
const { maak } = require("./groep-harness.js");
const Perceel = require(path.join(ROOT, "perceel.js"));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const lon0 = 5.2, lat0 = 52.68, f = lat0 * Math.PI / 180, ky = 111132.92 - 559.82 * Math.cos(2 * f), kx = 111412.84 * Math.cos(f);
const ll = (x, y) => [lon0 + x / kx, lat0 + y / ky];
const poly = pts => ({ type: "Polygon", coordinates: [pts.map(([x, y]) => ll(x, y)).concat([ll(...pts[0])])] });
const P = (key, x) => { const geometry = poly([[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]]); return { key, gewas: "Gras", jaar: 2026, status: "", ha: Perceel.oppervlakteHa(geometry), bron: "online", ref: false, geometry, oever: {}, alt: { geen: true } }; };
const G = maak({ props: { GROEPSCODE: "testcode", BEHEERCODE: "beheer-123456" } });
const G2 = maak({ props: { GROEPSCODE: "zaai", BEHEERCODE: "zaai-beheer-1", OVERGANG_TOT: "1" } });
G2.get({ code: "zaai", apparaat: "zaai-telefoon-1", naam: "Bert", toestel: "Android 13" }); // wacht bij de Zaaihulp
const UA_ANDROID = "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
async function ctxMet(browser, init, ua) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 420, height: 900 } }, ua ? { userAgent: ua } : {}));
  await ctx.route("**/*", async r => {
    const u = r.request().url();
    if (u.startsWith("https://app/groepsbeheer/")) { const p = path.join(GB, new URL(u).pathname.replace("/groepsbeheer/", "/") .replace(/\/$/, "/index.html")); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.startsWith("https://script.google.com/")) {
      const S = u.includes("AKfycbx0N4BV6Uc") ? G2 : G; // Zaaihulp-script (nagebootst met hetzelfde script) of de Perceelkaart
      const out = r.request().method() === "POST" ? S.post(JSON.parse(r.request().postData())) : S.get(Object.fromEntries(new URL(u).searchParams));
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(out) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  if (init) await ctx.addInitScript(init.f, init.d);
  return ctx;
}
const zet = d => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1);
  localStorage.setItem("kaartGroep", JSON.stringify(d.groep)); localStorage.setItem("kaartNamen", JSON.stringify(d.namen)); };
(async () => {
  const browser = await chromium.launch();
  // Piet: zat al in de groep (staat in blad data)
  const pc = await ctxMet(browser, { f: zet, d: { groep: { aan: true, naam: "Piet", code: "testcode", apparaat: "app-piet" }, namen: [{ naam: "Jansen", ts: 1, sel: [P("j1", 0)] }] } });
  const piet = await pc.newPage(); piet.on("pageerror", e => { console.log("PAGEERROR piet", e.message); fails++; });
  await piet.goto("https://app/index.html"); await piet.waitForTimeout(3500);
  ok(G.blad("data").some(r => r[0] === "naam:jansen" && r[4] === "app-piet"), "Piet: Jansen staat in de groep");
  ok(G.blad("apparaten").some(r => r[0] === "app-piet" && r[3] === "toegestaan"), "Piet: toegestaan (overgang)");
  G.post({ beheer: "beheer-123456", actie: "overgangStop" });
  // Marco: nieuwe telefoon met een eigen bedrijf
  const mc = await ctxMet(browser, { f: zet, d: { groep: { aan: true, naam: "Marco", code: "testcode", apparaat: "app-marco" }, namen: [{ naam: "Marco Boer", ts: 2, sel: [P("m1", 300)] }] } }, UA_ANDROID);
  const marco = await mc.newPage(); marco.on("pageerror", e => { console.log("PAGEERROR marco", e.message); fails++; });
  await marco.goto("https://app/index.html"); await marco.waitForTimeout(3500);
  const status = async () => { await marco.click("#bInst").catch(() => {}); await marco.waitForTimeout(150); const t = await marco.textContent("#grStatus"); await marco.click("#bInst").catch(() => {}); return t; };
  const bijwerken = async () => { await marco.click("#bInst"); await marco.click("#grSync"); await marco.waitForTimeout(2500); const t = await marco.textContent("#grStatus"); await marco.click("#bInst"); return t; };
  let st = await status(); console.log("   Marco: " + st);
  ok(/Wacht op goedkeuring van de beheerder/.test(st), "Marco: wacht op goedkeuring");
  ok(!G.blad("data").some(r => r[0] === "naam:marco boer"), "Marco: zijn bedrijf staat NIET in de groep");
  const marcoNamen = () => marco.evaluate(() => JSON.parse(Opslag.getItem("kaartNamen") || "[]").map(n => n.naam).sort().join(","));
  ok(await marcoNamen() === "Marco Boer", "Marco: krijgt niks van de groep (geen Jansen)");
  ok(G.blad("apparaten").some(r => r[0] === "app-marco" && r[1] === "Marco" && r[3] === "wacht" && /^Android 14/.test(r[2])), "blad apparaten: Marco (Android 14) op wacht");
  ok(G.mails.some(m => /Marco \(Android 14\): wacht op jouw goedkeuring/.test(m[2])), "mail naar de beheerder");
  // Beheerapp
  const bc = await ctxMet(browser, null);
  const beh = await bc.newPage(); beh.on("pageerror", e => { console.log("PAGEERROR beheer", e.message); fails++; });
  await beh.goto("https://app/groepsbeheer/"); await beh.waitForTimeout(500);
  await beh.fill("#code", "verkeerd"); await beh.click("#bInlog"); await beh.waitForTimeout(800);
  ok(await beh.isVisible("#inlog") && /klopt niet/.test(await beh.textContent("#inlogHint")), "beheer: verkeerde code geweigerd");
  await beh.fill("#code", "beheer-123456"); await beh.click("#bInlog"); await beh.waitForTimeout(1000);
  ok(await beh.isVisible("#beheer") && await beh.textContent("#wachtTel") === "1" && /Marco/.test(await beh.textContent("#wachtLijst")) && /Android 14/.test(await beh.textContent("#wachtLijst")), "beheer: Marco wacht (met toestel)");
  ok(/Piet/.test(await beh.textContent("#okLijst")), "beheer: Piet bij toegestaan");
  await beh.screenshot({ path: path.join(__dirname, "uit", "groepsbeheer.png"), fullPage: true });
  // Alleen kijken
  await beh.click("#bKijken"); await beh.waitForTimeout(600);
  ok(await beh.getAttribute("#bKijken", "aria-pressed") === "true", "beheer: Alleen kijken aan");
  st = await bijwerken(); console.log("   Marco: " + st);
  ok(/Alleen kijken/.test(st) && await marcoNamen() === "Jansen,Marco Boer", "Marco: ziet nu Jansen (alleen kijken), eigen bedrijf blijft");
  ok(!G.blad("data").some(r => r[0] === "naam:marco boer"), "alleen kijken: Marco Boer gaat NIET naar de groep");
  st = await bijwerken();
  ok(await marcoNamen() === "Jansen,Marco Boer" && !G.blad("data").some(r => r[0] === "naam:marco boer"), "nog een keer bijwerken: Marco Boer blijft op zijn telefoon (niet teruggedraaid)");
  // Toestaan
  await beh.click("#wachtLijst .btn:has-text('Toestaan')"); await beh.waitForTimeout(600);
  ok(/Marco/.test(await beh.textContent("#okLijst")) && await beh.isHidden("#wachtBox"), "beheer: Marco toegestaan");
  st = await bijwerken(); console.log("   Marco: " + st);
  ok(!G.blad("data").some(r => r[0] === "naam:marco boer") && !/Alleen kijken|Wacht/.test(st), "na toestaan: Marco Boer gaat niet vanzelf mee (eigen bedrijf, niet gedeeld)");
  await marco.click("#tabNamen"); await marco.waitForTimeout(300);
  await marco.click("#nietGedeeld .btn:has-text('Delen met de groep')"); await marco.waitForTimeout(200);
  st = await bijwerken();
  ok(G.blad("data").some(r => r[0] === "naam:marco boer" && r[4] === "app-marco"), "Delen met de groep: Marco Boer staat nu in de groep");
  // Blokkeren
  await beh.click("#okLijst li:has-text('Marco') .btn:has-text('Blokkeren')"); await beh.waitForTimeout(600);
  ok(/Marco/.test(await beh.textContent("#blokLijst")), "beheer: Marco geblokkeerd");
  st = await bijwerken(); console.log("   Marco: " + st);
  ok(/mag niet \(meer\) meedoen/.test(st) && await marcoNamen() === "Jansen,Marco Boer", "geblokkeerd: melding, niks weggehaald op zijn telefoon");
  // Piet merkt niks
  await piet.click("#bInst"); await piet.click("#grSync"); await piet.waitForTimeout(2500);
  ok(!/Wacht|mag niet/.test(await piet.textContent("#grStatus")), "Piet: werkt gewoon door");
  // Groep van een andere app erbij (Zaaihulp): URL staat al klaar, verkeerde code eerst
  await beh.click("#bErbij"); await beh.waitForTimeout(100);
  ok(await beh.inputValue("#gUrl") === "https://script.google.com/macros/s/AKfycbx0N4BV6UcKsnUqgFrGwS0X7AkFvKrcyQx196mhByMCRrxgnU3SxRy_fhlpk_fRa6G3/exec", "+ Groep: Zaaihulp-URL staat al ingevuld");
  await beh.fill("#gCode", "fout-fout"); await beh.click("#bErbijOk"); await beh.waitForTimeout(600);
  ok(/klopt niet/.test(await beh.textContent("#erbijHint")) && (await beh.$$("#groepen .btn")).length === 2, "verkeerde beheercode: niet toegevoegd");
  await beh.fill("#gCode", "zaai-beheer-1"); await beh.click("#bErbijOk"); await beh.waitForTimeout(800);
  const tabs = await beh.$$eval("#groepen .btn", b => b.map(x => x.textContent));
  console.log("   tabbladen: " + tabs.join(" | "));
  ok(tabs.length === 3 && /^Zaaihulp1$/.test(tabs[1]) && /Bert/.test(await beh.textContent("#wachtLijst")) && await beh.isVisible("#pushBox") && await beh.isHidden("#pushUitleg"), "Zaaihulp erbij: eigen tabblad met teller, Bert wacht, eigen meldingenblok");
  await beh.click("#wachtLijst .btn:has-text('Toestaan')"); await beh.waitForTimeout(600);
  ok(G2.blad("apparaten").some(r => r[0] === "zaai-telefoon-1" && r[3] === "toegestaan") && /^Zaaihulp$/.test((await beh.$$eval("#groepen .btn", b => b.map(x => x.textContent)))[1]), "Bert toegestaan in het Zaaihulp-script, teller weg");
  await beh.click("#groepen .btn:has-text('Perceelkaart')"); await beh.waitForTimeout(600);
  ok(await beh.isVisible("#pushBox") && /Marco/.test(await beh.textContent("#blokLijst")), "terug naar Perceelkaart: eigen lijst en meldingen");
  // Uit een melding: ?app=Zaaihulp opent dat tabblad
  await beh.goto("https://app/groepsbeheer/?app=Zaaihulp"); await beh.waitForTimeout(1500);
  ok(await beh.getAttribute("#groepen .btn:has-text('Zaaihulp')", "aria-pressed") === "true", "?app=Zaaihulp (uit de melding) opent de Zaaihulp");
  // Oude opslag (alleen {code}) wordt vanzelf de Perceelkaart-groep
  const oud = await ctxMet(browser, { f: () => localStorage.setItem("pkBeheer", JSON.stringify({ code: "beheer-123456" })), d: null });
  const p2 = await oud.newPage(); await p2.goto("https://app/groepsbeheer/"); await p2.waitForTimeout(1200);
  ok(await p2.isVisible("#beheer") && /Piet/.test(await p2.textContent("#okLijst")), "oude opslag {code}: meteen ingelogd bij de Perceelkaart");
  // Beheercode vergeten
  await beh.click("#bUit"); await beh.click("#bUit"); await beh.waitForTimeout(200);
  ok(await beh.isVisible("#inlog") && !((await beh.evaluate(() => localStorage.getItem("pkBeheer") || "")).includes("beheer-123456")), "beheer: code vergeten op deze telefoon");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
