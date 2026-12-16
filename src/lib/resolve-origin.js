/**
 * Work out which application a Microsoft sign-in page was opened for, from
 * the sign-in URL itself:
 *   - OIDC / OAuth2:  redirect_uri
 *   - WS-Federation:  wreply
 *   - SAML redirect:  SAMLRequest (base64 + raw deflate) → AssertionConsumerServiceURL
 *
 * Sites are https hosts. The one exception is a SAML return address on this
 * computer (http://127.0.0.1:<port> or http://localhost:<port>), which desktop
 * apps such as the AWS VPN Client use: that site is "127.0.0.1:35001". Its port
 * is part of the name, since a SAML return address is registered exactly with
 * Microsoft. OAuth loopback redirects are not accepted: their ports are random
 * per sign-in (RFC 8252), so they would never match twice.
 *
 * Pure apart from atob / DecompressionStream, which exist in both browsers
 * and in Node 18+.
 */
(function (root) {
  /** Host of an https URL, or null. */
  function hostFromUrl(value) {
    if (!value) return null;
    try {
      const u = new URL(value);
      return u.protocol === "https:" ? u.hostname.toLowerCase() : null;
    } catch {
      return null;
    }
  }

  const LOOPBACK = ["127.0.0.1", "localhost"];

  /** "127.0.0.1:35001" for http://127.0.0.1:35001/…, or null. */
  function loopbackSiteFromUrl(value) {
    if (!value) return null;
    try {
      const u = new URL(value);
      const host = u.hostname.toLowerCase();
      if (u.protocol !== "http:" || !LOOPBACK.includes(host)) return null;
      return `${host}:${u.port || "80"}`;
    } catch {
      return null;
    }
  }

  /** The site of a page or return address: an https host, or a loopback "host:port". */
  function siteFromUrl(value) {
    return hostFromUrl(value) || loopbackSiteFromUrl(value);
  }

  function base64ToBytes(b64) {
    const clean = String(b64).replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    const padded = clean + "===".slice((clean.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function inflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return await new Response(stream).text();
  }

  /** Decode a SAMLRequest value to its XML, or null. */
  async function decodeSamlRequest(value) {
    let bytes;
    try {
      bytes = base64ToBytes(value);
    } catch {
      return null;
    }
    // HTTP-Redirect binding: deflated. HTTP-POST binding: plain base64.
    try {
      const xml = await inflateRaw(bytes);
      if (xml.includes("<")) return xml;
    } catch {
      /* not deflated */
    }
    const plain = new TextDecoder().decode(bytes);
    return plain.trimStart().startsWith("<") ? plain : null;
  }

  function acsUrlFromSamlXml(xml) {
    const m = /AssertionConsumerServiceURL\s*=\s*["']([^"']+)["']/i.exec(xml || "");
    if (!m) return null;
    return m[1].replace(/&amp;/g, "&");
  }

  /**
   * Candidate app hosts named by a sign-in URL, most reliable first.
   * Hosts are returned as-is (including Microsoft's own); the caller skips those.
   */
  async function hostsFromLoginUrl(href) {
    let url;
    try {
      url = new URL(href);
    } catch {
      return [];
    }
    const params = url.searchParams;
    const hosts = [];
    const push = (h) => {
      if (h && !hosts.includes(h)) hosts.push(h);
    };

    push(hostFromUrl(params.get("redirect_uri")));
    push(hostFromUrl(params.get("wreply")));

    const saml = params.get("SAMLRequest");
    if (saml) {
      const xml = await decodeSamlRequest(saml);
      push(siteFromUrl(acsUrlFromSamlXml(xml)));
    }
    return hosts;
  }

  /**
   * Resolve the originating app host. URL parameters and the referrer are
   * authoritative: if either names a non-Microsoft host, that is the answer
   * even when it is out of scope (fail closed). Only when neither names one
   * is the tab-history fallback consulted.
   *
   * @returns {Promise<{host: string|null, source: string}>}
   */
  async function resolveOrigin({ href, referrer, loginHosts, tabFallback }) {
    const isLogin = (h) => (loginHosts || []).includes(h);

    for (const h of await hostsFromLoginUrl(href)) {
      if (!isLogin(h)) return { host: h, source: "url" };
    }
    const ref = hostFromUrl(referrer);
    if (ref && !isLogin(ref)) return { host: ref, source: "referrer" };

    if (tabFallback) {
      const h = await tabFallback();
      if (h) return { host: h, source: "tab" };
    }
    return { host: null, source: "none" };
  }

  const api = { hostFromUrl, loopbackSiteFromUrl, siteFromUrl, decodeSamlRequest, acsUrlFromSamlXml, hostsFromLoginUrl, resolveOrigin };
  root.AAP = Object.assign(root.AAP || {}, api);
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
