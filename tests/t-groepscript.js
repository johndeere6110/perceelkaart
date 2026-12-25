// Test van groep/apps-script.gs: toegang per telefoon, overgang, beheer, berichten, push (VAPID-handtekening echt controleren)
const crypto = require("crypto");
const { maak } = require("./groep-harness.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const DAG = 86400000;

// 1. Bestaande groep: twee telefoons in blad data, nog geen blad apparaten
const g = maak({ props: { GROEPSCODE: "Test1", BEHEERCODE: "beheer-geheim-1" } });
g.ctx.SpreadsheetApp.getActiveSpreadsheet().insertSheet("data").appendRow(["id", "soort", "omschrijving", "van", "apparaat", "bijgewerkt", "weg", "data"]);
g.sheets.data.appendRow(["naam:jan", "naam", "Jan · 2 percelen", "Piet", "app-piet", new Date(Date.now() - 5 * DAG), "", "{}"]);
g.sheets.data.appendRow(["naam:kees", "naam", "Kees", "Klaas", "app-klaas", new Date(), "", "{}"]);

let a = g.get({ code: "fout" }); ok(!a.ok && a.fout === "code", "verkeerde groepscode: geweigerd");
a = g.get({ code: "Test1", apparaat: "app-piet", naam: "Piet", toestel: "Android 14 · SM-S911B" });
ok(a.ok && a.rijen.length === 2 && !a.alleenKijken, "bestaande telefoon (Piet) haalt gewoon op");
const app = () => g.blad("apparaten");
ok(app().length === 3 && app()[1][3] === "toegestaan" && app()[2][3] === "toegestaan" && app()[1][6] === "was al lid", "blad apparaten gemaakt met wie er al meedeed (toegestaan)");
ok(+g.props.OVERGANG_TOT > Date.now() + 13 * DAG, "overgangstijd van 14 dagen gezet");
ok(app()[1][2] === "Android 14 · SM-S911B", "toestel bijgewerkt bij Piet");
// Lezer die nooit schreef: komt in de overgang vanzelf op toegestaan, beheerder krijgt bericht + mail
a = g.get({ code: "Test1", apparaat: "app-lezer", naam: "Lezer", toestel: "iPhone · iOS 18" });
ok(a.ok && app().some(r => r[0] === "app-lezer" && r[3] === "toegestaan"), "overgang: onbekende telefoon vanzelf toegestaan");
ok(g.mails.length === 1 && /Lezer \(iPhone · iOS 18\): vanzelf toegestaan/.test(g.mails[0][2]) && g.mails[0][0] === "eigenaar@voorbeeld.nl", "mail naar de eigenaar bij een nieuwe telefoon");
// Oude app-versie zonder apparaat-id: tijdens de overgang doorlaten
ok(g.get({ code: "Test1" }).ok, "oude app zonder apparaat-id: tijdens de overgang doorgelaten");

// 2. Overgang voorbij: nieuwe telefoon wacht
let b = g.post({ beheer: "beheer-geheim-1", actie: "overgangStop" });
ok(b.ok && b.overgangTot < Date.now(), "beheer: overgang gestopt");
a = g.get({ code: "Test1", apparaat: "app-nieuw", naam: "Nieuwe", toestel: "Android 13" });
ok(!a.ok && a.fout === "wacht" && !a.rijen, "nieuwe telefoon: wacht, krijgt GEEN gegevens");
ok(app().some(r => r[0] === "app-nieuw" && r[3] === "wacht"), "staat op wacht in blad apparaten");
ok(g.mails.length === 2 && /wacht op jouw goedkeuring/.test(g.mails[1][2]), "mail: wacht op jouw goedkeuring");
let p = g.post({ code: "Test1", apparaat: "app-nieuw", naam: "Nieuwe", rijen: [{ id: "naam:x", soort: "naam", data: {} }] });
ok(!p.ok && p.fout === "wacht" && !g.sheets.data.rows.some(r => r[0] === "naam:x"), "wacht: schrijven geweigerd, niks in de sheet");
ok(!g.get({ code: "Test1" }).ok, "oude app zonder apparaat-id: na de overgang niet meer");
// Alleen kijken
b = g.post({ beheer: "beheer-geheim-1", actie: "instelling", nieuw: "kijken" });
ok(b.ok && b.nieuw === "kijken", "beheer: nieuwe telefoons alleen kijken");
a = g.get({ code: "Test1", apparaat: "app-nieuw", naam: "Nieuwe" });
ok(a.ok && a.alleenKijken && a.rijen.length === 2, "kijken: ophalen mag (alleenKijken)");
p = g.post({ code: "Test1", apparaat: "app-nieuw", naam: "Nieuwe", rijen: [{ id: "naam:x", soort: "naam", data: {} }] });
ok(!p.ok && p.fout === "kijken" && !g.sheets.data.rows.some(r => r[0] === "naam:x"), "kijken: schrijven geweigerd");
// Apparaat-id's van anderen gaan nooit mee (anders kan een geblokkeerde telefoon zich voordoen als een ander)
[["kijken", a], ["toegestaan", g.get({ code: "Test1", apparaat: "app-piet", naam: "Piet" })], ["zonder id geweigerd", g.get({ code: "Test1" })]].forEach(([wie, x]) =>
  ok(!/app-|"apparaat"/.test(JSON.stringify(x)), "geen apparaat-id's in het antwoord (" + wie + ")"));
// Toestaan
b = g.post({ beheer: "beheer-geheim-1", actie: "zet", apparaat: "app-nieuw", status: "toegestaan" });
ok(b.ok && b.apparaten.find(x => x.apparaat === "app-nieuw").status === "toegestaan", "beheer: toegestaan");
p = g.post({ code: "Test1", apparaat: "app-nieuw", naam: "Nieuwe", rijen: [{ id: "naam:x", soort: "naam", van: "Nieuwe", apparaat: "app-nieuw", data: {} }] });
ok(p.ok && g.sheets.data.rows.some(r => r[0] === "naam:x"), "na toestaan: schrijven lukt");
// Blokkeren
g.post({ beheer: "beheer-geheim-1", actie: "zet", apparaat: "app-nieuw", status: "geblokkeerd" });
ok(g.get({ code: "Test1", apparaat: "app-nieuw" }).fout === "geblokkeerd" && g.post({ code: "Test1", apparaat: "app-nieuw", rijen: [] }).fout === "geblokkeerd", "geblokkeerd: niks meer, ook niet kijken");
// Met de hand in de sheet (hoofdletters/spaties) werkt ook
app().find(r => r[0] === "app-nieuw")[3] = " Toegestaan ";
ok(g.get({ code: "Test1", apparaat: "app-nieuw" }).ok, "status met de hand in de sheet (Toegestaan) telt");
// Beheerlijst
b = g.post({ beheer: "beheer-geheim-1" });
const pietR = b.apparaten.find(x => x.apparaat === "app-piet");
ok(b.ok && b.apparaten.length === 4 && pietR.namen === 1 && pietR.naam === "Piet" && b.vapid && b.vapid.length > 80, "beheerlijst: 4 telefoons, aantal namen per telefoon, VAPID-sleutel");
ok(!g.post({ beheer: "fout" }).ok && g.post({ beheer: "fout" }).fout === "beheercode", "verkeerde beheercode: geweigerd");
const g2 = maak({ props: { GROEPSCODE: "Test1", BEHEERCODE: "Test1" } });
ok(g2.post({ beheer: "Test1" }).fout === "beheercode", "beheercode gelijk aan groepscode: geweigerd");
ok(maak({ props: { GROEPSCODE: "Test1" } }).post({ beheer: "x" }).fout === "geenbeheercode", "geen BEHEERCODE ingesteld: duidelijke fout");
// Mail uit
g.post({ beheer: "beheer-geheim-1", actie: "instelling", mail: "nee" });
const nm = g.mails.length; g.get({ code: "Test1", apparaat: "app-nog-een", naam: "X" });
ok(g.mails.length === nm, "mail uit: geen mail meer");

// 3. Push: abonneren, bericht, lege push met geldige VAPID-handtekening
b = g.post({ beheer: "beheer-geheim-1", actie: "abonnement", abonnement: { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "x", auth: "y" } }, endpoint: "https://fcm.googleapis.com/fcm/send/abc" });
ok(b.ok && b.aangemeld && g.blad("beheer").length === 2, "beheer: abonnement bewaard, aangemeld");
g.pushes.length = 0;
g.get({ code: "Test1", apparaat: "app-weer-nieuw", naam: "Marco", toestel: "Android 15" });
ok(g.pushes.length === 1 && g.pushes[0].url === "https://fcm.googleapis.com/fcm/send/abc" && g.pushes[0].payload === "", "nieuwe telefoon: lege push naar de beheerder");
const auth = g.pushes[0].headers.Authorization, m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(auth);
const pub = Buffer.from(m[4], "base64url"), sig = Buffer.from(m[3], "base64url");
const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33, 65).toString("base64url") }, format: "jwk" });
const geldig = crypto.verify("sha256", Buffer.from(m[1] + "." + m[2]), { key, dsaEncoding: "ieee-p1363" }, sig);
const inh = JSON.parse(Buffer.from(m[2], "base64url"));
ok(geldig && inh.aud === "https://fcm.googleapis.com" && inh.sub === "https://johndeere6110.github.io/perceelkaart/", "VAPID-handtekening klopt (ES256), aud en sub goed");
const ber = g.get({ beheer: "beheer-geheim-1", berichten: "0" });
ok(ber.ok && ber.berichten.some(x => /Marco \(Android 15\): mag alleen kijken/.test(x.tekst)), "berichten voor de melding op te halen (Marco mag alleen kijken)");
ok(!g.get({ beheer: "fout", berichten: "0" }).ok, "berichten alleen met de beheercode");
// Weg-abonnement (410) wordt opgeruimd
const g3 = maak({ props: { GROEPSCODE: "Test1", BEHEERCODE: "beheer-geheim-1" }, pushCode: 410 });
g3.post({ beheer: "beheer-geheim-1", actie: "abonnement", abonnement: { endpoint: "https://fcm.googleapis.com/fcm/send/oud" } });
g3.post({ beheer: "beheer-geheim-1", actie: "test" });
ok(g3.blad("beheer").length === 1, "abonnement dat niet meer bestaat (410) wordt opgeruimd");
// 4. Oude actie "melding" (voor scripts van andere apps die nog niet zijn bijgewerkt)
const g4 = maak({ props: { GROEPSCODE: "Test1", BEHEERCODE: "beheer-geheim-1" } });
g4.post({ beheer: "beheer-geheim-1", actie: "abonnement", abonnement: { endpoint: "https://fcm.googleapis.com/fcm/send/xyz" } });
g4.pushes.length = 0;
let mp = g4.post({ beheer: "beheer-geheim-1", actie: "melding", app: "Zaaihulp", titel: "nieuwe telefoon", tekst: "Bert (Android 13): wacht op jouw goedkeuring.", mail: true });
const mb = g4.get({ beheer: "beheer-geheim-1", berichten: "0" }).berichten.slice(-1)[0];
ok(mp.ok && g4.pushes.length === 1 && mb.titel === "Zaaihulp: nieuwe telefoon" && mb.app === "Zaaihulp" && g4.mails.some(m => /^Zaaihulp: nieuwe telefoon$/.test(m[1])), "meldpunt: seintje van de Zaaihulp → push, bericht met app, mail");
ok(!g4.post({ beheer: "fout", actie: "melding", app: "X", titel: "y" }).ok && g4.pushes.length === 1, "meldpunt: zonder goede beheercode niks");
// 5. Slot op de beheercode
const g5 = maak({ props: { GROEPSCODE: "Test1", BEHEERCODE: "beheer-geheim-1" } });
for (let i = 0; i < 9; i++) g5.post({ beheer: "raad-" + i });
ok(g5.post({ beheer: "beheer-geheim-1" }).ok, "9 keer fout: goede code werkt nog");
let s5 = g5.post({ beheer: "raad-10" });
ok(!s5.ok && s5.fout === "dicht" && s5.tot > Date.now() + 3500000, "10e keer fout binnen het uur: beheer dicht (een uur)");
ok(g5.post({ beheer: "beheer-geheim-1" }).fout === "dicht" && g5.get({ beheer: "beheer-geheim-1", berichten: "0" }).fout === "dicht", "dicht: ook de goede code (POST en GET) geweigerd");
ok(g5.mails.some(m => /beheer een uur dicht/.test(m[1])), "mail naar de eigenaar: beheer dicht");
ok(g5.get({ code: "Test1", apparaat: "x1", naam: "X" }).ok, "de app zelf (groepscode) werkt gewoon door");
g5.props.BEHEER_DICHT_TOT = String(Date.now() - 1);
ok(g5.post({ beheer: "beheer-geheim-1" }).ok, "na het uur: weer open");
const g6 = maak({ props: { GROEPSCODE: "Test1", BEHEERCODE: "beheer-geheim-1" } });
for (let i = 0; i < 9; i++) g6.post({ beheer: "fout" });
g6.props.BEHEER_FOUT = JSON.stringify({ t0: Date.now() - 3700000, n: 9 });
ok(g6.post({ beheer: "fout" }).fout === "beheercode", "fouten van meer dan een uur geleden tellen niet mee");
console.log(fails ? fails + " FOUT" : "alles goed");
