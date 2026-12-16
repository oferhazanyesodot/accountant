/**
 * Runs on the Microsoft sign-in page. When the "Pick an account" screen
 * appears for a sign-in that started on an in-scope site:
 *   - the site has a learned account that is on the screen → click it;
 *   - otherwise → when the user picks an account, remember it for the site
 *     (unless the site is set to "always pick by hand").
 * The site comes from the sign-in URL (redirect_uri / wreply / SAML ACS) or
 * the referrer; the extension has no access to the sites themselves.
 *
 * Expects AAP (team-config, match, resolve-origin, prefs, picker-dom).
 * Reads the page and clicks one tile; never reads or touches input fields,
 * makes no network requests.
 *
 * A sign-in that returns to a page on this computer (AWS VPN Client:
 * http://127.0.0.1:35001) is reported to the background as soon as the page
 * loads, whether or not a picker shows, so that the background can close the
 * local "signed in" tab if the user turned that on.
 */
/* global AAP */
(() => {
  const { TEAM_CONFIG } = AAP;
  const WATCH_MS = 60_000;
  const SAVE_WAIT_MS = 500;
  const LOG = "[Accountant]";

  let done = false;
  let busy = false;
  let observer = null;
  let stopTimer = null;

  function stop() {
    done = true;
    if (observer) observer.disconnect();
    clearTimeout(stopTimer);
  }

  async function originHost() {
    return AAP.resolveOrigin({
      href: location.href,
      referrer: document.referrer,
      loginHosts: TEAM_CONFIG.loginHosts,
    });
  }

  /** Send, and wait for the background's answer for at most SAVE_WAIT_MS. */
  function sendBriefly(msg) {
    const sent = chrome.runtime
      .sendMessage(msg)
      .then((r) => console.debug(LOG, msg.type, r))
      .catch((err) => console.warn(LOG, msg.type, "failed:", err));
    return Promise.race([sent, new Promise((r) => setTimeout(r, SAVE_WAIT_MS))]);
  }

  /**
   * Remember the account the user picks. The pick navigates away, and a
   * message from a page that is unloading can be lost, so the user's own
   * click (or Enter / Space) is held until the background has saved it, then
   * replayed. Replayed and auto clicks are untrusted events and pass through.
   */
  function learnOnPick(host) {
    let held = false;
    const tileFor = (target) => AAP.findAccountTiles(document).find((t) => t.el === target || t.el.contains(target));

    async function hold(e, tile) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (held) return;
      held = true;
      console.debug(LOG, "user picked", tile.email, "for", host);
      await sendBriefly({ type: "learn-site", host, email: tile.email });
      held = false;
      tile.el.click();
    }
    window.addEventListener(
      "click",
      (e) => {
        if (!e.isTrusted) return;
        const tile = tileFor(e.target);
        if (tile) hold(e, tile);
      },
      true
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (!e.isTrusted || (e.key !== "Enter" && e.key !== " ")) return;
        const tile = tileFor(e.target);
        if (tile) hold(e, tile);
      },
      true
    );
  }

  async function check() {
    if (done || busy) return;
    const tiles = AAP.findPickerTiles(document);
    if (!tiles.length) return;
    busy = true;
    try {
      const [prefs, origin] = await Promise.all([AAP.getPrefs(), originHost()]);
      const decision = AAP.decide({ originHost: origin.host, prefs });
      stop();
      if (decision.action === "none") {
        console.debug(LOG, "leaving the picker alone:", decision.reason, origin);
        return;
      }
      // From here on, whatever the user picks is what this site should use.
      learnOnPick(origin.host);

      if (decision.action === "learn") {
        console.debug(LOG, "nothing learned for", origin.host, "yet: waiting for the user's pick");
        return;
      }
      const target = AAP.pickAccount(tiles, decision.email);
      if (!target) {
        console.debug(LOG, decision.email, "is not on the picker: waiting for the user's pick");
        return;
      }
      const { allowed } = await chrome.runtime.sendMessage({ type: "claim-autoclick" });
      if (!allowed) {
        console.debug(LOG, "not picking: already auto-picked in this tab moments ago");
        return;
      }
      if (target.el.isConnected) {
        console.debug(LOG, "picking", target.email, "for", origin.host, `(${origin.source})`);
        target.el.click();
      }
    } catch (err) {
      console.warn(LOG, err);
    } finally {
      busy = false;
    }
  }

  let scheduled = false;
  const schedule = () => {
    if (scheduled || done) return;
    scheduled = true;
    // setTimeout, not requestAnimationFrame: rAF never fires in background tabs.
    setTimeout(() => {
      scheduled = false;
      check();
    }, 50);
  };

  (async () => {
    const [prefs, origin] = await Promise.all([AAP.getPrefs(), originHost()]);
    if (!prefs.enabled || !AAP.isLoopbackSite(origin.host) || !AAP.inScope(origin.host, prefs.onlyDomains)) return;
    sendBriefly({ type: "local-return", site: origin.host });
  })().catch((err) => console.warn(LOG, err));

  observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
  stopTimer = setTimeout(stop, WATCH_MS);
  schedule();
})();
