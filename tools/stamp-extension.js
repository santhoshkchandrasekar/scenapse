// Checks extension/manifest.json and stamps the build number onto its version.
//   node tools/stamp-extension.js [build-number]     (CI passes GITHUB_RUN_NUMBER)
// manifest.json keeps a three-part version (0.3.1); the stamped one is 0.3.1.<build>.
// The Chrome Web Store only accepts an upload whose version is higher than the last one.
const fs = require("fs"), path = require("path"), cp = require("child_process");
const dir = path.join(__dirname, "..", "extension"), p = path.join(dir, "manifest.json");
const m = JSON.parse(fs.readFileSync(p, "utf8"));
const build = process.argv[2] || process.env.GITHUB_RUN_NUMBER || "";
if (m.manifest_version !== 3) throw new Error("manifest_version must be 3");
const v = m.version.split(".").slice(0, 3);
if (v.length !== 3 || v.some(x => !/^\d+$/.test(x))) throw new Error("version must look like 0.3.1");
const need = [m.background.service_worker, m.action.default_popup, ...Object.values(m.icons)];
for (const cs of m.content_scripts || []) need.push(...(cs.js || []));
for (const f of need) if (!fs.existsSync(path.join(dir, f))) throw new Error("manifest names a missing file: " + f);
(function check(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) check(f); else if (e.name.endsWith(".js")) cp.execFileSync(process.execPath, ["--check", f], { stdio: "inherit" });
  }
})(dir);
if (build) { m.version = v.concat(build).join("."); fs.writeFileSync(p, JSON.stringify(m, null, 2) + "\n"); }
console.log("extension ok, version " + m.version);
