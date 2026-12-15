const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const r = require("../src/lib/resolve-origin.js");
const { TEAM_CONFIG } = require("../src/lib/team-config.js");

const LOGIN = "https://login.microsoftonline.com/tenant-id";
const loginHosts = TEAM_CONFIG.loginHosts;

function samlRequest(acs, { deflate = true } = {}) {
  const xml =
    `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="_1" Version="2.0" ` +
    `AssertionConsumerServiceURL="${acs}" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST">` +
    `<saml:Issuer xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">urn:app</saml:Issuer></samlp:AuthnRequest>`;
  const bytes = deflate ? zlib.deflateRawSync(Buffer.from(xml)) : Buffer.from(xml);
  return bytes.toString("base64");
}

test("OIDC redirect_uri", async () => {
  const href = `${LOGIN}/oauth2/v2.0/authorize?client_id=x&redirect_uri=${encodeURIComponent("https://app.apps.contoso.com/auth/callback")}&response_type=code`;
  assert.deepEqual(await r.hostsFromLoginUrl(href), ["app.apps.contoso.com"]);
});

test("WS-Fed wreply", async () => {
  const href = `${LOGIN}/wsfed?wa=wsignin1.0&wtrealm=urn:x&wreply=${encodeURIComponent("https://ws.apps.contoso.com/")}`;
  assert.deepEqual(await r.hostsFromLoginUrl(href), ["ws.apps.contoso.com"]);
});

test("SAML redirect binding (deflated)", async () => {
  const href = `${LOGIN}/saml2?SAMLRequest=${encodeURIComponent(samlRequest("https://saml.apps.contoso.com/acs?a=1&amp;b=2"))}`;
  assert.deepEqual(await r.hostsFromLoginUrl(href), ["saml.apps.contoso.com"]);
});

test("SAML plain base64", async () => {
  const href = `${LOGIN}/saml2?SAMLRequest=${encodeURIComponent(samlRequest("https://p.apps.contoso.com/acs", { deflate: false }))}`;
  assert.deepEqual(await r.hostsFromLoginUrl(href), ["p.apps.contoso.com"]);
});

test("garbage SAMLRequest and non-https redirect are ignored", async () => {
  assert.deepEqual(await r.hostsFromLoginUrl(`${LOGIN}/saml2?SAMLRequest=%%%notbase64`), []);
  assert.deepEqual(await r.hostsFromLoginUrl(`${LOGIN}/saml2?SAMLRequest=aGVsbG8`), []);
  assert.deepEqual(await r.hostsFromLoginUrl(`${LOGIN}/authorize?redirect_uri=http%3A%2F%2Fapp.apps.contoso.com%2F`), []);
  assert.deepEqual(await r.hostsFromLoginUrl("not a url"), []);
});

test("resolveOrigin: URL wins, Microsoft hosts are skipped", async () => {
  const nested = `${LOGIN}/authorize?redirect_uri=${encodeURIComponent("https://login.microsoftonline.com/common/x")}`;
  const res = await r.resolveOrigin({
    href: nested,
    referrer: "https://app.apps.contoso.com/",
    loginHosts,
    tabFallback: async () => "tab.apps.contoso.com",
  });
  assert.deepEqual(res, { host: "app.apps.contoso.com", source: "referrer" });
});

test("resolveOrigin: an out-of-scope URL is final (no tab fallback)", async () => {
  const href = `${LOGIN}/authorize?redirect_uri=${encodeURIComponent("https://portal.azure.com/")}`;
  let fallbackCalled = false;
  const res = await r.resolveOrigin({
    href,
    referrer: "",
    loginHosts,
    tabFallback: async () => ((fallbackCalled = true), "app.apps.contoso.com"),
  });
  assert.deepEqual(res, { host: "portal.azure.com", source: "url" });
  assert.equal(fallbackCalled, false);
});

test("resolveOrigin: tab fallback only when nothing else names a host", async () => {
  const res = await r.resolveOrigin({
    href: `${LOGIN}/common/reprocess?ctx=abc`,
    referrer: "https://login.microsoftonline.com/",
    loginHosts,
    tabFallback: async () => "tab.apps.contoso.com",
  });
  assert.deepEqual(res, { host: "tab.apps.contoso.com", source: "tab" });

  const none = await r.resolveOrigin({ href: `${LOGIN}/x`, referrer: "", loginHosts });
  assert.deepEqual(none, { host: null, source: "none" });
});
