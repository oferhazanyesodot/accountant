/**
 * declarativeNetRequest rules that add login_hint=<the account learned for
 * that site> to Microsoft /authorize URLs. With a hint for an account that is
 * already signed in, Microsoft skips the "Pick an account" screen entirely,
 * and the redirect happens before the request is sent, so there is no extra
 * round trip.
 *
 * Rules (higher priority wins):
 *   2  allow    URL already has login_hint / prompt / id_token_hint
 *   1  redirect redirect_uri is a site with a learned account → add its login_hint
 *
 * Only exact hosts get a redirect rule (learned sites are always exact), so
 * "manual" entries need no rule of their own: no learned account, no hint.
 *
 * Regexes use only syntax both RE2 (Chrome) and JS (Firefox) accept, and run
 * case-insensitively (isUrlFilterCaseSensitive: false), so %2F and %2f match.
 * Chrome compiles each regexFilter with RE2 and rejects any over 2KB of
 * memory, so the regex is kept short: the Microsoft host goes in
 * requestDomains rather than the regex, and there is one site per rule.
 * That leaves room for host names up to about 58 characters; a site with a
 * longer name gets no rule (the background drops it), and its saved account
 * is clicked on the picker instead.
 */
(function (root) {
  const RULE_ID_BASE = 1000;
  const RESOURCE_TYPES = ["main_frame", "sub_frame"];

  const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  /**
   * Regex for ?…&redirect_uri=https://<host>… (encoded or not). The path is
   * not checked: it costs RE2 memory that long host names need, and the other
   * sign-in endpoints use post_logout_redirect_uri, which [?&] rules out.
   */
  function redirectUriFor(hostRe) {
    return `[?&]redirect_uri=https(?::|%3a)(?:/|%2f){2}${hostRe}(?:[/:&#]|%2f|%3a|%3f|$)`;
  }

  /**
   * @returns {object[]} the full dynamic rule set; [] when skipping is off or
   * no site has a learned account yet.
   */
  function buildHintRules({ prefs, config }) {
    const { isUsableEmail, inScope, MANUAL } = root.AAP;
    if (!prefs.enabled) return [];
    const learned = Object.entries(prefs.sites || {}).filter(
      ([pattern, email]) =>
        email !== MANUAL &&
        !pattern.startsWith("*.") &&
        !pattern.includes(":") && // loopback SAML sites: no redirect_uri to match; the picker is clicked instead
        isUsableEmail(email) &&
        inScope(pattern, prefs.onlyDomains)
    );
    if (!learned.length) return [];

    const base = { isUrlFilterCaseSensitive: false, resourceTypes: RESOURCE_TYPES };
    let id = RULE_ID_BASE;
    const rules = [];
    for (const loginHost of config.loginHosts) {
      const on = { ...base, requestDomains: [loginHost] };
      rules.push({
        id: id++,
        priority: 2,
        action: { type: "allow" },
        condition: { ...on, regexFilter: "[?&](?:login_hint|prompt|id_token_hint)=" },
      });
      for (const [host, email] of learned) {
        rules.push({
          id: id++,
          priority: 1,
          action: {
            type: "redirect",
            redirect: { transform: { queryTransform: { addOrReplaceParams: [{ key: "login_hint", value: email }] } } },
          },
          condition: { ...on, regexFilter: redirectUriFor(escapeRe(host)) },
        });
      }
    }
    return rules;
  }

  /**
   * Evaluate a rule set against a URL the way declarativeNetRequest would
   * (highest-priority match wins). For tests only.
   * @returns {string} the resulting URL
   */
  function applyRulesForTest(rules, url) {
    const host = new URL(url).hostname;
    const hits = rules
      .filter((r) => (r.condition.requestDomains || [host]).some((d) => host === d || host.endsWith("." + d)))
      .filter((r) => new RegExp(r.condition.regexFilter, r.condition.isUrlFilterCaseSensitive ? "" : "i").test(url))
      .sort((a, b) => b.priority - a.priority);
    const top = hits[0];
    if (!top || top.action.type !== "redirect") return url;
    const u = new URL(url);
    for (const { key, value } of top.action.redirect.transform.queryTransform.addOrReplaceParams) u.searchParams.set(key, value);
    return u.toString();
  }

  const api = { RULE_ID_BASE, buildHintRules, applyRulesForTest };
  root.AAP = Object.assign(root.AAP || {}, api);
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
