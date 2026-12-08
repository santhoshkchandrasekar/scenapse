// Browser check of the Ticket counter's gadgets step in live mode (the landing page served by this backend).
// Covers the Dec 7 QA findings G1 (second account in one tab), G2 (phone row points at /get, one QR), G3 (extension page).
//   node tests/gadgets_live.js http://127.0.0.1:8013
// Needs a running backend with SCENAPSE_LANDING set to the V3 site, and Playwright with Chrome.
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const B = (process.argv[2] || "http://127.0.0.1:8000").replace(/\/$/, "");
const TAG = "g" + Math.random().toString(36).slice(2, 7);
let ok = 0;
function check(c, what) { if (!c) throw new Error("FAILED: " + what); ok++; console.log("  ok ", what); }
async function api(path, body, token) {
  const r = await fetch(B + path, { method: body ? "POST" : "GET", headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}), body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch (e) {}
  return { status: r.status, d };
}
async function counter(page, who) {
  await page.evaluate(() => document.getElementById("signin").click());   // the opening film covers the page at first: open the counter directly
  await page.click("#toCtr");
  // Let the page finish its start-up calls first: in a tab that is already signed in, typing while they are still
  // arriving can lose what was typed (seen about 1 run in 5; reported to the site's owner).
  await page.waitForLoadState("networkidle").catch(() => {});
  // the consent boxes arrive a moment after the counter opens; wait for them before typing
  await page.waitForSelector('.cns input[aria-required="true"]', { timeout: 6000 }).catch(() => {});
  await page.fill("#upName", "Test " + who); await page.fill("#upWho", who);
  await page.fill("#upMail", who + "@example.com"); await page.fill("#upPw", "password-" + who);
  // consent boxes (when the server has the legal texts): tick the required ones, as a person would
  await page.evaluate(() => document.querySelectorAll('.cns input[aria-required="true"]').forEach(x => { if (!x.checked) x.click(); }));
  await page.click("#ctrNext");
  await page.waitForSelector('.ctr-step[data-step="1"].on', { timeout: 20000 }).catch(async (e) => {
    throw new Error("sign-up did not advance: [" + (await page.evaluate(() => document.getElementById("upErr").textContent)) + "] boxes " + (await page.evaluate(() => document.querySelectorAll(".cns input").length)) + " who " + who);
  });
}
(async () => {
  const a = TAG + "_a", b = TAG + "_b", c = TAG + "_c";
  const A = await api("/api/signup", { name: "First Person", viewer_name: a, email: a + "@example.com", password: "password-" + a });
  check(A.status === 200 && A.d.token, "first account made over the API");
  check((await api("/api/signin", { who: a, password: "password-" + a, device: "phone", label: "Pixel 8" })).status === 200, "first account's phone checked in");

  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome", headless: true });
  const errors = [];

  console.log("Desktop, a tab where the first account is already signed in");
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(t => { try { if (!sessionStorage.getItem("scenapse-web-token")) sessionStorage.setItem("scenapse-web-token", t); } catch (e) {} }, A.d.token);
  let page = await ctx.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(B + "/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.scenapseLive && !!window.scenapseCheckIn, null, { timeout: 15000 });
  await counter(page, b);
  const inB = await api("/api/signin", { who: b, password: "password-" + b, device: "web" });
  check(inB.status === 200, "G1: the second account exists on the server (sign in 200)");
  const tokNow = await page.evaluate(() => sessionStorage.getItem("scenapse-web-token"));
  check(tokNow && tokNow !== A.d.token, "G1: the tab now holds the second account's token");
  await page.click("#ctrNext");
  await page.waitForSelector('.ctr-step[data-step="2"].on');
  await page.waitForTimeout(4500);
  check(!(await page.$('.dev-r[data-dev="phone"].ready')), "G1: the first person's phone does not stamp the new account's row");
  check((await page.$$('.dev-r[data-dev="phone"] .act button')).length === 3, "phone row starts with its own buttons");

  await page.click('[data-qrrow]');
  await page.waitForSelector("#qrx.on .qrx-tile svg path", { timeout: 20000 });
  const hint = await page.$eval('.dev-r[data-dev="phone"] .live-hint', n => ({ text: n.textContent, imgs: n.querySelectorAll("img").length, href: (n.querySelector("a") || {}).href || "", shown: getComputedStyle(n.querySelector(".live-line")).display }));
  check(hint.imgs === 0 && (await page.$$("#tk img[src*='qr.svg']")).length === 0, "G2: one QR on the page (the page's own tile), no second picture");
  check(hint.href === B + "/get" && !/\/record/.test(hint.text), "G2: the phone row points at /get, not the old recorder");
  check(hint.shown !== "none", "the line under the row can be read");
  await page.waitForFunction(() => /\/get$/.test(document.getElementById("qrx").getAttribute("aria-label") || ""), null, { timeout: 20000 });
  check((await page.$$("#qrx .qrx-tile svg")).length === 1, "G2: the QR in the tile is the code for /get");

  const [pop] = await Promise.all([ctx.waitForEvent("page", { timeout: 20000 }), page.click('.dev-r[data-dev="ext"] [data-get="ext"]')]);
  await pop.waitForLoadState("domcontentloaded");
  check(new URL(pop.url()).pathname === "/get/extension", "G3: the extension button opens /get/extension");
  await pop.close();

  check((await api("/api/signin", { who: b, password: "password-" + b, device: "phone", label: "Galaxy S24" })).status === 200, "second account's phone checks in");
  await page.waitForSelector('.dev-r[data-dev="phone"].ready', { timeout: 20000 });
  check(true, "the row stamps for the new account's own phone");
  await ctx.close();

  console.log("Phone size with touch");
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page = await ctx.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(B + "/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.scenapseLive && !!window.scenapseCheckIn, null, { timeout: 15000 });
  await counter(page, c);
  await page.click("#ctrNext");
  await page.waitForSelector('.ctr-step[data-step="2"].on');
  const [pop2] = await Promise.all([ctx.waitForEvent("page", { timeout: 20000 }), page.click('.dev-r[data-dev="phone"] [data-get="phone"]')]);
  await pop2.waitForLoadState("domcontentloaded");
  check(new URL(pop2.url()).pathname.startsWith("/get"), "G2: on a phone the button opens the download page (" + new URL(pop2.url()).pathname + ")");
  check(!(await page.$("#qrx.on")), "G2: no QR is shown to the phone you are holding");
  await ctx.close();
  await browser.close();
  check(errors.length === 0, "no script errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  console.log(`\nALL ${ok} CHECKS PASSED against ${B}`);
})().catch(e => { console.error(String(e && e.message || e)); process.exit(1); });
