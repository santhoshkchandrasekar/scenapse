// Builds www/ from the V3 site plus the app-only files in web-app/.
//   node tools/copy-web.js [path-to-v3-site]
// Default V3 path: ../Full Build V3/site (laptop) or the project copy. Run it on the Mac or the laptop whenever the V3 site changes; Xcode then bundles Scenapse/www.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const candidates = [process.argv[2], process.env.SCENAPSE_V3,
  path.join(root, "v3-site"), "/mnt/project-files/scenapse/full-build-v3/site", path.join(root, "..", "Full Build V3", "site"), path.join(root, "..", "Netlify Deploy", "site")].filter(Boolean);
const src = candidates.find(p => fs.existsSync(path.join(p, "room.html")));
if (!src) { console.error("V3 site not found. Pass its folder: node tools/copy-web.js <folder with room.html>"); process.exit(1); }
const www = path.join(root, "Scenapse", "www");
fs.rmSync(www, { recursive: true, force: true });
fs.cpSync(src, www, { recursive: true });

// The landing page keeps its 12 s opening for the web; the app opens on the Room.
fs.renameSync(path.join(www, "index.html"), path.join(www, "landing.html"));
for (const f of fs.readdirSync(path.join(root, "web-app"))) fs.cpSync(path.join(root, "web-app", f), path.join(www, f), { recursive: true });

// Add the fit layer and the app bridge to every page (after the V3 phone layer, so the bridge can find the Ready to WIRE sheet).
const tag = '<script src="app-fit.js" defer></script><script src="app-bridge.js" defer></script>';
let n = 0;
for (const f of fs.readdirSync(www)) {
  if (!f.endsWith(".html") || f === "index.html" || f === "app-record.html") continue;
  const p = path.join(www, f); let s = fs.readFileSync(p, "utf8");
  s = s.split('"index.html#home"').join('"landing.html#home"');
  // app-early.js first (it supplies speech recognition before the page looks for it), app-fit.css last in the head.
  const early = '<script src="app-early.js"></script>';
  if (!s.includes(early)) s = /<head[^>]*>/i.test(s) ? s.replace(/<head[^>]*>/i, m => m + early) : early + "\n" + s;
  const css = '<link rel="stylesheet" href="app-fit.css">';
  if (!s.includes(css)) s = /<\/head>/i.test(s) ? s.replace(/<\/head>/i, css + "\n</head>") : css + "\n" + s;
  if (!s.includes(tag)) { s = /<\/body>/i.test(s) ? s.replace(/<\/body>/i, tag + "\n</body>") : s + "\n" + tag + "\n"; n++; }
  fs.writeFileSync(p, s);
}
// The closing films stay on the site (LND-17): 19 MB of pictures and sound, more than the rest of the app together.
// The app keeps their list (closing-films.js: path, fingerprint, size) and web-app/app-closing.js, which stands in for
// shared/closing.js on the landing page, fetches them from the site and keeps what it fetched on the phone.
{
  const crypto = require("crypto"), dir = path.join(www, "img", "closing"), page = path.join(www, "landing.html");
  if (fs.existsSync(dir)) {
    const files = {};
    (function walk(d) {
      for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) walk(f);
        else { const b = fs.readFileSync(f); files[path.relative(www, f).split(path.sep).join("/")] = [crypto.createHash("sha256").update(b).digest("hex").slice(0, 16), b.length]; }
      }
    })(dir);
    const tag = '<script src="shared/closing.js"></script>';
    let s = fs.readFileSync(page, "utf8");
    if (s.split(tag).length !== 2) { console.error("landing page: expected one " + tag + " to hand the closing films to app-closing.js"); process.exit(1); }
    s = s.replace(tag, '<script src="app-config.js" onerror="this.remove()"></script><script src="closing-films.js"></script><script src="app-closing.js"></script>');
    fs.writeFileSync(page, s);
    fs.writeFileSync(path.join(www, "closing-films.js"), "window.SCENAPSE_FILMS = " + JSON.stringify({ files }) + ";\n");
    fs.rmSync(dir, { recursive: true, force: true });
    console.log("closing films left on the site: " + Object.keys(files).length + " files, " + (Object.values(files).reduce((n, v) => n + v[1], 0) / 1048576).toFixed(1) + " MB");
  }
}
// The guard goes first on every screen, app-only ones included: a script error on a phone reaches the team
// (web/shared/guard.js). Pages from the site already carry the line. (From the repo's copy, Dec 10.)
for (const f of fs.readdirSync(www)) {
  if (!f.endsWith(".html")) continue;
  const p = path.join(www, f); let s = fs.readFileSync(p, "utf8");
  if (s.includes("shared/guard.js")) continue;
  const g = '<script src="shared/guard.js"></script>';
  s = /<head[^>]*>/i.test(s) ? s.replace(/<head[^>]*>/i, m => m + g) : g + "\n" + s;
  fs.writeFileSync(p, s);
}
// Which screens this build carries, for bug reports (window.scBugInfo.version): the V3 build meta if the site has one,
// else the date and a short fingerprint of the pages.
{
  const crypto = require("crypto"), h = crypto.createHash("sha256");
  for (const f of fs.readdirSync(src).filter(f => f.endsWith(".html")).sort()) h.update(fs.readFileSync(path.join(src, f)));
  const meta = (fs.readFileSync(path.join(src, "index.html"), "utf8").match(/<meta name="scenapse-build" content="([^"]{1,40})"/) || [])[1];
  // bundle-version.txt: the screens' version for LiveUpdate (AppSchemeHandler.swift), a bare integer in unix seconds, the same
  // number the host's /app-bundle/ios manifest carries (tools/build-app-bundle.js in the repo overwrites it with its own).
  // Only a bundle built after these screens replaces them. bundle-name.txt is the human line for bug reports.
  fs.writeFileSync(path.join(www, "bundle-version.txt"), String(process.env.SCENAPSE_BUNDLE_STAMP || Math.floor(Date.now() / 1000)) + "\n");
  fs.writeFileSync(path.join(www, "bundle-name.txt"), (meta ? (/^V3/.test(meta) ? meta : "V3 " + meta) + ", " : "V3 ") + new Date().toISOString().slice(0, 10) + " " + h.digest("hex").slice(0, 8));
}
console.log("www built from " + src + ", bridge added to " + n + " pages");
