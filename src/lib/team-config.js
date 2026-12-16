/**
 * Configuration shipped with the extension. Everyone who installs this build
 * gets these values; personal settings live in prefs.js.
 *
 * Loaded as a classic script (content scripts, popup, options, Firefox
 * background) and via importScripts (Chrome service worker). Also requireable
 * from Node for unit tests.
 */
(function (root) {
  const TEAM_CONFIG = Object.freeze({
    /** Microsoft sign-in hosts where the account picker is shown. */
    loginHosts: Object.freeze(["login.microsoftonline.com", "login.microsoft.com"]),

    /**
     * The starting value of the "only on these domains" setting. Empty means
     * every site. A team build can ship e.g. ["example.com"]; each person can
     * still change it in settings.
     */
    defaultOnlyDomains: Object.freeze([]),

    /** Never auto-click twice in the same tab within this window (loop guard). */
    autoClickCooldownMs: 30_000,

    /** How long the ✓ stays on the toolbar icon after an account is saved. */
    learnedBadgeMs: 8_000,

    /**
     * Optional access, asked for only when the user turns on "close the tab
     * after a sign-in on this computer": lets the background see that a tab
     * reached a local SAML return page (AWS VPN Client and the like).
     */
    localReturnOrigins: Object.freeze(["http://127.0.0.1/*", "http://localhost/*"]),

    /**
     * The starting value of "close the tab after a local sign-in → ports":
     * only local return pages on these ports are closed, so a dev server
     * (localhost:3000 and the like) is never touched. 35001 is AWS VPN Client.
     */
    defaultCloseLocalPorts: Object.freeze([35001]),

    /** The local "signed in" page stays up this long before its tab is closed. */
    closeLocalTabDelayMs: 1_200,

    /** A sign-in that hasn't reached its local page by then isn't waited for. */
    localReturnMaxAgeMs: 10 * 60_000,
  });

  root.AAP = Object.assign(root.AAP || {}, { TEAM_CONFIG });
  if (typeof module === "object" && module.exports) module.exports = { TEAM_CONFIG };
})(typeof globalThis !== "undefined" ? globalThis : self);
