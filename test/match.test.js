const test = require("node:test");
const assert = require("node:assert/strict");
const m = require("../src/lib/match.js");
const { TEAM_CONFIG } = require("../src/lib/team-config.js");

test("ships with no domain limit: every site", () => {
  assert.deepEqual([...TEAM_CONFIG.defaultOnlyDomains], []);
});

test("inScope: empty list is every site; otherwise the domains and their subdomains", () => {
  assert.ok(m.inScope("portal.azure.com", []));
  assert.ok(m.inScope("portal.azure.com", undefined));
  assert.ok(m.inScope("app.apps.contoso.com", ["contoso.com"]));
  assert.ok(m.inScope("contoso.com", ["contoso.com"]));
  assert.ok(!m.inScope("evilcontoso.com", ["contoso.com"]));
  assert.ok(m.inScope("x.fabrikam.com", ["contoso.com", "fabrikam.com"]));
  assert.ok(!m.inScope("", []));
});

test("normalizeDomain: plain, wildcard or URL; null for junk", () => {
  assert.equal(m.normalizeDomain("Contoso.com"), "contoso.com");
  assert.equal(m.normalizeDomain("*.contoso.com"), "contoso.com");
  assert.equal(m.normalizeDomain("https://app.contoso.com/x"), "app.contoso.com");
  assert.equal(m.normalizeDomain("not a domain"), null);
});

test("hostMatchesSuffix respects the dot boundary", () => {
  assert.ok(m.hostMatchesSuffix("apps.contoso.com", "apps.contoso.com"));
  assert.ok(m.hostMatchesSuffix("app.apps.contoso.com", "apps.contoso.com"));
  assert.ok(m.hostMatchesSuffix("A.B.Apps.Contoso.COM.", "apps.contoso.com"));
  assert.ok(!m.hostMatchesSuffix("evilapps.contoso.com", "apps.contoso.com"));
  assert.ok(!m.hostMatchesSuffix("apps.contoso.com.evil.com", "apps.contoso.com"));
  assert.ok(!m.hostMatchesSuffix("contoso.com", "apps.contoso.com"));
  assert.ok(!m.hostMatchesSuffix("", "apps.contoso.com"));
});

test("normalizeSitePattern accepts hosts, URLs and wildcards", () => {
  assert.equal(m.normalizeSitePattern(" App.Apps.contoso.com "), "app.apps.contoso.com");
  assert.equal(m.normalizeSitePattern("https://app.apps.contoso.com/x?y=1"), "app.apps.contoso.com");
  assert.equal(m.normalizeSitePattern("app.apps.contoso.com/path"), "app.apps.contoso.com");
  assert.equal(m.normalizeSitePattern("app.apps.contoso.com:8443"), "app.apps.contoso.com");
  assert.equal(m.normalizeSitePattern("*.x.apps.contoso.com"), "*.x.apps.contoso.com");
  assert.equal(m.normalizeSitePattern(""), null);
  assert.equal(m.normalizeSitePattern("not a host"), null);
  assert.equal(m.normalizeSitePattern("localhost"), null);
});

test("lookupSite: exact first, then the most specific wildcard", () => {
  const sites = {
    "a.apps.contoso.com": "xd.a@contoso.com",
    "*.x.apps.contoso.com": "manual",
    "*.apps.contoso.com": "manual",
    "y.x.apps.contoso.com": "123456789@fabrikam.com",
  };
  assert.deepEqual(m.lookupSite("A.apps.contoso.com", sites), { pattern: "a.apps.contoso.com", value: "xd.a@contoso.com" });
  assert.equal(m.lookupSite("y.x.apps.contoso.com", sites).value, "123456789@fabrikam.com");
  assert.equal(m.lookupSite("z.x.apps.contoso.com", sites).pattern, "*.x.apps.contoso.com");
  assert.equal(m.lookupSite("x.apps.contoso.com", sites).pattern, "*.x.apps.contoso.com");
  assert.equal(m.lookupSite("other.apps.contoso.com", sites).pattern, "*.apps.contoso.com");
  assert.equal(m.lookupSite("app.contoso.com", sites), null);
  assert.equal(m.lookupSite("b.a.apps.contoso.com", { "a.apps.contoso.com": "manual" }), null);
  assert.equal(m.lookupSite("ax.apps.contoso.com", { "*.x.apps.contoso.com": "manual" }), null);
});

test("pickAccount finds exactly the learned account", () => {
  const tiles = [{ email: "xd.someone01@contoso.com" }, { email: "123456789@contoso.com" }, { email: "123456789@fabrikam.com" }];
  assert.equal(m.pickAccount(tiles, "123456789@fabrikam.com").email, "123456789@fabrikam.com");
  assert.equal(m.pickAccount(tiles, "XD.Someone01@contoso.com").email, "xd.someone01@contoso.com");
  assert.equal(m.pickAccount(tiles, "someone-else@contoso.com"), null);
  assert.equal(m.pickAccount(tiles, ""), null);
});

test("isUsableEmail allows only URL-safe addresses", () => {
  assert.ok(m.isUsableEmail("xd.some.user01@contoso.com"));
  assert.ok(m.isUsableEmail("123456789@fabrikam.com"));
  assert.ok(!m.isUsableEmail("XD.a@contoso.com")); // stored lower-case only
  assert.ok(!m.isUsableEmail("xd.a@contoso.com&prompt=login"));
  assert.ok(!m.isUsableEmail("a+b@contoso.com"));
  assert.ok(!m.isUsableEmail("manual"));
});

test("extractEmails", () => {
  assert.deepEqual(m.extractEmails("Some Name xd.SomeUser01@contoso.com Signed in"), ["xd.someuser01@contoso.com"]);
  assert.deepEqual(m.extractEmails("Use another account"), []);
  assert.equal(m.extractEmails("a@x.com b@y.com").length, 2);
});

test("decide", () => {
  const config = TEAM_CONFIG;
  const prefs = { enabled: true, sites: { "app.apps.contoso.com": "xd.a@contoso.com", "hr.contoso.com": "123@contoso.com", "*.lab.contoso.com": "manual" } };
  const d = (originHost, p = prefs) => m.decide({ originHost, prefs: p, config });
  assert.deepEqual(d("app.apps.contoso.com"), { action: "pick", email: "xd.a@contoso.com" });
  assert.deepEqual(d("hr.contoso.com"), { action: "pick", email: "123@contoso.com" });
  assert.deepEqual(d("new.apps.contoso.com"), { action: "learn" });
  assert.deepEqual(d("contoso.com"), { action: "learn" });
  assert.equal(d("x.lab.contoso.com").reason, "manual");
  assert.deepEqual(d("portal.azure.com"), { action: "learn" }); // no domain limit: every site
  const limited = { ...prefs, onlyDomains: ["contoso.com"] };
  assert.equal(d("portal.azure.com", limited).reason, "out-of-scope");
  assert.equal(d("evilcontoso.com", limited).reason, "out-of-scope");
  assert.deepEqual(d("new.apps.contoso.com", limited), { action: "learn" });
  assert.equal(d(null).reason, "unknown-origin");
  assert.equal(d("app.apps.contoso.com", { ...prefs, enabled: false }).reason, "disabled");
});

test("loopback sites keep their port", () => {
  assert.equal(m.normalizeSitePattern("127.0.0.1:35001"), "127.0.0.1:35001");
  assert.equal(m.normalizeSitePattern("http://127.0.0.1:35001/auth"), "127.0.0.1:35001");
  assert.equal(m.normalizeSitePattern("LOCALHOST:8400"), "localhost:8400");
  assert.equal(m.normalizeSitePattern("127.0.0.1:0"), null);
  assert.equal(m.normalizeSitePattern("127.0.0.1:99999"), null);
  assert.equal(m.normalizeSitePattern("localhost"), null);
  // Other hosts still drop the port, as before.
  assert.equal(m.normalizeSitePattern("ops.contoso.com:8443"), "ops.contoso.com");
  const sites = { "127.0.0.1:35001": "dana@contoso.com" };
  assert.deepEqual(m.lookupSite("127.0.0.1:35001", sites), { pattern: "127.0.0.1:35001", value: "dana@contoso.com" });
  assert.equal(m.lookupSite("127.0.0.1:35002", sites), null);
});

test("inScope ignores a loopback site's port", () => {
  assert.ok(m.inScope("127.0.0.1:35001", []));
  assert.ok(m.inScope("127.0.0.1:35001", ["127.0.0.1"]));
  assert.ok(!m.inScope("127.0.0.1:35001", ["contoso.com"]));
});

test("loopbackPort and normalizePort", () => {
  const { loopbackPort, normalizePort } = require("../src/lib/match.js");
  assert.equal(loopbackPort("127.0.0.1:35001"), 35001);
  assert.equal(loopbackPort("localhost:3000"), 3000);
  assert.equal(loopbackPort("app.contoso.com"), null);
  assert.equal(normalizePort("35001"), 35001);
  assert.equal(normalizePort(443), 443);
  for (const bad of ["", "0", "65536", "3e3", "-1", "80a", null]) assert.equal(normalizePort(bad), null, String(bad));
});
