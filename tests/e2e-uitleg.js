const { chromium } = require("playwright");
require("fs").mkdirSync(require("path").join(__dirname, "uit"), { recursive: true });
const path = require("path"), fs = require("fs"), ROOT = path.join(__dirname, "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route("**/*", r => { const u = r.request().url(); if (u.startsWith("https://app/")) { const p = path.join(ROOT, new URL(u).pathname); return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" }); } return r.fulfill({ status: 404, body: "" }); });
  await ctx.addInitScript(() => { if (sessionStorage.getItem("x")) return; sessionStorage.setItem("x", 1); localStorage.setItem("kaartExpert", "true"); });
  const p = await ctx.newPage(); p.on("pageerror", e => { console.log("PAGEERROR", e.message); fails++; });
  await p.goto("https://app/index.html"); await p.waitForTimeout(1200);
  await p.click("#tabTrek"); await p.waitForTimeout(300);
  ok(await p.isVisible("#trekUitlegBox summary") && !(await p.isVisible("#trekUitleg")), "uitleg standaard dicht");
  await p.click("#trekUitlegBox summary"); await p.waitForTimeout(200);
  ok(await p.isVisible("#trekUitleg") && /Zelf lijn maken/.test(await p.textContent("#trekUitleg")), "open: uitleg zichtbaar");
  await p.reload(); await p.waitForTimeout(1200); await p.click("#tabTrek"); await p.waitForTimeout(300);
  ok(await p.isVisible("#trekUitleg"), "na herladen nog open");
  // Het toggle-event komt pas na de klik: eerst even wachten zodat het bewaard is, dan pas herladen
  await p.click("#trekUitlegBox summary"); await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(1200); await p.click("#tabTrek"); await p.waitForTimeout(300);
  ok(!(await p.isVisible("#trekUitleg")), "dichtgeklapt blijft dicht");
  await browser.close(); console.log(fails ? fails + " FOUT" : "alles goed");
})();
