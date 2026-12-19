// Draait groep/apps-script.gs in Node met nagebootste Google-diensten (in het geheugen)
const fs = require("fs"), vm = require("vm"), crypto = require("crypto");
const signed = a => Array.from(a).map(x => (x > 127 ? x - 256 : x));
const unsigned = a => Buffer.from(a.map(x => x & 255));
function maak(opts = {}) {
  const sheets = {}, props = Object.assign({}, opts.props || {}), mails = [], pushes = [];
  class Sheet {
    constructor(n) { this.n = n; this.rows = []; }
    appendRow(r) { this.rows.push(r.slice()); }
    getDataRange() { return { getValues: () => this.rows.map(r => r.slice()) }; }
    getRange(r, c, nr = 1, nc = 1) {
      const sh = this;
      const zet = (i, j, x) => { while (sh.rows.length < r + i) sh.rows.push([]); sh.rows[r - 1 + i][c - 1 + j] = x; };
      return { setValues: v => v.forEach((rij, i) => rij.forEach((x, j) => zet(i, j, x))), setValue: x => zet(0, 0, x) };
    }
    getLastRow() { return this.rows.length; }
    deleteRow(r) { this.rows.splice(r - 1, 1); }
    setFrozenRows() {} setColumnWidth() {}
    clearContents() { this.rows = []; }
    getName() { return this.n; }
  }
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)) };
  const lock = { waitLock() {}, releaseLock() {} };
  const ctx = {
    Date, Math, JSON, String, Number, Array, Object, BigInt, parseInt, isFinite,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, setProperties: o => Object.assign(props, o), deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => lock, getDocumentLock: () => lock },
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: "json" } },
    MailApp: { sendEmail: (...a) => mails.push(a), getRemainingDailyQuota: () => 100 },
    Session: { getEffectiveUser: () => ({ getEmail: () => "eigenaar@voorbeeld.nl" }) },
    UrlFetchApp: { fetchAll: reqs => { pushes.push(...reqs); return reqs.map(() => ({ getResponseCode: () => (opts.pushCode || 201) })); }, fetch: () => ({ getResponseCode: () => 200 }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" },
      computeDigest: (alg, b) => signed(crypto.createHash("sha256").update(unsigned(b)).digest()),
      computeHmacSha256Signature: (data, key) => signed(crypto.createHmac("sha256", unsigned(key)).update(unsigned(data)).digest()),
      base64EncodeWebSafe: b => unsigned(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
      newBlob: s => ({ getBytes: () => signed(Buffer.from(String(s), "utf8")) }),
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, tz, f) => d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(require("path").join(__dirname, "..", "groep", "apps-script.gs"), "utf8") + "\n;this.doGet = doGet; this.doPost = doPost; this.beheerInstellen = beheerInstellen;", ctx);
  const get = params => JSON.parse(ctx.doGet({ parameter: params }).t);
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).t);
  return { ctx, sheets, props, mails, pushes, get, post, blad: n => (sheets[n] ? sheets[n].rows : null) };
}
module.exports = { maak };
