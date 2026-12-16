/* global AAP */
const { TEAM_CONFIG, t } = AAP;
const $ = (id) => document.getElementById(id);
document.title = AAP.t("name");

const ICONS = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  q: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.2 9.2a2.9 2.9 0 1 1 4.1 2.6c-.8.4-1.3 1-1.3 1.9v.6"/><path d="M12 17.6h.01"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 6v12M15 6v12"/></svg>',
  off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 7v6M12 17h.01"/></svg>',
};
const BADGE_CLASS = { ok: "ok", q: "q", pause: "off", off: "off", alert: "warn" };

/** Text with LTR fragments (hosts, emails) isolated, so "*." and "." stay put in Hebrew. */
function setText(el, ...parts) {
  el.replaceChildren(
    ...parts.map((p) => (typeof p === "string" ? p : Object.assign(document.createElement("bdi"), { dir: "ltr", textContent: p.ltr })))
  );
}

/**
 * The site the active tab belongs to (on a sign-in page: the site the sign-in
 * is for), or null. The tab's URL is readable thanks to activeTab: the user
 * opened the popup on it.
 */
async function activeAppHost(tab) {
  const host = AAP.siteFromUrl(tab.url);
  if (!host) return null; // no host permission for this tab, or not https (nor a loopback SAML page)
  if (!AAP.isLoginHost(host, TEAM_CONFIG.loginHosts)) return host;
  const { host: origin } = await AAP.resolveOrigin({
    href: tab.url,
    referrer: null,
    loginHosts: TEAM_CONFIG.loginHosts,
  });
  return origin;
}

const linkBtn = (label, onClick) =>
  Object.assign(document.createElement("button"), { type: "button", className: "linkbtn accent", textContent: label, onclick: onClick });

/**
 * Paint the status area.
 * @param {keyof ICONS} kind
 * @param {Array} title, subtitle  parts for setText
 * @param {{hint?: string|Array, end?: HTMLElement, account?: string, menu?: object[]}} [extra]
 */
function paint(kind, title, subtitle, extra = {}) {
  const badge = $("badge");
  badge.className = `badge ${BADGE_CLASS[kind]}`;
  badge.innerHTML = ICONS[kind];
  setText($("title"), ...title);
  setText($("subtitle"), ...subtitle);
  $("hint").hidden = !extra.hint;
  setText($("hint"), ...[].concat(extra.hint || []));
  $("hero-end").replaceChildren(...(extra.end ? [extra.end] : []));
  AAP.closeMenus();
  $("foot").hidden = !extra.account;
  if (extra.account) {
    setText($("account"), ...AAP.t("signsInAs", extra.account));
    $("account").lastChild.classList.add("acct");
    $("account").title = extra.account; // full address when cut short
    $("site-menu").onclick = () => AAP.openMenu($("site-menu"), extra.menu);
  }
}

async function render() {
  const [prefs, [tab], granted] = await Promise.all([
    AAP.getPrefs(),
    chrome.tabs.query({ active: true, currentWindow: true }),
    chrome.permissions.contains({ origins: chrome.runtime.getManifest().host_permissions }),
  ]);
  $("enabled").checked = prefs.enabled;

  if (!granted) {
    return paint("alert", [t("needAccess")], [t("needAccessSub")], {
      end: linkBtn(t("approve"), () => {
        chrome.runtime.openOptionsPage();
        window.close();
      }),
    });
  }

  const host = tab ? await activeAppHost(tab) : null;
  const inScope = host && AAP.inScope(host, prefs.onlyDomains);
  const site = host ? [{ ltr: host }] : [];
  const then = (fn) => async () => {
    await fn();
    render();
  };

  if (!prefs.enabled) {
    return paint("off", [t("off")], site.length ? site : [t("offSub")]);
  }
  if (!host) {
    return paint("off", [t("noSite")], [t("noSiteSub")]);
  }
  if (!inScope) {
    return paint("off", [t("outOfScope")], t("onlyOn", prefs.onlyDomains.join(", ")));
  }

  const entry = AAP.lookupSite(host, prefs.sites);
  if (entry && entry.value === AAP.MANUAL) {
    return paint("pause", [t("manual")], site, {
      hint: entry.pattern === host ? undefined : t("byPattern", entry.pattern),
      end: linkBtn(t("cancel"), then(() => AAP.setSite(entry.pattern, null))),
    });
  }
  if (entry) {
    return paint("ok", [t("auto")], site, {
      account: entry.value,
      menu: [
        { label: t("pickOther"), onSelect: then(() => AAP.setSite(host, null)) },
        { label: t("alwaysManual"), onSelect: then(() => AAP.setSite(host, AAP.MANUAL)) },
      ],
    });
  }
  return paint("q", [t("notLearned")], site, { hint: t("notLearnedHint") });
}

$("enabled").addEventListener("change", async (e) => {
  await AAP.setPrefs({ enabled: e.target.checked });
  render();
});

// Settings live on a second screen of the popup, not in a separate tab.
let settingsMounted = false;
function showView(settings) {
  AAP.closeMenus();
  if (settings && !settingsMounted) {
    AAP.mountSettings($("settings"), { inPopup: true });
    settingsMounted = true;
  }
  $("view-main").hidden = settings;
  $("view-settings").hidden = !settings;
  // Keep keyboard focus in place without a focus ring after a mouse click.
  (settings ? $("back") : $("open-options")).focus({ focusVisible: false });
  if (!settings) render();
}
$("open-options").addEventListener("click", () => showView(true));
$("back").addEventListener("click", () => showView(false));

// Back on the settings screen after a language switch reloaded the popup.
if (location.hash === "#settings") {
  history.replaceState(null, "", location.pathname);
  showView(true);
} else render();
