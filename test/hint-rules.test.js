const test = require("node:test");
const assert = require("node:assert/strict");
require("../src/lib/match.js"); // AAP.isUsableEmail etc.
const { buildHintRules, applyRulesForTest } = require("../src/lib/hint-rules.js");
const { TEAM_CONFIG: config } = require("../src/lib/team-config.js");

const EMAIL = "xd.someuser01@contoso.com";
const PARTNER = "123456789@fabrikam.com";
const SITES = {
  "argocd.apps.contoso.com": EMAIL,
  "app.apps.contoso.com": EMAIL,
  "apps.contoso.com": EMAIL,
  "partner.apps.contoso.com": PARTNER,
  "lab.apps.contoso.com": "manual",
};
const prefs = (over = {}) => ({ enabled: true, sites: SITES, ...over });
const T = "00000000-0000-0000-0000-000000000000";
const auth = (redirect, extra = "") =>
  `https://login.microsoftonline.com/${T}/oauth2/v2.0/authorize?client_id=abc&redirect_uri=${encodeURIComponent(redirect)}&response_type=code&scope=openid+profile+email&state=xyz${extra}`;
const hinted = (url) => new URL(url).searchParams.get("login_hint");

test("adds login_hint for an in-scope redirect_uri (ArgoCD-shaped URL)", () => {
  const out = applyRulesForTest(buildHintRules({ prefs: prefs(), config }), auth("https://argocd.apps.contoso.com/auth/callback"));
  assert.equal(hinted(out), EMAIL);
  // everything else is kept
  const u = new URL(out);
  assert.equal(u.searchParams.get("state"), "xyz");
  assert.equal(u.searchParams.get("redirect_uri"), "https://argocd.apps.contoso.com/auth/callback");
});

test("each site gets its own account", () => {
  const rules = buildHintRules({ prefs: prefs(), config });
  assert.equal(hinted(applyRulesForTest(rules, auth("https://partner.apps.contoso.com/cb"))), PARTNER);
  assert.equal(hinted(applyRulesForTest(rules, auth("https://app.apps.contoso.com/cb"))), EMAIL);
});

test("sites with nothing learned, manual sites and subdomains of learned sites get no hint", () => {
  const rules = buildHintRules({ prefs: prefs(), config });
  for (const r of ["https://new.apps.contoso.com/cb", "https://lab.apps.contoso.com/cb", "https://sub.app.apps.contoso.com/cb", "https://xapp.apps.contoso.com/cb"]) {
    assert.equal(hinted(applyRulesForTest(rules, auth(r))), null, r);
  }
});

test("matches variants: port, no path, query, v1 endpoint, login.microsoft.com, unencoded, lowercase hex, upper case", () => {
  const rules = buildHintRules({ prefs: prefs(), config });
  const urls = [
    auth("https://apps.contoso.com/"),
    auth("https://app.apps.contoso.com:8443/cb"),
    auth("https://app.apps.contoso.com"),
    auth("https://app.apps.contoso.com?x=1"),
    `https://login.microsoftonline.com/common/oauth2/authorize?redirect_uri=${encodeURIComponent("https://app.apps.contoso.com/")}`,
    `https://login.microsoft.com/${T}/oauth2/v2.0/authorize?redirect_uri=${encodeURIComponent("https://app.apps.contoso.com/")}`,
    `https://login.microsoftonline.com/${T}/oauth2/v2.0/authorize?redirect_uri=https://app.apps.contoso.com/cb&state=1`,
    `https://login.microsoftonline.com/${T}/oauth2/v2.0/authorize?redirect_uri=https%3a%2f%2fapp.apps.contoso.com%2fcb`,
    `https://login.microsoftonline.com/${T}/oauth2/v2.0/authorize?client_id=1&redirect_uri=https%3A%2F%2FAPP.Apps.Contoso.COM%2Fcb`,
  ];
  for (const url of urls) assert.equal(hinted(applyRulesForTest(rules, url)), EMAIL, url);
});

test("never touches out-of-scope or lookalike redirect_uris", () => {
  const rules = buildHintRules({ prefs: prefs(), config });
  for (const r of [
    "https://portal.azure.com/",
    "https://apps.contoso.com.evil.com/",
    "https://evilapps.contoso.com/",
    "https://app.apps.contoso.com.evil.com/",
    "http://app.apps.contoso.com/",
    "https://evil.com/?next=https://app.apps.contoso.com/",
  ]) {
    assert.equal(hinted(applyRulesForTest(rules, auth(r))), null, r);
  }
  // redirect_uri mentioned only inside another param's value
  const sneaky = `https://login.microsoftonline.com/${T}/oauth2/v2.0/authorize?state=redirect_uri%3Dhttps%3A%2F%2Fa.apps.contoso.com&redirect_uri=${encodeURIComponent("https://evil.com/")}`;
  assert.equal(hinted(applyRulesForTest(rules, sneaky)), null);
});

test("never touches sign-out, SAML, or other hosts", () => {
  const rules = buildHintRules({ prefs: prefs(), config });
  const r = encodeURIComponent("https://app.apps.contoso.com/");
  for (const url of [
    `https://login.microsoftonline.com/${T}/oauth2/v2.0/logout?post_logout_redirect_uri=${r}`,
    `https://login.microsoftonline.com/${T}/oauth2/logout?post_logout_redirect_uri=${r}`,
    `https://login.microsoftonline.com/${T}/saml2?SAMLRequest=abc&RelayState=${r}`,
    `https://login.live.com/${T}/oauth2/v2.0/authorize?redirect_uri=${r}`,
    `https://evil.example/login.microsoftonline.com/oauth2/v2.0/authorize?redirect_uri=${r}`,
  ]) {
    assert.equal(hinted(applyRulesForTest(rules, url)), null, url);
  }
});

test("leaves URLs that already have login_hint / prompt / id_token_hint", () => {
  const rules = buildHintRules({ prefs: prefs(), config });
  const app = "https://app.apps.contoso.com/cb";
  assert.equal(hinted(applyRulesForTest(rules, auth(app, "&login_hint=other@contoso.com"))), "other@contoso.com");
  for (const extra of ["&prompt=select_account", "&prompt=login", "&prompt=none", "&id_token_hint=abc"]) {
    assert.equal(hinted(applyRulesForTest(rules, auth(app, extra))), null, extra);
  }
  // after our own redirect the URL has login_hint, so it is not redirected again
  const once = applyRulesForTest(rules, auth(app));
  assert.equal(applyRulesForTest(rules, once), once);
});

test("no rules when switched off or nothing usable learned", () => {
  assert.deepEqual(buildHintRules({ prefs: prefs({ enabled: false }), config }), []);
  assert.deepEqual(buildHintRules({ prefs: prefs({ sites: {} }), config }), []);
  assert.deepEqual(buildHintRules({ prefs: prefs({ sites: { "a.contoso.com": "manual" } }), config }), []);
  assert.deepEqual(buildHintRules({ prefs: prefs({ sites: { "a.contoso.com": "a+b@contoso.com" } }), config }), []);
  assert.deepEqual(buildHintRules({ prefs: prefs({ sites: { "app.example.com": EMAIL }, onlyDomains: ["contoso.com"] }), config }), []);
});

test("any site gets a rule when there is no domain limit", () => {
  const rules = buildHintRules({ prefs: prefs({ sites: { "app.example.com": EMAIL } }), config });
  assert.equal(rules.filter((r) => r.action.type === "redirect").length, config.loginHosts.length);
});

test("rule ids are unique and every regex compiles", () => {
  const rules = buildHintRules({ prefs: prefs(), config });
  // per login host: one allow rule + one redirect rule per learned site
  assert.equal(rules.length, config.loginHosts.length * (1 + 4));
  assert.equal(new Set(rules.map((r) => r.id)).size, rules.length);
  for (const r of rules) assert.doesNotThrow(() => new RegExp(r.condition.regexFilter));
});

test("loopback SAML sites get no login_hint rule (they are clicked on the picker)", () => {
  const rules = buildHintRules({
    prefs: prefs({ onlyDomains: [], sites: { "127.0.0.1:35001": EMAIL } }),
    config,
  });
  assert.deepEqual(rules, []);
});
