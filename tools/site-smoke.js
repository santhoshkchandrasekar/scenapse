// Site smoke test: every page of web/ loads at phone and desktop size with no script errors
// and no missing files. Also loads the pages as the phone apps see them (the built bundle).
// Runs in every browser engine named in BROWSERS (default chromium). CI runs chromium, webkit (the engine
// of every iPhone browser and of the iOS app) and firefox.
//   npm i --no-save playwright && npx playwright install chromium webkit firefox   (CI does this)
//   BROWSERS=chromium,webkit,firefox node tools/site-smoke.js
// It also proves the guard (web/shared/guard.js) works: a page that breaks on purpose must reach /api/problems,
// and no real page may report anything.
const http = require("http"), fs = require("fs"), path = require("path");
const pw = require("playwright");
const ENGINES = (process.env.BROWSERS || "chromium").split(",").map(s => s.trim()).filter(Boolean);
const root = path.join(__dirname, "..");
// Files a page may look for but does not need (it works without them).
const OPTIONAL = [];
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml",
  png: "image/png", jpg: "image/jpeg", webp: "image/webp", woff2: "font/woff2", webmanifest: "application/json", txt: "text/plain" };

const BROKEN = '<!doctype html><html><head><script src="shared/guard.js"></script></head><body><p>broken on purpose</p>' +
  '<script>setTimeout(function(){ undefinedFunctionOnPurpose(); }, 50);</script></body></html>';

function serve(dir, reports) {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
      if (p === "/api/problems" && q.method === "POST") {           // stands in for the real server
        let body = ""; q.on("data", d => body += d);
        q.on("end", () => { try { reports.push(...[].concat(JSON.parse(body))); } catch (e) { reports.push({ bad: body }); } r.writeHead(204); r.end(); });
        return;
      }
      if (p === "/api/version") { r.writeHead(200, { "Content-Type": "application/json" }); return r.end('{"product":"1.0","site":0}'); } // stands in for the real server
      if (p === "/__broken.html") { r.writeHead(200, { "Content-Type": "text/html" }); return r.end(BROKEN); }
      const f = path.join(dir, p);
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("not found"); }
      r.writeHead(200, { "Content-Type": MIME[path.extname(f).slice(1)] || "application/octet-stream" });
      fs.createReadStream(f).pipe(r);
    }).listen(0, "127.0.0.1", () => res(s));
  });
}

(async () => {
  const sets = [{ name: "site", dir: path.join(root, "web"), pages: ["index.html", "room.html", "cassette.html", "house.html"] }];
  for (const [name, app] of [["android", path.join(root, "android", "www")], ["ios", path.join(root, "ios", "Scenapse", "www")]])
    if (fs.existsSync(path.join(app, "room.html")))
      sets.push({ name: name + " app screens", dir: app, pages: ["index.html", "app-welcome.html", "room.html", "cassette.html", "house.html", "app-record.html"] });
  const sizes = [{ name: "phone", width: 390, height: 844 }, { name: "desktop", width: 1440, height: 900 }];
  let fails = 0, runs = 0;
  for (const engine of ENGINES) {
    if (!pw[engine]) { console.log("FAIL unknown browser engine " + engine); fails++; runs++; continue; }
    const browser = await pw[engine].launch();
    for (const set of sets) {
      const reports = [], srv = await serve(set.dir, reports), origin = "http://127.0.0.1:" + srv.address().port;
      for (const size of sizes) {
        if (set.name !== "site" && size.name === "desktop") continue;
        for (const pg of set.pages) {
          const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, reducedMotion: "reduce" });
          const page = await ctx.newPage(), problems = [];
          page.on("pageerror", e => problems.push("script error: " + String(e.message).split("\n")[0]));
          page.on("response", r => { if (r.url().startsWith(origin) && r.status() >= 400 && !OPTIONAL.includes(r.url().slice(origin.length).split("?")[0])) problems.push(r.status() + " " + r.url().slice(origin.length)); });
          try {
            await page.goto(origin + "/" + pg, { waitUntil: "load", timeout: 30000 });
            await page.waitForTimeout(2500);
            const seen = await page.evaluate(() => ({ text: document.body.innerText.trim().length, nodes: document.querySelectorAll("body *").length,
              wide: document.documentElement.scrollWidth - window.innerWidth,
              guard: window.scGuard ? window.scGuard.problems.map(p => p.kind + ": " + p.message) : null }));
            if (seen.nodes < 20) problems.push("page is almost empty (" + seen.nodes + " elements)");
            if (seen.wide > 2) problems.push("page is " + seen.wide + "px wider than the screen (sideways scroll)");
            if (seen.guard === null) problems.push("the guard is not loaded on this page (shared/guard.js must be the first script)");
            else for (const g of seen.guard) problems.push("guard saw " + g);
          } catch (e) { problems.push("did not load: " + String(e.message).split("\n")[0]); }
          runs++;
          console.log((problems.length ? "FAIL " : "PASS ") + engine + " / " + set.name + " / " + size.name + " / " + pg + (problems.length ? "\n     " + [...new Set(problems)].join("\n     ") : ""));
          if (problems.length) fails++;
          await ctx.close();
        }
      }
      // The guard itself: a page that breaks on purpose must be reported once, with no query string and the page name.
      if (set.name === "site") {
        reports.length = 0;
        const ctx = await browser.newContext(), page = await ctx.newPage();
        let why = "";
        try {
          await page.goto(origin + "/__broken.html?token=must-not-leak", { waitUntil: "load" });
          for (let i = 0; i < 40 && !reports.length; i++) await page.waitForTimeout(100);
          const r = reports[0];
          if (!r) why = "nothing reached /api/problems";
          else if (r.kind !== "script" || r.surface !== "web" || r.page !== "__broken.html" || !/undefinedFunctionOnPurpose/.test(r.message)) why = "wrong report: " + JSON.stringify(r);
          else if (/must-not-leak/.test(JSON.stringify(reports))) why = "the report carried the query string";
        } catch (e) { why = String(e.message).split("\n")[0]; }
        runs++;
        console.log((why ? "FAIL " : "PASS ") + engine + " / guard reports a broken page" + (why ? "\n     " + why : ""));
        if (why) fails++;
        await ctx.close();
      }
      srv.close();
    }
    await browser.close();
  }
  console.log(fails ? fails + " of " + runs + " FAILED" : "ALL " + runs + " PASS");
  process.exit(fails ? 1 : 0);
})();
