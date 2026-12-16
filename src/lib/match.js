/**
 * Pure matching helpers: hosts, site patterns, accounts, and the decision of
 * what to do on the account picker. No browser APIs here, so everything is
 * unit-testable in Node.
 */
(function (root) {
  const EMAIL_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  /** Addresses we store and put in URLs: nothing that needs escaping. */
  const SAFE_EMAIL_RE = /^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
  /** Site value meaning "always let me pick on this site". */
  const MANUAL = "manual";
  /** A site on this computer, named with its port: "127.0.0.1:35001", "localhost:8400". */
  const LOOPBACK_PORT_RE = /^(127\.0\.0\.1|localhost):\d{1,5}$/;

  function normalizeHost(host) {
    return String(host || "").trim().toLowerCase().replace(/\.+$/, "");
  }

  /** True when host is the suffix itself or a subdomain of it (dot boundary). */
  function hostMatchesSuffix(host, suffix) {
    const h = normalizeHost(host);
    const s = normalizeHost(suffix).replace(/^\*?\./, "");
    if (!h || !s) return false;
    return h === s || h.endsWith("." + s);
  }

  function isAllowedHost(host, suffixes) {
    return (suffixes || []).some((s) => hostMatchesSuffix(host, s));
  }

  /** The "only on these domains" setting: empty means every site. A loopback site's port is ignored here. */
  function inScope(host, onlyDomains) {
    const h = normalizeHost(host).replace(LOOPBACK_PORT_RE, "$1");
    if (!h) return false;
    return !(onlyDomains && onlyDomains.length) || isAllowedHost(h, onlyDomains);
  }

  /** "contoso.com", "*.contoso.com", "https://x.contoso.com/…" → "contoso.com"; null if not a domain. */
  function normalizeDomain(input) {
    const p = normalizeSitePattern(input);
    return p ? p.replace(/^\*\./, "") : null;
  }

  /** "127.0.0.1:35001" and the like: a SAML return address on this computer. */
  function isLoopbackSite(site) {
    return LOOPBACK_PORT_RE.test(normalizeHost(site));
  }

  /** "127.0.0.1:35001" → 35001; null for anything that isn't a loopback site. */
  function loopbackPort(site) {
    return isLoopbackSite(site) ? Number(normalizeHost(site).split(":")[1]) : null;
  }

  /** A port number 1–65535 from user input ("35001", 35001), or null. */
  function normalizePort(value) {
    const s = String(value ?? "").trim();
    if (!/^\d{1,5}$/.test(s)) return null;
    const n = Number(s);
    return n >= 1 && n <= 65535 ? n : null;
  }

  function isLoginHost(host, loginHosts) {
    const h = normalizeHost(host);
    return (loginHosts || []).some((l) => normalizeHost(l) === h);
  }

  /**
   * Turn user input ("https://a.b.c/path", "a.b.c", "*.b.c") into a stored
   * site pattern: an exact host, or "*.host" for the host and its subdomains.
   * Returns null when the input is not a usable host.
   */
  function normalizeSitePattern(input) {
    let s = String(input || "").trim().toLowerCase();
    if (!s) return null;
    // A loopback site keeps its port: "http://127.0.0.1:35001/x" → "127.0.0.1:35001".
    const loop = /^(?:https?:\/\/)?(127\.0\.0\.1|localhost):(\d{1,5})(?:[/?#]|$)/.exec(s);
    if (loop) {
      const port = Number(loop[2]);
      return port >= 1 && port <= 65535 ? `${loop[1]}:${port}` : null;
    }
    let wildcard = false;
    if (s.startsWith("*.")) {
      wildcard = true;
      s = s.slice(2);
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//.test(s)) {
      try {
        s = new URL(s).hostname;
      } catch {
        return null;
      }
    } else {
      s = s.split(/[/?#:]/)[0];
    }
    s = normalizeHost(s);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) return null;
    return wildcard ? "*." + s : s;
  }

  /** "*.x.y" covers x.y and every subdomain; "x.y" covers exactly x.y. */
  function patternCovers(pattern, host) {
    const h = normalizeHost(host);
    const p = normalizeHost(pattern);
    if (!h || !p) return false;
    return p.startsWith("*.") ? hostMatchesSuffix(h, p.slice(2)) : p === h;
  }

  /**
   * The entry for a host in { pattern: email | "manual" }: the exact host
   * first, then the most specific "*." pattern that covers it.
   * @returns {{pattern: string, value: string} | null}
   */
  function lookupSite(host, sites) {
    const h = normalizeHost(host);
    if (!h || !sites) return null;
    if (Object.prototype.hasOwnProperty.call(sites, h)) return { pattern: h, value: sites[h] };
    let best = null;
    for (const [pattern, value] of Object.entries(sites)) {
      if (pattern.startsWith("*.") && patternCovers(pattern, h) && (!best || pattern.length > best.pattern.length)) {
        best = { pattern, value };
      }
    }
    return best;
  }

  function isUsableEmail(email) {
    return SAFE_EMAIL_RE.test(String(email || ""));
  }

  function extractEmails(text) {
    const found = String(text || "").match(EMAIL_RE) || [];
    return [...new Set(found.map((e) => e.toLowerCase()))];
  }

  /** The tile for exactly this account, or null if it is not on the picker. */
  function pickAccount(entries, email) {
    const want = String(email || "").toLowerCase();
    if (!want) return null;
    return (entries || []).find((e) => String(e.email || "").toLowerCase() === want) || null;
  }

  /**
   * What to do on the picker, given an already-resolved origin host:
   *   { action: "pick", email }  a learned account: click it
   *   { action: "learn" }        nothing learned yet: remember what the user picks
   *   { action: "none", reason } leave the page alone
   */
  function decide({ originHost, prefs }) {
    if (!prefs.enabled) return { action: "none", reason: "disabled" };
    if (!originHost) return { action: "none", reason: "unknown-origin" };
    if (!inScope(originHost, prefs.onlyDomains)) return { action: "none", reason: "out-of-scope" };
    const entry = lookupSite(originHost, prefs.sites);
    if (entry && entry.value === MANUAL) return { action: "none", reason: "manual" };
    if (entry) return { action: "pick", email: entry.value };
    return { action: "learn" };
  }

  const api = {
    MANUAL,
    normalizeHost,
    hostMatchesSuffix,
    isAllowedHost,
    inScope,
    isLoginHost,
    isLoopbackSite,
    loopbackPort,
    normalizePort,
    normalizeSitePattern,
    normalizeDomain,
    patternCovers,
    lookupSite,
    isUsableEmail,
    extractEmails,
    pickAccount,
    decide,
  };
  root.AAP = Object.assign(root.AAP || {}, api);
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
