/**
 * Perceelkaart – namen delen met de groep via een Google Sheet.
 * Plak dit in de sheet via Uitbreidingen (of Extensies) > Apps Script (vervang wat er staat) en volg groep/HANDLEIDING.md.
 * Het script kan alleen bij deze ene sheet (zie @OnlyCurrentDoc), niet bij de rest van het account.
 *
 * Blad "data", één regel per naam (bv. een boer met zijn percelen):
 *   id | soort | omschrijving | van | apparaat | bijgewerkt | weg | data
 *   van = wie hem het laatst aanpaste, data = percelen, kavels, AB-keuzes, oevers en kunstmest (voor de app)
 * Moet een naam bij iedereen weg? Zet in kolom "weg" iets (bv. "ja"): dan verdwijnt hij bij het volgende bijwerken.
 *
 * Blad "namen": overzicht om te lezen (naam, percelen, kunstmest, gedaan), wordt na elke keer bijwerken opnieuw gemaakt.
 * Eerste keer meteen zien: kies hierboven de functie overzichtNu en klik op Uitvoeren.
 *
 * Blad "apparaten": elke telefoon (app-installatie) die met de groep praat, met status toegestaan / wacht / geblokkeerd.
 *   Nieuwe telefoons komen op "wacht" en krijgen niks (of alleen kijken, zie beheer) tot de beheerder ze toestaat.
 *   Beheer via de pagina beheer.html van de app (met de BEHEERCODE uit de scripteigenschappen), of hier met de hand
 *   in de kolom status. Blad "beheer": de telefoons van de beheerder die een pushmelding krijgen.
 * Elke app stuurt zijn eigen meldingen vanuit zijn eigen script (zie groep/BEHEER-AFSPRAAK.md). Dit script is dus geen
 *   meldpunt meer. De actie "melding" (POST {beheer, actie: "melding", app, titel, tekst, mail}) blijft voorlopig staan:
 *   scripts van andere apps die nog niet zijn bijgewerkt gebruiken hem nog.
 * Slot: na 10 verkeerde beheercodes binnen een uur is het beheer een uur dicht (fout "dicht", met tot) en komt er een mail.
 *
 * @OnlyCurrentDoc
 */
const BLAD = 'data';
const KOP = ['id', 'soort', 'omschrijving', 'van', 'apparaat', 'bijgewerkt', 'weg', 'data'];
const APPBLAD = 'apparaten';
const APPKOP = ['apparaat', 'naam', 'toestel', 'status', 'eerst gezien', 'laatst gezien', 'opmerking'];
const BEHBLAD = 'beheer';
const BEHKOP = ['endpoint', 'p256dh', 'auth', 'sinds', 'laatste push'];
const SITE_URL = 'https://johndeere6110.github.io/perceelkaart/';
const BEHEER_URL = 'https://johndeere6110.github.io/groepsbeheer/'; // de beheerapp (eigen adres, los van de Perceelkaart-app)
const DAG = 86400000;
const OVERGANG_DAGEN = 14; // na het overstappen: zolang worden onbekende telefoons vanzelf toegestaan (wie al meedeed)
const STATUSSEN = ['toegestaan', 'wacht', 'geblokkeerd'];

function blad_(naam, kop) {
  naam = naam || BLAD; kop = kop || KOP;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(naam);
  if (!sh) { sh = ss.insertSheet(naam); sh.appendRow(kop); sh.setFrozenRows(1); }
  return sh;
}
function props_() { return PropertiesService.getScriptProperties(); }
function codeOk_(c) {
  const g = props_().getProperty('GROEPSCODE');
  return !!g && String(c || '').trim() === g.trim();
}
function beheerOk_(c) {
  const b = props_().getProperty('BEHEERCODE'), g = props_().getProperty('GROEPSCODE');
  return !!b && b.trim().length >= 6 && String(c || '').trim() === b.trim() && (!g || b.trim() !== g.trim());
}
// Slot op de beheercode: na SLOT_POGINGEN verkeerde codes binnen een uur gaat het beheer SLOT_UUR uur dicht (ook met de
// goede code) en krijgt de eigenaar een mail. Zo is raden kansloos. Telt ook voor de oude actie "melding".
const SLOT_POGINGEN = 10, SLOT_UUR = 1;
function slotDicht_() { const t = Number(props_().getProperty('BEHEER_DICHT_TOT') || 0); return t > Date.now() ? t : 0; }
function beheerToegang_(c) {
  const dicht = slotDicht_();
  if (dicht) return { fout: 'dicht', tot: dicht };
  if (beheerOk_(c)) return {};
  if (!props_().getProperty('BEHEERCODE')) return { fout: 'geenbeheercode' };
  const p = props_(), nu = Date.now();
  let f = {}; try { f = JSON.parse(p.getProperty('BEHEER_FOUT') || '{}') || {}; } catch (x) {}
  if (!f.t0 || nu - f.t0 > 3600000) f = { t0: nu, n: 0 };
  f.n++;
  if (f.n >= SLOT_POGINGEN) {
    const tot = nu + SLOT_UUR * 3600000;
    p.setProperty('BEHEER_DICHT_TOT', String(tot)); p.deleteProperty('BEHEER_FOUT');
    try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Perceelkaart-groep: beheer een uur dicht',
      SLOT_POGINGEN + ' keer een verkeerde beheercode binnen een uur. Het beheer is tot ' + Utilities.formatDate(new Date(tot), 'Europe/Amsterdam', 'HH:mm') +
      ' dicht (ook met de goede code). Was jij dat niet, verander dan de BEHEERCODE in de scripteigenschappen.'); } catch (x) {}
    return { fout: 'dicht', tot: tot };
  }
  p.setProperty('BEHEER_FOUT', JSON.stringify(f));
  return { fout: 'beheercode' };
}
function antwoord_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Toegang per telefoon ----------
// Nieuwe telefoons: instelling NIEUW = "wacht" (niks tot toegestaan, standaard) of "kijken" (alleen ophalen tot toegestaan).
function nieuwStand_() { return props_().getProperty('NIEUW') === 'kijken' ? 'kijken' : 'wacht'; }
function overgangTot_() { return Number(props_().getProperty('OVERGANG_TOT') || 0); }
// Blad apparaten; de eerste keer gevuld met de telefoons die al in blad data staan (die deden al mee)
function appBlad_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(APPBLAD);
  if (sh) return sh;
  sh = blad_(APPBLAD, APPKOP);
  const v = blad_().getDataRange().getValues(), al = {}, nu = new Date();
  for (let i = 1; i < v.length; i++) {
    const id = String(v[i][4] || '').trim();
    if (!id || al[id]) continue;
    al[id] = true;
    sh.appendRow([id, String(v[i][3] || ''), '', 'toegestaan', v[i][5] instanceof Date ? v[i][5] : nu, v[i][5] instanceof Date ? v[i][5] : nu, 'was al lid']);
  }
  if (!props_().getProperty('OVERGANG_TOT')) props_().setProperty('OVERGANG_TOT', String(Date.now() + OVERGANG_DAGEN * DAG));
  return sh;
}
// Controleer (en registreer) de telefoon. Geeft { fout } (wacht / geblokkeerd / kijken) of { alleenKijken } of {}.
// Moet binnen het scriptslot draaien (schrijft in blad apparaten).
function toegang_(info, schrijven) {
  const id = String(info.apparaat || '').trim().slice(0, 60), naam = String(info.naam || '').trim().slice(0, 40), toestel = String(info.toestel || '').trim().slice(0, 60);
  const sh = appBlad_(), v = sh.getDataRange().getValues(), nu = Date.now(), overgang = nu < overgangTot_();
  let rij = 0;
  if (id) for (let i = 1; i < v.length; i++) if (String(v[i][0]) === id) { rij = i + 1; break; }
  let status;
  if (!rij) {
    // Oude app-versie zonder apparaat-id: alleen tijdens de overgang (daarna eerst de app bijwerken)
    if (!id) return overgang ? {} : { fout: 'wacht' };
    status = overgang ? 'toegestaan' : 'wacht';
    sh.appendRow([id, naam, toestel, status, new Date(nu), new Date(nu), overgang ? 'vanzelf toegestaan (overgang)' : '']);
    meldNieuw_(naam, toestel, status);
  } else {
    const r = v[rij - 1];
    status = STATUSSEN.indexOf(String(r[3]).trim().toLowerCase()) >= 0 ? String(r[3]).trim().toLowerCase() : 'wacht';
    const laatst = r[5] instanceof Date ? r[5].getTime() : 0;
    if ((naam && naam !== String(r[1])) || (toestel && toestel !== String(r[2])) || nu - laatst > 10 * 60000)
      sh.getRange(rij, 2, 1, 2).setValues([[naam || String(r[1]), toestel || String(r[2])]]), sh.getRange(rij, 6).setValue(new Date(nu));
  }
  if (status === 'toegestaan') return {};
  if (status === 'geblokkeerd') return { fout: 'geblokkeerd' };
  if (nieuwStand_() === 'kijken') return schrijven ? { fout: 'kijken' } : { alleenKijken: true };
  return { fout: 'wacht' };
}
function meldNieuw_(naam, toestel, status) {
  const wie = (naam || 'Iemand zonder naam') + (toestel ? ' (' + toestel + ')' : '');
  const wat = status === 'toegestaan' ? 'vanzelf toegestaan (overgangstijd)' : nieuwStand_() === 'kijken' ? 'mag alleen kijken tot jij hem toestaat' : 'wacht op jouw goedkeuring';
  bericht_('Perceelkaart: nieuwe telefoon', wie + ': ' + wat + '.', 'Perceelkaart');
  try { pushBeheer_(); } catch (x) { /* melding mag het bijwerken nooit tegenhouden */ }
  if (props_().getProperty('MAIL') !== 'nee') {
    try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Perceelkaart: nieuwe telefoon in de groep', wie + ': ' + wat + '.\n\nToestaan of blokkeren: ' + BEHEER_URL); } catch (x) {}
  }
}

// ---------- Ophalen ----------
// Telefoons: alle namen die niet "weg" zijn. Beheer: ?beheer=<code>&berichten=<sinds> (voor de pushmelding).
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.beheer != null) {
    const bt = beheerToegang_(p.beheer);
    if (bt.fout) return antwoord_({ ok: false, fout: bt.fout, tot: bt.tot });
    return antwoord_({ ok: true, berichten: berichtenSinds_(Number(p.berichten || 0)) });
  }
  if (!codeOk_(p.code)) return antwoord_({ ok: false, fout: 'code' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let t;
  try { t = toegang_(p, false); } finally { lock.releaseLock(); }
  if (t.fout) return antwoord_({ ok: false, fout: t.fout });
  const v = blad_().getDataRange().getValues(), rijen = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (!r[0] || String(r[6]).trim()) continue;
    // Nooit het apparaat-id (r[4]) meesturen: daarmee kan een geblokkeerde telefoon zich voordoen als een ander
    rijen.push({ id: String(r[0]), soort: String(r[1]), van: String(r[3]),
      bijgewerkt: r[5] instanceof Date ? r[5].getTime() : 0, data: String(r[7]) });
  }
  const uit = { ok: true, rijen: rijen };
  if (t.alleenKijken) uit.alleenKijken = true;
  return antwoord_(uit);
}

// Versturen: nieuwe namen erbij, bestaande bijwerken, door een telefoon weggehaalde namen op "verwijderd".
// Zette jij zelf iets in "weg", dan blijft hij weg, ook als een telefoon hem later opnieuw stuurt.
// Stuurt een telefoon een naam die op "verwijderd" stond opnieuw (iemand paste hem intussen aan), dan komt hij terug.
function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return antwoord_({ ok: false, fout: 'json' }); }
  if (b && b.beheer != null) return beheer_(b);
  if (!codeOk_(b && b.code)) return antwoord_({ ok: false, fout: 'code' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = toegang_(b, true);
    if (t.fout) return antwoord_({ ok: false, fout: t.fout });
    const sh = blad_(), v = sh.getDataRange().getValues(), waar = {};
    for (let i = 1; i < v.length; i++) if (v[i][0]) waar[String(v[i][0])] = i + 1;
    (Array.isArray(b.rijen) ? b.rijen : []).slice(0, 500).forEach(function (r) {
      if (!r || !r.id) return;
      const id = String(r.id).slice(0, 200), n = waar[id];
      const oudWeg = n ? String(v[n - 1][6]).trim() : '';
      if (r.weg) {
        if (n && !oudWeg) sh.getRange(n, 6, 1, 2).setValues([[new Date(), 'verwijderd']]);
        return;
      }
      const weg = oudWeg && oudWeg !== 'verwijderd' ? oudWeg : '';
      const rij = [id, String(r.soort || '').slice(0, 20), String(r.omschrijving || '').slice(0, 300), String(r.van || '').slice(0, 40),
        String(r.apparaat || '').slice(0, 40), new Date(), weg, JSON.stringify(r.data || {}).slice(0, 49000)];
      if (n) sh.getRange(n, 1, 1, KOP.length).setValues([rij]);
      else { sh.appendRow(rij); waar[id] = sh.getLastRow(); }
    });
    overzicht_();
  } finally { lock.releaseLock(); }
  return antwoord_({ ok: true });
}

// ---------- Beheer (beheer.html, met de BEHEERCODE) ----------
function beheer_(b) {
  const bt = beheerToegang_(b.beheer);
  if (bt.fout) return antwoord_({ ok: false, fout: bt.fout, tot: bt.tot });
  // Oud meldpunt voor de andere apps: bericht + push (+ mail), geen lijst terug. Elke app stuurt nu zijn eigen meldingen;
  // dit blijft voorlopig staan voor scripts die nog niet zijn bijgewerkt. Weghalen als ze allemaal om zijn.
  if (b.actie === 'melding') {
    const app = String(b.app || '').trim().slice(0, 30), titel = String(b.titel || 'Melding').slice(0, 80), tekst = String(b.tekst || '').slice(0, 300);
    bericht_((app ? app + ': ' : '') + titel, tekst, app);
    try { pushBeheer_(); } catch (x) {}
    if (b.mail && props_().getProperty('MAIL') !== 'nee') {
      try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), (app || 'Groep') + ': ' + titel, tekst + '\n\nBeheer: ' + BEHEER_URL); } catch (x) {}
    }
    return antwoord_({ ok: true });
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = appBlad_(), actie = String(b.actie || 'lijst');
    if (actie === 'zet' || actie === 'weg') {
      const v = sh.getDataRange().getValues(), id = String(b.apparaat || '');
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === id) {
        if (actie === 'weg') sh.deleteRow(i + 1);
        else if (STATUSSEN.indexOf(b.status) >= 0) sh.getRange(i + 1, 4).setValue(b.status);
      }
    } else if (actie === 'instelling') {
      if (b.nieuw === 'wacht' || b.nieuw === 'kijken') props_().setProperty('NIEUW', b.nieuw);
      if (b.mail === 'ja' || b.mail === 'nee') props_().setProperty('MAIL', b.mail);
    } else if (actie === 'overgangStop') {
      props_().setProperty('OVERGANG_TOT', String(Date.now() - 1));
    } else if (actie === 'abonnement') {
      const a = b.abonnement || {}, k = a.keys || {};
      if (!/^https:\/\//.test(String(a.endpoint || ''))) return antwoord_({ ok: false, fout: 'abonnement' });
      const bs = blad_(BEHBLAD, BEHKOP), v = bs.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === a.endpoint) bs.deleteRow(i + 1);
      bs.appendRow([String(a.endpoint), String(k.p256dh || ''), String(k.auth || ''), new Date(), '']);
    } else if (actie === 'afmelden') {
      const bs = blad_(BEHBLAD, BEHKOP), v = bs.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === String(b.endpoint || '')) bs.deleteRow(i + 1);
    } else if (actie === 'test') {
      bericht_('Testmelding', 'De meldingen van het groepsbeheer werken.', '');
      pushBeheer_();
    }
    // Altijd de lijst terug
    const v = sh.getDataRange().getValues(), d = blad_().getDataRange().getValues(), aantal = {}, apparaten = [];
    for (let i = 1; i < d.length; i++) if (d[i][0] && !String(d[i][6]).trim()) { const a = String(d[i][4]); aantal[a] = (aantal[a] || 0) + 1; }
    for (let i = 1; i < v.length; i++) {
      const r = v[i]; if (!r[0]) continue;
      apparaten.push({ apparaat: String(r[0]), naam: String(r[1]), toestel: String(r[2]), status: STATUSSEN.indexOf(String(r[3]).trim().toLowerCase()) >= 0 ? String(r[3]).trim().toLowerCase() : 'wacht',
        eerst: r[4] instanceof Date ? r[4].getTime() : 0, laatst: r[5] instanceof Date ? r[5].getTime() : 0, opmerking: String(r[6] || ''), namen: aantal[String(r[0])] || 0 });
    }
    const bs = blad_(BEHBLAD, BEHKOP).getDataRange().getValues();
    const aangemeld = !!b.endpoint && bs.some(function (r, i) { return i > 0 && String(r[0]) === String(b.endpoint); });
    return antwoord_({ ok: true, apparaten: apparaten, nieuw: nieuwStand_(), mail: props_().getProperty('MAIL') !== 'nee',
      overgangTot: overgangTot_(), nu: Date.now(), vapid: vapid_().pub, aangemeld: aangemeld });
  } finally { lock.releaseLock(); }
}
// Berichten voor de pushmelding (de push zelf is leeg; de beheerapp haalt de tekst hier op). Laatste 20, max. 7 dagen.
function bericht_(titel, tekst, app) {
  const p = props_(), nu = Date.now();
  let l = []; try { l = JSON.parse(p.getProperty('BERICHTEN') || '[]'); } catch (x) {}
  l.push({ id: 'b' + nu + Math.floor(Math.random() * 1000), t: nu, titel: titel, tekst: tekst, app: app || '' });
  p.setProperty('BERICHTEN', JSON.stringify(l.filter(function (x) { return nu - x.t < 7 * DAG; }).slice(-20)));
}
function berichtenSinds_(sinds) {
  let l = []; try { l = JSON.parse(props_().getProperty('BERICHTEN') || '[]'); } catch (x) {}
  return l.filter(function (b) { return b.t > sinds; });
}

// ---------- Overzicht: blad "namen" ----------
function overzicht_() {
  try {
    const v = blad_().getDataRange().getValues(), rijen = [];
    for (let i = 1; i < v.length; i++) {
      const r = v[i];
      if (!r[0] || String(r[6]).trim() || String(r[1]) !== 'naam') continue;
      rijen.push([String(r[2]).split(' · ')[0], String(r[2]).split(' · ').slice(1).join(' · '), String(r[3]), r[5]]);
    }
    rijen.sort(function (a, b) { return a[0].localeCompare(b[0]); });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName('namen');
    if (!sh) { sh = ss.insertSheet('namen'); sh.setFrozenRows(1); sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 520); sh.setColumnWidth(3, 120); sh.setColumnWidth(4, 150); }
    sh.clearContents();
    const alles = [['naam', 'percelen en kunstmest', 'laatst aangepast door', 'bijgewerkt']].concat(rijen.length ? rijen : [['(nog niks)', '', '', '']]);
    sh.getRange(1, 1, alles.length, 4).setValues(alles);
  } catch (x) { /* overzicht mag het bijwerken nooit tegenhouden */ }
}
// Met de hand starten vanuit de editor (eerste keer, of als je het blad kwijt bent)
function overzichtNu() { overzicht_(); }
// Eén keer met de hand uitvoeren na het plakken: maakt blad apparaten (met wie er al meedoet) en vraagt de
// toestemmingen voor mail en pushmeldingen alvast.
function beheerInstellen() {
  appBlad_(); blad_(BEHBLAD, BEHKOP); vapid_();
  try { MailApp.getRemainingDailyQuota(); UrlFetchApp.fetch(SITE_URL, { muteHttpExceptions: true }); } catch (x) {}
}
// Jij past iets aan in blad "data" (bv. kolom weg): overzicht meteen bijwerken.
function onEdit(e) { if (e && e.range && e.range.getSheet().getName() === BLAD) overzicht_(); }

// ---------- Pushmelding naar de beheerder (Web Push, VAPID; zelfde manier als het Werkplaatsbord) ----------
// Lege push naar alle telefoons in blad beheer. Weg-abonnementen (404/410) worden opgeruimd.
function pushBeheer_() {
  const sh = blad_(BEHBLAD, BEHKOP), v = sh.getDataRange().getValues(), doelen = [];
  for (let i = v.length - 1; i >= 1; i--) if (/^https:\/\//.test(String(v[i][0]))) doelen.push({ rij: i + 1, endpoint: String(v[i][0]) });
  if (!doelen.length) return [];
  const sl = vapid_(), jwt = {};
  const verzoeken = doelen.map(function (t) {
    const aud = t.endpoint.match(/^https:\/\/[^\/]+/)[0];
    jwt[aud] = jwt[aud] || vapidJwt_(aud, sl);
    return { url: t.endpoint, method: 'post', payload: '', muteHttpExceptions: true,
      headers: { Authorization: 'vapid t=' + jwt[aud] + ', k=' + sl.pub, TTL: '86400', Urgency: 'high' } };
  });
  const codes = UrlFetchApp.fetchAll(verzoeken).map(function (r) { return r.getResponseCode(); });
  doelen.forEach(function (t, i) { if (codes[i] >= 200 && codes[i] < 300) sh.getRange(t.rij, 5).setValue(new Date()); });
  doelen.forEach(function (t, i) { if (codes[i] === 404 || codes[i] === 410) sh.deleteRow(t.rij); }); // van onder naar boven
  return codes;
}

// ---------- VAPID: ECDSA P-256 (ES256) met BigInt; k volgens RFC 6979 (HMAC-SHA256), dus geen toevalsgetal nodig ----------
const B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3);
const EC_P = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
const EC_N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const EC_A = EC_P - B3;
const EC_G = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
function ecMod_(a, m) { const r = a % m; return r < B0 ? r + m : r; }
function ecInv_(a, m) {
  let lm = B1, hm = B0, low = ecMod_(a, m), high = m;
  while (low > B1) { const q = high / low, nm = hm - lm * q, nw = high - low * q; hm = lm; high = low; lm = nm; low = nw; }
  return ecMod_(lm, m);
}
function ecAdd_(p, q) {
  if (!p) return q; if (!q) return p;
  let l;
  if (p[0] === q[0]) {
    if (ecMod_(p[1] + q[1], EC_P) === B0) return null;
    l = ecMod_(B3 * p[0] * p[0] + EC_A, EC_P) * ecInv_(B2 * p[1], EC_P);
  } else l = ecMod_(q[1] - p[1], EC_P) * ecInv_(q[0] - p[0], EC_P);
  l = ecMod_(l, EC_P);
  const x = ecMod_(l * l - p[0] - q[0], EC_P);
  return [x, ecMod_(l * (p[0] - x) - p[1], EC_P)];
}
function ecMul_(k, p) { let r = null, a = p; while (k > B0) { if (k & B1) r = ecAdd_(r, a); a = ecAdd_(a, a); k >>= B1; } return r; }
function ub_(b) { return b.map(function (x) { return x & 255; }); }
function sb_(b) { return b.map(function (x) { return x > 127 ? x - 256 : x; }); }
function bigVan_(b) { let h = ''; b.forEach(function (x) { h += (x & 255).toString(16).padStart(2, '0'); }); return BigInt('0x' + (h || '0')); }
function bytesVan_(n, len) { const h = n.toString(16).padStart(len * 2, '0'), r = []; for (let i = 0; i < len; i++) r.push(parseInt(h.substr(i * 2, 2), 16)); return r; }
function sha256_(b) { return ub_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sb_(b))); }
function hmac_(key, data) { return ub_(Utilities.computeHmacSha256Signature(sb_(data), sb_(key))); }
function utf8_(s) { return ub_(Utilities.newBlob(String(s)).getBytes()); }
function b64u_(b) { return Utilities.base64EncodeWebSafe(sb_(b)).replace(/=+$/, ''); }
function ecdsaTeken_(d, bericht) {
  const z = bigVan_(sha256_(bericht)), x = bytesVan_(d, 32), h = bytesVan_(ecMod_(z, EC_N), 32);
  let V = [], K = [];
  for (let i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = hmac_(K, V.concat([0], x, h)); V = hmac_(K, V);
  K = hmac_(K, V.concat([1], x, h)); V = hmac_(K, V);
  for (;;) {
    V = hmac_(K, V);
    const k = bigVan_(V);
    if (k > B0 && k < EC_N) {
      const r = ecMod_(ecMul_(k, EC_G)[0], EC_N);
      if (r !== B0) { const s = ecMod_(ecInv_(k, EC_N) * (z + r * d), EC_N); if (s !== B0) return bytesVan_(r, 32).concat(bytesVan_(s, 32)); }
    }
    K = hmac_(K, V.concat([0])); V = hmac_(K, V);
  }
}
// Sleutelpaar, gemaakt bij het eerste gebruik (scripteigenschappen VAPID_D en VAPID_PUB). Niet veranderen:
// dan moet de beheerder de meldingen opnieuw aanzetten.
function vapid_() {
  const props = props_();
  let d = props.getProperty('VAPID_D'), pub = props.getProperty('VAPID_PUB');
  if (!d || !pub) {
    const lock = LockService.getDocumentLock(); lock.waitLock(20000); // niet het scriptslot: dat kan beheer_ al hebben
    try {
      d = props.getProperty('VAPID_D'); pub = props.getProperty('VAPID_PUB');
      if (!d || !pub) {
        const zaad = utf8_([Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid(), Date.now(), Math.random(), Math.random()].join('|'));
        const dn = ecMod_(bigVan_(sha256_(zaad)), EC_N - B1) + B1, Q = ecMul_(dn, EC_G);
        d = dn.toString(16); pub = b64u_([4].concat(bytesVan_(Q[0], 32), bytesVan_(Q[1], 32)));
        props.setProperties({ VAPID_D: d, VAPID_PUB: pub });
      }
    } finally { lock.releaseLock(); }
  }
  return { d: BigInt('0x' + d), pub: pub };
}
function vapidJwt_(aud, sl) {
  const kop = b64u_(utf8_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const inh = b64u_(utf8_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE_URL })));
  return kop + '.' + inh + '.' + b64u_(ecdsaTeken_(sl.d, utf8_(kop + '.' + inh)));
}
