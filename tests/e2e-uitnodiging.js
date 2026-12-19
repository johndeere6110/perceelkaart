// Installatielink met groep: de app pakt de code op, ook als hij al open stond of er al een naam in staat
const { chromium, devices } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
async function ctxMaak(browser, init) {
  const ctx = await browser.newContext(Object.assign({}, devices["Pixel 7"]));
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); }
    if (u.startsWith("https://script.google.com/")) return r.fulfill({ contentType: "application/json", body: '{"ok":true,"rijen":[]}' });
    return r.fulfill({ status: 404, body: "" }); });
  if (init) await ctx.addInitScript(d => { if (localStorage.getItem("_init")) return; localStorage.setItem("_init", 1); Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, v)); }, init);
  return ctx;
}
const fout = p => p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
const staat = p => p.evaluate(() => ({ inst: !document.getElementById("paneelInst").hidden, code: document.getElementById("grCode").value, focus: document.activeElement && document.activeElement.id, seintje: localStorage.getItem("kaartGroepUitnodiging"), groep: JSON.parse(localStorage.getItem("kaartGroep") || "{}") }));
(async () => {
  const browser = await chromium.launch();
  // A: nieuwe telefoon
  { const ctx = await ctxMaak(browser); const p = await ctx.newPage(); fout(p);
    await p.goto("https://app/installeren.html?groep=ABC1"); await p.waitForTimeout(300);
    await p.goto("https://app/index.html"); await p.waitForTimeout(1500);
    const s = await staat(p);
    ok(s.inst && s.code === "ABC1" && s.focus === "grNaam" && s.seintje === null, "nieuwe telefoon: Instellingen open, code erin, cursor in naam, seintje weg " + JSON.stringify(s));
    await ctx.close(); }
  // B: er staat al een naam en een oude code
  { const ctx = await ctxMaak(browser, { kaartGroep: JSON.stringify({ aan: false, naam: "Piet", code: "OUD", apparaat: "x" }) }); const p = await ctx.newPage(); fout(p);
    await p.goto("https://app/index.html"); await p.waitForTimeout(800);
    ok(!(await staat(p)).inst, "vooraf: app opent gewoon (geen Instellingen)");
    await p.goto("https://app/installeren.html?groep=NIEUW2"); await p.waitForTimeout(300);
    await p.goto("https://app/index.html"); await p.waitForTimeout(1500);
    const s = await staat(p);
    ok(s.inst && s.code === "NIEUW2" && s.groep.naam === "Piet" && s.groep.aan === true && s.seintje === null, "al een naam: toch Instellingen met de nieuwe code, naam blijft " + JSON.stringify(s));
    await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
    ok(!(await staat(p)).inst, "daarna nog eens openen: gewoon de kaart, niet weer Instellingen");
    await ctx.close(); }
  // C: app stond al open, uitnodiging in een ander tabblad (zoals de achtergrond)
  { const ctx = await ctxMaak(browser, { kaartGroep: JSON.stringify({ aan: false, naam: "Klaas", code: "", apparaat: "y" }) }); const app = await ctx.newPage(); fout(app);
    await app.goto("https://app/index.html"); await app.waitForTimeout(1000);
    const inst = await ctx.newPage(); await inst.goto("https://app/installeren.html?groep=XYZ3"); await inst.waitForTimeout(800);
    await app.bringToFront(); await app.waitForTimeout(500);
    const s = await staat(app);
    ok(s.inst && s.code === "XYZ3" && s.seintje === null, "app stond al open: pakt de code op zonder de link opnieuw te openen " + JSON.stringify(s));
    await ctx.close(); }
  // D: oud seintje (2 weken) wordt genegeerd
  { const ctx = await ctxMaak(browser, { kaartGroep: JSON.stringify({ aan: false, naam: "Jan", code: "", apparaat: "z" }), kaartGroepUitnodiging: JSON.stringify({ code: "OUDJE", ts: Date.now() - 14 * 864e5 }) }); const p = await ctx.newPage(); fout(p);
    await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
    const s = await staat(p);
    ok(!s.inst && s.code === "" && s.seintje === null, "seintje van 2 weken oud: genegeerd en opgeruimd " + JSON.stringify(s));
    await ctx.close(); }
  await browser.close();
  console.log(fails ? fails + " FOUT" : "alles goed");
})();
