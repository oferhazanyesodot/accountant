// End-to-end test of the built Chrome extension in Chrome for Testing.
// Sites (*.contoso.com, portal.azure.com) and Microsoft sign-in are mocked with Playwright routes;
// no request leaves the machine (DNS is disabled, everything else aborted).
//
//   npm run build
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core \
//   CHROME_FOR_TESTING="/path/to/Google Chrome for Testing" \
//   npm run test:e2e
//
// Needs a Chromium that still honours --load-extension (Chrome for Testing
// or Chromium; branded Chrome does not).
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");

const BUILT = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "dist", "chrome"));
const CFT = process.env.CHROME_FOR_TESTING;
if (!CFT) {
  console.error("Set CHROME_FOR_TESTING to a Chrome for Testing / Chromium executable.");
  process.exit(2);
}
const TENANT = "00000000-0000-0000-0000-000000000000";
const XD = "xd.someuser01@contoso.com";
const ID = "123456789@contoso.com";
const PARTNER = "123456789@fabrikam.com";

const log = { loginUrls: [], pickerServed: 0 };

function pickerHtml(redirectUri) {
  const tiles = [XD, ID, PARTNER]
    .map((e) => `<div class="row tile" role="listitem"><div class="table" role="button" tabindex="0" data-test-id="${e}"
        onclick="location.href='${redirectUri}?code=picked&account=${encodeURIComponent(e)}'">
        <div>Some Name</div><div><small>${e}</small></div><div>Signed in</div></div></div>`)
    .join("");
  return `<!doctype html><title>Sign in to your account</title><div id="tilesHolder" role="list">${tiles}
    <div id="otherTile"><div class="table" role="button">Use another account</div></div></div>`;
}

async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "aap-e2e-"));
  // A copy of the build with the optional 127.0.0.1 / localhost access already
  // granted (a test can't click the browser's permission prompt), so the
  // "close the tab after a local sign-in" setting is on.
  const EXT = path.join(userDir, "ext");
  fs.cpSync(BUILT, EXT, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(EXT, "manifest.json"), "utf8"));
  mf.host_permissions.push(...mf.optional_host_permissions);
  fs.writeFileSync(path.join(EXT, "manifest.json"), JSON.stringify(mf));
  const ctx = await chromium.launchPersistentContext(userDir, {
    executablePath: CFT,
    headless: true,
    // Belt and braces: nothing resolves, so no request can leave the machine.
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--host-resolver-rules=MAP * ~NOTFOUND"],
  });

  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.hostname === "login.microsoftonline.com") {
      log.loginUrls.push(req.url());
      // SAML (like the AWS VPN Client): the return address is inside SAMLRequest.
      const saml = u.searchParams.get("SAMLRequest");
      const acs = saml && /AssertionConsumerServiceURL="([^"]+)"/.exec(zlib.inflateRawSync(Buffer.from(saml, "base64")).toString())[1];
      const redirect = u.searchParams.get("redirect_uri") || acs;
      if (u.searchParams.get("login_hint")) {
        // Microsoft: hinted account is signed in → straight back, no picker.
        const back = `${redirect}?code=hinted&account=${encodeURIComponent(u.searchParams.get("login_hint"))}`;
        return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(back)})</script>` });
      }
      log.pickerServed++;
      return route.fulfill({ contentType: "text/html", body: pickerHtml(redirect) });
    }
    if (u.hostname.endsWith(".contoso.com") || u.hostname === "portal.azure.com") {
      if (u.pathname === "/start") {
        const redirect = u.searchParams.get("redirect") || `https://${u.hostname}/auth/callback`;
        const extra = u.searchParams.get("extra") || "";
        const login = `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/authorize?client_id=c&redirect_uri=${encodeURIComponent(redirect)}&response_type=code&scope=openid+profile+email&state=s${extra}`;
        if (u.searchParams.get("mode") === "302") {
          // ArgoCD's /auth/login answers with a server-side 302. Playwright does
          // not route the hop after a fulfilled 302, so this page ends on a DNS
          // error; what matters is the URL the browser went to.
          return route.fulfill({ status: 302, headers: { location: login } });
        }
        return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(login)})</script>` });
      }
      return route.fulfill({ contentType: "text/html", body: `<title>callback</title>${u.search}` });
    }
    if (u.hostname === "127.0.0.1" && u.port === "35001") {
      // The VPN client's local listener.
      return route.fulfill({ contentType: "text/html", body: `<title>Authentication successful</title>${u.search}` });
    }
    return route.abort();
  });

  let sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const store = (fn, arg) => sw.evaluate(fn, arg);
  const rules = () => store(() => chrome.declarativeNetRequest.getDynamicRules());
  const sites = async () => (await store(() => AAP.getPrefs())).sites;
  const setSite = (host, value) => store(([h, v]) => AAP.setSite(h, v), [host, value]);
  const setPrefs = (p) => store((p) => AAP.setPrefs(p), p);
  const settle = () => new Promise((r) => setTimeout(r, 400)); // let storage.onChanged → rule sync run

  const badge = () => store(() => chrome.action.getBadgeText({}));
  const clearBadge = () => store(() => chrome.action.setBadgeText({ text: "" }));

  /**
   * Start a sign-in and report what happened.
   * opts.pick: an account to click like a user if the picker stays up
   * r.saved: the ✓ showed on the toolbar icon (an account was saved)
   */
  async function run(name, startUrl, expect, opts = {}) {
    const page = await ctx.newPage();
    if (process.env.DEBUG) { page.on("console", (m) => console.log("      console:", m.text())); page.on("pageerror", (e) => console.log("      pageerror:", e.message)); page.on("framenavigated", (f) => f === page.mainFrame() && console.log("      nav:", f.url().slice(0, 120))); }
    const before = { pickers: log.pickerServed };
    await clearBadge();
    // Network-level view: sees every hop, including Chrome's internal redirect
    // that declarativeNetRequest uses and hops after a fulfilled 302.
    const sent = [];
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.enable");
    cdp.on("Network.requestWillBeSent", (e) => e.type === "Document" && sent.push(e.request.url));
    const t0 = Date.now();
    await page.goto(startUrl).catch(() => {});
    const landedOn = (u) => u.pathname === "/auth/callback" || u.pathname === "/";
    let landed = null;
    try {
      await page.waitForURL(landedOn, { timeout: opts.pick ? 1500 : 3000 });
      landed = new URL(page.url());
    } catch {}
    let userPicked = false;
    if (!landed && opts.pick) {
      await page.click(`[data-test-id="${opts.pick}"]`);
      userPicked = true;
      try {
        await page.waitForURL(landedOn, { timeout: 3000 });
        landed = new URL(page.url());
      } catch {}
    }
    const ms = Date.now() - t0;
    if (landed) await page.waitForTimeout(300); // let the learn message land
    const saved = (await badge()) === "✓";
    // The last hop to Microsoft is what Microsoft actually receives.
    const loginUrl = sent.filter((n) => n.startsWith("https://login.microsoftonline.com/")).pop();
    const r = {
      hintSent: loginUrl ? new URL(loginUrl).searchParams.get("login_hint") : null,
      pickerShown: log.pickerServed > before.pickers,
      result: landed ? (userPicked ? "user picked" : landed.searchParams.get("code")) : "stayed on picker",
      account: landed ? landed.searchParams.get("account") : null,
      saved,
      ms,
    };
    const ok = Object.entries(expect).every(([k, v]) => r[k] === v);
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}\n      ${JSON.stringify(r)}${ok ? "" : "\n      expected " + JSON.stringify(expect)}`);
    await page.close();
    return ok;
  }

  const results = [];
  const check = (name, ok, detail) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "\n      " + detail : ""}`);
    results.push(ok);
  };
  const start = (host, q = "") => `https://${host}/start${q}`;
  const ARGO = "argocd.apps.contoso.com";
  const PARTNER_APP = "partner.apps.contoso.com";
  const HR = "hr.contoso.com";

  console.log("rules at install:", (await rules()).length);

  results.push(await run("1. first sign-in: picker stays up, nothing is guessed", start(ARGO),
    { hintSent: null, pickerShown: true, result: "stayed on picker" }));
  results.push(await run("2. user picks xd: signed in, ✓ on the toolbar icon", start(ARGO),
    { pickerShown: true, result: "user picked", account: XD, saved: true }, { pick: XD }));
  await settle();
  check("   learned for argocd", (await sites())[ARGO] === XD, JSON.stringify(await sites()));

  results.push(await run("3. next sign-in: login_hint added, picker never shown, nothing new saved", start(ARGO),
    { hintSent: XD, pickerShown: false, result: "hinted", account: XD, saved: false }));
  results.push(await run("3b. server-side 302 (like ArgoCD /auth/login): hint added on the redirect hop", start(ARGO, "?mode=302"),
    { hintSent: XD }));

  results.push(await run("4. another digital site is not guessed from argocd", start(PARTNER_APP),
    { hintSent: null, pickerShown: true, result: "stayed on picker" }));
  results.push(await run("5. partner site: user picks the partner account", start(PARTNER_APP),
    { result: "user picked", account: PARTNER, saved: true }, { pick: PARTNER }));
  await settle();
  results.push(await run("6. partner site now signs in with its own account", start(PARTNER_APP),
    { hintSent: PARTNER, pickerShown: false, result: "hinted", account: PARTNER }));
  results.push(await run("6b. ...and argocd still with xd", start(ARGO), { hintSent: XD, account: XD }));

  results.push(await run("7. contoso.com app: user picks the ID account", start(HR),
    { result: "user picked", account: ID, saved: true }, { pick: ID }));
  await settle();
  check("   learned hr.contoso.com", (await sites())[HR] === ID);
  await setSite(HR, null); await settle(); // popup ⋯ → "pick another account"
  results.push(await run("8. after undo: picker again", start(HR), { hintSent: null, pickerShown: true, result: "stayed on picker" }));
  results.push(await run("9. pick again on hr.contoso.com", start(HR), { result: "user picked", account: ID }, { pick: ID }));
  await settle();
  results.push(await run("9b. hr.contoso.com hinted", start(HR), { hintSent: ID, pickerShown: false, account: ID }));

  results.push(await run("10. prompt=select_account: no hint, learned account auto-picked", start(ARGO, "?extra=" + encodeURIComponent("&prompt=select_account")),
    { hintSent: null, pickerShown: true, result: "picked", account: XD, saved: false }));

  const AZURE = "?redirect=" + encodeURIComponent("https://portal.azure.com/auth/callback");
  await setPrefs({ onlyDomains: ["contoso.com"] }); await settle();
  results.push(await run("11. limited to contoso.com: another site is untouched, and a pick there is not learned", start(ARGO, AZURE),
    { hintSent: null, pickerShown: true, result: "user picked", saved: false }, { pick: XD }));
  await settle();
  check("   nothing learned for portal.azure.com", !("portal.azure.com" in (await sites())));
  check("   contoso.com sites still skip with the limit on", (await rules()).length > 0);
  await setPrefs({ onlyDomains: [] }); await settle();
  results.push(await run("11b. no limit (default): any site is learned", start(ARGO, AZURE),
    { result: "user picked", account: ID, saved: true }, { pick: ID }));
  results.push(await run("11c. ...and skips the picker next time", start(ARGO, AZURE), { hintSent: ID, pickerShown: false, account: ID }));
  await setSite("portal.azure.com", null); await settle();

  await setSite(ARGO, "manual"); await settle();
  results.push(await run("12. argocd set to manual: no hint, no auto-pick", start(ARGO),
    { hintSent: null, pickerShown: true, result: "stayed on picker" }));
  results.push(await run("12b. a pick on a manual site is not learned", start(ARGO), { result: "user picked", saved: false }, { pick: ID }));
  await settle();
  check("   argocd still manual", (await sites())[ARGO] === "manual");
  results.push(await run("12c. other sites keep skipping", start(PARTNER_APP), { hintSent: PARTNER, pickerShown: false }));

  const LONG = "internal-my-load-balancer-1234567890.us-west-2.elb.apps.contoso.com"; // 68 chars: over the RE2 budget
  await setSite(LONG, XD); await settle();
  results.push(await run("12d. a site with a very long name doesn't turn off skipping elsewhere", start(PARTNER_APP), { hintSent: PARTNER, pickerShown: false }));
  results.push(await run("12e. ...and that site gets its account clicked on the picker", start(LONG), { hintSent: null, pickerShown: true, result: "picked", account: XD }));
  await setSite(LONG, null);

  await setSite(ARGO, XD); await settle();

  await setSite(HR, "gone.user@contoso.com"); await settle();
  const PICKER = "?extra=" + encodeURIComponent("&prompt=select_account"); // the site asks for the picker
  results.push(await run("14. learned account not on the picker: left to the user", start(HR, PICKER),
    { pickerShown: true, result: "stayed on picker" }));
  results.push(await run("14b. ...and what the user picks replaces it", start(HR, PICKER), { result: "user picked", account: ID }, { pick: ID }));
  await settle();
  check("   hr.contoso.com relearned", (await sites())[HR] === ID);

  // AWS VPN Client: the app opens Microsoft's SAML page directly; the answer goes to http://127.0.0.1:35001.
  const VPN = "127.0.0.1:35001";
  const vpnXml = `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="_v" Version="2.0" AssertionConsumerServiceURL="http://${VPN}" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"><saml:Issuer xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">urn:amazon:webservices:clientvpn</saml:Issuer></samlp:AuthnRequest>`;
  const vpnLogin = `https://login.microsoftonline.com/${TENANT}/saml2?SAMLRequest=${encodeURIComponent(zlib.deflateRawSync(Buffer.from(vpnXml)).toString("base64"))}&RelayState=x`;
  results.push(await run("17. VPN client (SAML to 127.0.0.1:35001): first time, the user's pick is saved", vpnLogin,
    { pickerShown: true, result: "user picked", account: PARTNER, saved: true }, { pick: PARTNER }));
  await settle();
  check("   learned 127.0.0.1:35001", (await sites())[VPN] === PARTNER, JSON.stringify(await sites()));
  check("   no login_hint rule for it", !(await rules()).some((r) => r.condition.regexFilter.includes("127")));
  results.push(await run("17b. ...next time the saved account is clicked", vpnLogin,
    { hintSent: null, pickerShown: true, result: "picked", account: PARTNER, saved: false }));
  {
    const page = await ctx.newPage();
    const closed = new Promise((r) => page.once("close", () => r(true)));
    await page.goto(vpnLogin).catch(() => {});
    const t0 = Date.now();
    const ok = await Promise.race([closed, new Promise((r) => setTimeout(() => r(false), 6000))]);
    check("17c. ...and the local \"signed in\" tab closes by itself", ok, `after ${Date.now() - t0} ms`);
    if (!ok) await page.close();
  }
  {
    // An ordinary site's tab is never closed.
    const page = await ctx.newPage();
    await page.goto(start(PARTNER_APP)).catch(() => {});
    await page.waitForTimeout(2500);
    check("17d. a normal site's tab stays open", !page.isClosed());
    await page.close();
  }
  {
    // A local port that isn't on the list (a dev server) is never closed.
    await setPrefs({ closeLocalPorts: [3000] }); await settle();
    const page = await ctx.newPage();
    await page.goto(vpnLogin).catch(() => {});
    await page.waitForTimeout(3000);
    check("17e. a local port not on the list: its tab stays open", !page.isClosed(), page.isClosed() ? "closed" : page.url());
    if (!page.isClosed()) await page.close();
    await setPrefs({ closeLocalPorts: null }); await settle();
  }

  await setPrefs({ enabled: false }); await settle();
  results.push(await run("15. extension switched off: nothing happens", start(ARGO), { hintSent: null, pickerShown: true, result: "stayed on picker" }));

  const migrated = await store(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ enabled: true, skipPicker: true, blockedHosts: ["grafana.apps.contoso.com"], hintEmail: "xd.a@contoso.com", delayMs: 300 });
    await AAP.setPrefs({});
    return chrome.storage.local.get(null);
  });
  check("16. older storage migrates: blocked → manual, old keys (incl. skip switch) removed",
    JSON.stringify(migrated) === JSON.stringify({ closeLocalPorts: [35001], enabled: true, onlyDomains: [], sites: { "grafana.apps.contoso.com": "manual" } }),
    JSON.stringify(migrated));

  await ctx.close();
  fs.rmSync(userDir, { recursive: true, force: true });
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} passed`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
