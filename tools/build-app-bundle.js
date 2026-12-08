// Builds the live-update bundles the phone apps pull (docs/UPDATES.md).
//   node tools/build-app-bundle.js [version]
// For each platform it runs that app's own copy-web.js on web/, then writes
//   web/app-bundle/<platform>/manifest.txt  and  web/app-bundle/<platform>/files/...
// It also leaves bundle-version.txt inside the app's www, so a freshly built app knows how new
// its built-in screens are. version defaults to the current time in seconds.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), cp = require("child_process");
const root = path.join(__dirname, "..");
const version = String(process.argv[2] || Math.floor(Date.now() / 1000));
if (!/^\d+$/.test(version)) { console.error("version must be a whole number"); process.exit(1); }
const need = JSON.parse(fs.readFileSync(path.join(root, "web", "app-bundle.json"), "utf8")).min_native;
const apps = { android: path.join(root, "android", "www"), ios: path.join(root, "ios", "Scenapse", "www") };
const only = process.env.PLATFORMS ? process.env.PLATFORMS.split(",") : Object.keys(apps);

function walk(dir, rel = "") {
  let out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) out = out.concat(walk(dir, r)); else if (e.isFile()) out.push(r);
  }
  return out.sort();
}

fs.rmSync(path.join(root, "web", "app-bundle"), { recursive: true, force: true });
for (const p of only) {
  // the site copy handed to copy-web must not hold an older bundle
  cp.execFileSync("node", [path.join(root, p, "tools", "copy-web.js"), path.join(root, "web")], { stdio: "inherit" });
  const www = apps[p];
  fs.rmSync(path.join(www, "app-bundle"), { recursive: true, force: true });
  fs.rmSync(path.join(www, "app-bundle.json"), { force: true });
  fs.writeFileSync(path.join(www, "bundle-version.txt"), version + "\n");
  // The welcome screen reads the API server from here. SCENAPSE_HOST is the public host without
  // https:// (a repository variable in CI); empty leaves the "Scenapse server" field on the screen.
  const host = (process.env.SCENAPSE_HOST || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (host && !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) { console.error("SCENAPSE_HOST must be a bare host name"); process.exit(1); }
  fs.writeFileSync(path.join(www, "app-config.js"), "window.SCENAPSE_SERVER = " + JSON.stringify(host ? "https://" + host : "") + ";\n");
  apps[p + ":files"] = walk(www);
}
for (const p of only) {
  const www = apps[p], out = path.join(root, "web", "app-bundle", p);
  const lines = ["scenapse-bundle 1 " + version + " " + (need[p] || 1)];
  for (const f of apps[p + ":files"]) {
    if (/[\s\\:]/.test(f)) { console.error("file name not allowed in a bundle: " + f); process.exit(1); }
    const b = fs.readFileSync(path.join(www, f));
    lines.push(crypto.createHash("sha256").update(b).digest("hex") + " " + b.length + " " + f);
    fs.mkdirSync(path.dirname(path.join(out, "files", f)), { recursive: true });
    fs.writeFileSync(path.join(out, "files", f), b);
  }
  fs.writeFileSync(path.join(out, "manifest.txt"), lines.join("\n") + "\n");
  console.log(p + ": bundle " + version + ", " + (lines.length - 1) + " files, needs native level " + (need[p] || 1));
}
