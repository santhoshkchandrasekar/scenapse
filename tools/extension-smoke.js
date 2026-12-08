// Extension smoke test: the packed extension loads in a real Chromium, its service worker starts without errors,
// the popup draws without script errors, and everything still works after Chrome shuts the service worker down
// (Chrome does this to every Manifest V3 extension after about 30 seconds idle; state kept only in memory is lost,
// which is the classic way an extension "randomly stops working" during a two-hour film).
//   npm i --no-save playwright && npx playwright install chromium
//   node tools/extension-smoke.js
const fs = require("fs"), os = require("os"), path = require("path");
const { chromium } = require("playwright");
const ext = path.join(__dirname, "..", "extension");

(async () => {
  const fails = [], note = (ok, what, why) => { console.log((ok ? "PASS " : "FAIL ") + what + (ok || !why ? "" : "\n     " + why)); if (!ok) fails.push(what); };
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "scx-"));
  const ctx = await chromium.launchPersistentContext(profile, { channel: "chromium", headless: true,
    args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext] });
  try {
    let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 }).catch(() => null);
    note(!!sw, "service worker starts", "no service worker appeared within 15 s: background.js failed to load");
    if (!sw) throw new Error("stop");
    const id = new URL(sw.url()).host;
    const first = await sw.evaluate(async () => ({ keys: Object.keys(await chrome.storage.local.get(null)), alarms: (await chrome.alarms.getAll()).map(a => a.name) }));
    note(true, "service worker answers (storage keys: " + first.keys.length + ", alarms: " + (first.alarms.join(", ") || "none") + ")");

    async function popup(label) {
      const page = await ctx.newPage(), errs = [];
      page.on("pageerror", e => errs.push(String(e.message).split("\n")[0]));
      page.on("requestfailed", r => { if (r.url().startsWith("chrome-extension://")) errs.push("missing file " + r.url().split(id)[1]); });
      await page.goto("chrome-extension://" + id + "/popup/popup.html");
      await page.waitForTimeout(1500);
      const seen = await page.evaluate(() => ({ nodes: document.querySelectorAll("body *").length, text: document.body.innerText.trim().length,
        wide: document.documentElement.scrollWidth - window.innerWidth }));
      note(errs.length === 0, label + ": no script errors or missing files", errs.join("; "));
      note(seen.nodes > 15 && seen.text > 10, label + ": draws its content (" + seen.nodes + " elements)", "the popup is blank");
      await page.close();
    }
    await popup("popup");

    // A value written before the shutdown must be readable after it (the extension may only rely on chrome.storage).
    await sw.evaluate(() => chrome.storage.local.set({ __smoke: "kept" }));
    const helper = await ctx.newPage();
    await helper.goto("chrome-extension://" + id + "/popup/popup.html");
    const cdp = await ctx.newCDPSession(helper);
    await cdp.send("ServiceWorker.enable");
    await cdp.send("ServiceWorker.stopAllWorkers");
    await helper.waitForTimeout(800);
    // any extension call wakes the worker again, exactly as a click on the toolbar icon does
    const woke = await helper.evaluate(() => new Promise(res => {
      const t = setTimeout(() => res("no answer in 8 s"), 8000);
      try { chrome.runtime.sendMessage({ type: "ping-from-smoke-test" }, () => { clearTimeout(t); void chrome.runtime.lastError; res("ok"); }); }
      catch (e) { clearTimeout(t); res(String(e)); }
    }));
    note(woke === "ok", "service worker wakes after Chrome shuts it down", woke);
    const kept = await helper.evaluate(() => chrome.storage.local.get("__smoke").then(v => v.__smoke));
    note(kept === "kept", "saved state survives the shutdown");
    await helper.evaluate(() => chrome.storage.local.remove("__smoke"));
    await helper.close();
    await popup("popup after a service worker restart");
  } catch (e) { if (e.message !== "stop") note(false, "test run", String(e.message).split("\n")[0]); }
  await ctx.close();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log(fails.length ? fails.length + " FAILED" : "ALL PASS");
  process.exit(fails.length ? 1 : 0);
})();
