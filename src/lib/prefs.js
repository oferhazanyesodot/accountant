/**
 * Personal preferences, kept in chrome.storage.local: this browser profile
 * only, never synced, never sent anywhere.
 */
(function (root) {
  const DEFAULT_PREFS = Object.freeze({
    enabled: true,
    /**
     * Per site: the account learned there, or "manual" (always let me pick).
     * Learned entries are exact hosts; "manual" may also be "*.host".
     */
    sites: Object.freeze({}),
    /** Only learn and pick on these domains (and their subdomains); empty = every site. */
    onlyDomains: null, // null → TEAM_CONFIG.defaultOnlyDomains
    /** "Close the tab after a local sign-in" applies only to these ports. */
    closeLocalPorts: null, // null → TEAM_CONFIG.defaultCloseLocalPorts
  });
  /** Keys from older versions, folded into `sites` or dropped, then removed. */
  const LEGACY_KEYS = ["blockedHosts", "hintEmail", "delayMs", "skipPicker"];

  function sanitizeSites(raw) {
    const { normalizeSitePattern, isUsableEmail, MANUAL } = root.AAP;
    const out = {};
    for (const [key, val] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
      const pattern = normalizeSitePattern(key);
      const value = String(val || "").trim().toLowerCase();
      if (!pattern) continue;
      if (value === MANUAL) out[pattern] = MANUAL;
      else if (!pattern.startsWith("*.") && isUsableEmail(value)) out[pattern] = value;
    }
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  }

  function sanitizePrefs(raw) {
    const p = { ...DEFAULT_PREFS, ...(raw || {}) };
    const sites = { ...(p.sites && typeof p.sites === "object" ? p.sites : {}) };
    // 1.x "blocked sites" become "always pick by hand". The 1.x single
    // learned account is dropped: accounts are now learned per site.
    for (const h of Array.isArray(p.blockedHosts) ? p.blockedHosts : []) {
      if (!(h in sites)) sites[h] = root.AAP.MANUAL;
    }
    const domains = Array.isArray(p.onlyDomains) ? p.onlyDomains : (root.AAP.TEAM_CONFIG && root.AAP.TEAM_CONFIG.defaultOnlyDomains) || [];
    const ports = Array.isArray(p.closeLocalPorts)
      ? p.closeLocalPorts
      : (root.AAP.TEAM_CONFIG && root.AAP.TEAM_CONFIG.defaultCloseLocalPorts) || [];
    return {
      enabled: p.enabled !== false,
      sites: sanitizeSites(sites),
      onlyDomains: [...new Set(domains.map(root.AAP.normalizeDomain).filter(Boolean))].sort(),
      closeLocalPorts: [...new Set(ports.map(root.AAP.normalizePort).filter(Boolean))].sort((a, b) => a - b),
    };
  }

  async function getPrefs() {
    return sanitizePrefs(await chrome.storage.local.get([...Object.keys(DEFAULT_PREFS), "blockedHosts"]));
  }

  async function setPrefs(patch) {
    const next = sanitizePrefs({ ...(await getPrefs()), ...patch });
    await chrome.storage.local.set(next);
    // Once written in the new shape, old keys must go, or a removed entry
    // would come back from them on the next read.
    await chrome.storage.local.remove(LEGACY_KEYS);
    return next;
  }

  /** Set one site's value (an email or "manual"); null removes it. */
  async function setSite(pattern, value) {
    const prefs = await getPrefs();
    const sites = { ...prefs.sites };
    if (value == null) delete sites[pattern];
    else sites[pattern] = value;
    return setPrefs({ sites });
  }

  /** "Always pick by hand" for user input; returns the pattern or null. */
  async function addManualSite(input) {
    const pattern = root.AAP.normalizeSitePattern(input);
    if (!pattern) return null;
    await setSite(pattern, root.AAP.MANUAL);
    return pattern;
  }

  /** Forget whatever applies to this host (exact entry or covering pattern). */
  async function forgetHost(host) {
    const entry = root.AAP.lookupSite(host, (await getPrefs()).sites);
    return entry ? setSite(entry.pattern, null) : getPrefs();
  }

  /** The file "export" writes: the site list and nothing else. */
  function exportSitesJson(prefs) {
    return JSON.stringify({ app: "accountant", version: 1, sites: prefs.sites }, null, 2) + "\n";
  }

  /**
   * Read an exported file (or a bare { host: value } object). Entries are
   * checked the same way as stored ones; anything unusable is dropped.
   * @returns {object} sites, possibly empty
   * @throws when the text is not JSON or has no site list
   */
  function parseSitesJson(text) {
    const data = JSON.parse(text);
    const raw = data && typeof data === "object" && !Array.isArray(data) ? (data.sites && typeof data.sites === "object" ? data.sites : data) : null;
    if (!raw || Array.isArray(raw)) throw new Error("no site list");
    return sanitizeSites(raw);
  }

  /** Add the imported sites that are not here yet; existing ones are kept as they are. */
  function mergeSites(current, imported) {
    const sites = { ...current };
    let added = 0;
    for (const [pattern, value] of Object.entries(imported)) {
      if (!(pattern in sites)) {
        sites[pattern] = value;
        added++;
      }
    }
    return { sites, added, skipped: Object.keys(imported).length - added };
  }

  async function importSitesJson(text) {
    const { sites, added, skipped } = mergeSites((await getPrefs()).sites, parseSitesJson(text));
    if (added) await setPrefs({ sites });
    return { added, skipped };
  }

  const api = {
    DEFAULT_PREFS,
    LEGACY_KEYS,
    sanitizePrefs,
    getPrefs,
    setPrefs,
    setSite,
    addManualSite,
    forgetHost,
    exportSitesJson,
    parseSitesJson,
    mergeSites,
    importSitesJson,
  };
  root.AAP = Object.assign(root.AAP || {}, api);
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
