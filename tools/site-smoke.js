// Site smoke test: every page of web/ loads at phone and desktop size with no script errors
// and no missing files. Also loads the pages as the phone apps see them (the built bundle).
//   npm i --no-save playwright && npx playwright install chromium   (CI does this)
//   node tools/site-smoke.js
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const root = path.join(__dirname, "..");
// Files a page may look for but does not need (it works without them).
const OPTIONAL = [];
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml",
  png: "image/png", jpg: "image/jpeg", webp: "image/webp", woff2: "font/woff2", webmanifest: "application/json", txt: "text/plain" };

function serve(dir) {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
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
  const browser = await chromium.launch();
  let fails = 0, runs = 0;
  for (const set of sets) {
    const srv = await serve(set.dir), origin = "http://127.0.0.1:" + srv.address().port;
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
            wide: document.documentElement.scrollWidth - window.innerWidth }));
          if (seen.nodes < 20) problems.push("page is almost empty (" + seen.nodes + " elements)");
          if (seen.wide > 2) problems.push("page is " + seen.wide + "px wider than the screen (sideways scroll)");
        } catch (e) { problems.push("did not load: " + String(e.message).split("\n")[0]); }
        runs++;
        console.log((problems.length ? "FAIL " : "PASS ") + set.name + " / " + size.name + " / " + pg + (problems.length ? "\n     " + [...new Set(problems)].join("\n     ") : ""));
        if (problems.length) fails++;
        await ctx.close();
      }
    }
    srv.close();
  }
  await browser.close();
  console.log(fails ? fails + " of " + runs + " FAILED" : "ALL " + runs + " PASS");
  process.exit(fails ? 1 : 0);
})();
