const test = require("node:test");
const assert = require("node:assert/strict");
require("../src/lib/match.js"); // registers AAP.normalizeSitePattern etc. on globalThis
require("../src/lib/team-config.js"); // AAP.TEAM_CONFIG defaults
const { sanitizePrefs, exportSitesJson, parseSitesJson, mergeSites } = require("../src/lib/prefs.js");

test("sanitizePrefs fills defaults", () => {
  assert.deepEqual(sanitizePrefs({}), { enabled: true, sites: {}, onlyDomains: [], closeLocalPorts: [35001] });
});

test("closeLocalPorts: numbers 1–65535, de-duplicated, sorted; not a list → the default", () => {
  assert.deepEqual(sanitizePrefs({ closeLocalPorts: ["35001", 8443, 35001, "0", "70000", "x", " 5000 "] }).closeLocalPorts, [5000, 8443, 35001]);
  assert.deepEqual(sanitizePrefs({ closeLocalPorts: [] }).closeLocalPorts, []);
  assert.deepEqual(sanitizePrefs({ closeLocalPorts: null }).closeLocalPorts, [35001]);
});

test("onlyDomains: normalized, de-duplicated, sorted, junk dropped", () => {
  assert.deepEqual(sanitizePrefs({ onlyDomains: ["*.Fabrikam.com", "contoso.com", "https://contoso.com/x", "no way"] }).onlyDomains, [
    "contoso.com",
    "fabrikam.com",
  ]);
});

test("sites: keys normalized, emails lower-cased, junk dropped, sorted", () => {
  const p = sanitizePrefs({
    sites: {
      "https://B.contoso.com/x": "XD.User@Contoso.COM",
      "a.contoso.com": "manual",
      "*.lab.contoso.com": "manual",
      "*.wild.contoso.com": "xd.user@contoso.com", // learned accounts are exact hosts only
      "junk host": "manual",
      "c.contoso.com": "not an email",
      "d.contoso.com": "a@b.il&prompt=login",
    },
  });
  assert.deepEqual(p.sites, { "*.lab.contoso.com": "manual", "a.contoso.com": "manual", "b.contoso.com": "xd.user@contoso.com" });
});

test("1.x prefs: blocked sites become manual, the single learned account is dropped", () => {
  const p = sanitizePrefs({ blockedHosts: ["argocd.apps.contoso.com", "*.x.apps.contoso.com"], hintEmail: "xd.a@contoso.com", delayMs: 300 });
  assert.deepEqual(p, {
    enabled: true,
    sites: { "*.x.apps.contoso.com": "manual", "argocd.apps.contoso.com": "manual" },
    onlyDomains: [],
    closeLocalPorts: [35001],
  });
});

test("a site already in the new shape wins over a legacy block", () => {
  const p = sanitizePrefs({ sites: { "a.contoso.com": "xd.a@contoso.com" }, blockedHosts: ["a.contoso.com"] });
  assert.equal(p.sites["a.contoso.com"], "xd.a@contoso.com");
});

test("enabled is only false when explicitly false; the old skip switch is dropped", () => {
  assert.equal(sanitizePrefs({ enabled: 0 }).enabled, true);
  assert.equal(sanitizePrefs({ enabled: false }).enabled, false);
  assert.equal("skipPicker" in sanitizePrefs({ skipPicker: false }), false);
});

test("export → import round trip", () => {
  const prefs = sanitizePrefs({ sites: { "a.contoso.com": "xd.a@contoso.com", "*.lab.contoso.com": "manual" } });
  const text = exportSitesJson(prefs);
  assert.equal(JSON.parse(text).app, "accountant");
  assert.deepEqual(parseSitesJson(text), prefs.sites);
});

test("import accepts a bare site object and drops bad entries", () => {
  assert.deepEqual(parseSitesJson('{"B.contoso.com":"XD.b@contoso.com","junk":"manual","c.contoso.com":"nope"}'), { "b.contoso.com": "xd.b@contoso.com" });
  assert.deepEqual(parseSitesJson('{"sites":{}}'), {});
});

test("import rejects what is not a site list", () => {
  for (const bad of ["not json", "[]", "null", '"x"', '{"sites":[1,2]}']) {
    assert.throws(() => parseSitesJson(bad), undefined, bad);
  }
});

test("merge adds only new sites and never overwrites", () => {
  const { sites, added, skipped } = mergeSites(
    { "a.contoso.com": "xd.a@contoso.com", "b.contoso.com": "manual" },
    { "a.contoso.com": "123@contoso.com", "b.contoso.com": "xd.b@contoso.com", "c.contoso.com": "123@fabrikam.com" }
  );
  assert.deepEqual(sites, { "a.contoso.com": "xd.a@contoso.com", "b.contoso.com": "manual", "c.contoso.com": "123@fabrikam.com" });
  assert.equal(added, 1);
  assert.equal(skipped, 2);
});
