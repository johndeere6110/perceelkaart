// Testversie: op *.pages.dev (Cloudflare Pages, zie CLAUDE.md) staat bovenin "TESTVERSIE" en praat de app nooit met het groepsscript; op het echte adres wel.
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  for (const [host, test] of [["https://app/", false], ["https://perceelkaart.pages.dev/", true]]) {
    const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
    let groepVraag = 0;
    await ctx.addInitScript(() => { localStorage.setItem("kaartGroep", JSON.stringify({ aan: true, naam: "Test", code: "verzonnen-code" })); });
    await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://script.google.com/")) { groepVraag++; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, rijen: [] }) }); } if (u.startsWith(host)) { let p = path.join(ROOT, new URL(u).pathname); if (p.endsWith("/")) p += "index.html"; return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
    const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
    await p.goto(host); await p.waitForTimeout(5000);
    const zie = await p.isVisible("#testLint"), titel = await p.title();
    ok(zie === test && titel.startsWith("TEST ") === test, host + (test ? ": TESTVERSIE zichtbaar" : ": geen TESTVERSIE"));
    ok((groepVraag > 0) === !test, host + (test ? ": geen enkele vraag naar het groepsscript" : ": groep wordt gevraagd (" + groepVraag + "x)"));
    await ctx.close();
  }
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
