/**
 * Background:
 *   - keeps the login_hint declarativeNetRequest rules in step with the prefs;
 *   - saves the account the user picks on the picker for each site, and shows
 *     a ✓ on the toolbar icon for a few seconds when it does;
 *   - closes the local "signed in" tab a desktop app's sign-in ends on (AWS
 *     VPN Client), if the user turned that on and granted access to it;
 *   - hands out the per-tab auto-click loop guard (storage.session, so it
 *     survives the Chrome service worker / Firefox event page being unloaded,
 *     and is wiped when the browser closes).
 *
 * The extension has access only to the Microsoft sign-in pages, never to the
 * sites themselves; which site a sign-in is for comes from the sign-in URL.
 *
 * Expects AAP (team-config, match, resolve-origin, prefs, hint-rules).
 */
/* global AAP */

const { TEAM_CONFIG } = AAP;
const LOG = "[Accountant]";
const clickKey = (tabId) => `click:${tabId}`;
const returnKey = (tabId) => `return:${tabId}`;

async function sessionGet(key) {
  return (await chrome.storage.session.get(key))[key];
}

/** Loop guard: true at most once per tab per cooldown window. */
async function claimAutoClick(tabId) {
  const last = await sessionGet(clickKey(tabId));
  if (last && Date.now() - last < TEAM_CONFIG.autoClickCooldownMs) return false;
  await chrome.storage.session.set({ [clickKey(tabId)]: Date.now() });
  return true;
}

/**
 * Drop rules whose regex this browser cannot compile, so one bad rule cannot
 * make the whole (atomic) update fail. A site whose rule fails just shows the
 * picker (where the learned account is still clicked for you). If an allow
 * rule fails, nothing is kept: adding a hint where the site asked for the
 * picker (prompt=…) is worse than not skipping it anywhere.
 */
async function supportedOnly(rules) {
  const check = chrome.declarativeNetRequest.isRegexSupported;
  if (!check) return rules;
  const verdicts = await Promise.all(
    rules.map((r) => check({ regex: r.condition.regexFilter, isCaseSensitive: !!r.condition.isUrlFilterCaseSensitive }))
  );
  const bad = rules.filter((_, i) => !verdicts[i].isSupported);
  if (!bad.length) return rules;
  console.warn(LOG, "regex not supported, login_hint off for:", bad.map((r) => r.condition.regexFilter));
  if (bad.some((r) => r.action.type === "allow")) return [];
  return rules.filter((r) => !bad.includes(r));
}

/** Replace all dynamic rules with the set the current prefs call for. */
let syncChain = Promise.resolve();
function syncHintRules() {
  syncChain = syncChain
    .then(async () => {
      const prefs = await AAP.getPrefs();
      const addRules = await supportedOnly(AAP.buildHintRules({ prefs, config: TEAM_CONFIG }));
      const removeRuleIds = (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id);
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
    })
    .catch((err) => console.warn(LOG, "could not update login_hint rules:", err));
  return syncChain;
}

/** A ✓ on the toolbar icon for a few seconds: "saved". Not per tab, since the tab navigates on. */
let badgeTimer;
async function flashLearnedBadge() {
  clearTimeout(badgeTimer);
  await chrome.action.setBadgeBackgroundColor({ color: "#1a7f37" });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  await chrome.action.setBadgeText({ text: "✓" });
  badgeTimer = setTimeout(() => chrome.action.setBadgeText({ text: "" }), TEAM_CONFIG.learnedBadgeMs);
}

/**
 * Save the account the user picked on the picker for a site. Only a
 * Microsoft sign-in page may report a pick, only for a site in scope, and
 * never over "always pick by hand".
 */
async function learnSite(msg, sender) {
  const NOT = `${LOG} not learning:`;
  if (!AAP.isLoginHost(AAP.hostFromUrl(sender.url), TEAM_CONFIG.loginHosts)) {
    console.warn(NOT, "sender is not a Microsoft sign-in page", sender.url);
    return { ok: false };
  }
  const prefs = await AAP.getPrefs();
  const host = AAP.normalizeSitePattern(msg.host);
  const email = String(msg.email || "").toLowerCase();
  if (!host || host.startsWith("*.") || !AAP.inScope(host, prefs.onlyDomains)) {
    console.warn(NOT, "site out of scope", msg.host);
    return { ok: false };
  }
  if (!AAP.isUsableEmail(email)) {
    console.warn(NOT, "unusable address", email);
    return { ok: false };
  }
  if (!prefs.enabled) return { ok: false };
  const entry = AAP.lookupSite(host, prefs.sites);
  if (entry && entry.value === AAP.MANUAL) return { ok: false };
  if (prefs.sites[host] === email) return { ok: true, changed: false };

  await AAP.setSite(host, email);
  await flashLearnedBadge();
  console.info(LOG, "learned", email, "for", host);
  return { ok: true, changed: true };
}

/**
 * A Microsoft sign-in page in this tab is for a site on this computer
 * ("127.0.0.1:35001"). If the user allowed it and the port is on their list,
 * wait for the tab to reach that site's page, then close it. Other local
 * ports (a dev server on localhost:3000) are never closed.
 */
async function watchLocalReturn(msg, sender) {
  if (!sender.tab || !AAP.isLoginHost(AAP.hostFromUrl(sender.url), TEAM_CONFIG.loginHosts)) return { watching: false };
  const site = AAP.normalizeSitePattern(msg.site);
  if (!AAP.isLoopbackSite(site)) return { watching: false };
  if (!(await AAP.getPrefs()).closeLocalPorts.includes(AAP.loopbackPort(site))) return { watching: false };
  if (!(await chrome.permissions.contains({ origins: [...TEAM_CONFIG.localReturnOrigins] }))) return { watching: false };
  await chrome.storage.session.set({ [returnKey(sender.tab.id)]: { site, at: Date.now() } });
  return { watching: true };
}

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  // tab.url is only there for pages the extension may see: the sign-in pages,
  // and 127.0.0.1 / localhost once the user granted that.
  if (change.status !== "complete" || !tab.url) return;
  const watch = await sessionGet(returnKey(tabId));
  if (!watch) return;
  if (Date.now() - watch.at > TEAM_CONFIG.localReturnMaxAgeMs) return chrome.storage.session.remove(returnKey(tabId));
  if (AAP.siteFromUrl(tab.url) !== watch.site) return; // still on the way (password, MFA…)
  await chrome.storage.session.remove(returnKey(tabId));
  console.info(LOG, "signed in to", watch.site, ": closing its tab");
  setTimeout(() => chrome.tabs.remove(tabId).catch(() => {}), TEAM_CONFIG.closeLocalTabDelayMs);
});

async function handle(msg, sender) {
  const tab = sender.tab;
  switch (msg && msg.type) {
    case "claim-autoclick":
      return { allowed: tab ? await claimAutoClick(tab.id) : false };
    case "learn-site":
      return learnSite(msg, sender);
    case "local-return":
      return watchLocalReturn(msg, sender);
    default:
      return { error: "unknown message" };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  handle(msg, sender).then(sendResponse, (err) => sendResponse({ error: String(err) }));
  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove([clickKey(tabId), returnKey(tabId)]);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") syncHintRules();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.action.setBadgeText({ text: "" });
  syncHintRules();
});

chrome.runtime.onInstalled.addListener(async (details) => {
  // Rewrite older prefs in the current shape (1.x blocked sites become
  // "always pick by hand") and drop the old keys.
  if (details.reason === "update") await AAP.setPrefs({});
  await syncHintRules();

  // Firefox MV3 does not grant host permissions at install time. If they are
  // missing, open the options page, which has a button to grant them.
  const granted = await chrome.permissions.contains({
    origins: chrome.runtime.getManifest().host_permissions,
  });
  if (!granted) chrome.runtime.openOptionsPage();
});
