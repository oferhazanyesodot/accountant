/**
 * The settings rows, shared by the popup's settings screen and the full
 * options page: "only on these domains" and the saved sites (learned account or "always pick by hand").
 *
 * Expects AAP (team-config, match, prefs). Re-renders itself whenever local
 * storage changes, so the two places and the background stay in step.
 */
/* global AAP */
(function (root) {
  const h = (tag, attrs = {}, ...children) => {
    const el = Object.assign(document.createElement(tag), attrs);
    el.append(...children.filter((c) => c != null && c !== false));
    return el;
  };
  const ltr = (text) => h("bdi", { dir: "ltr", className: "ltr", textContent: text });

  function switchEl(id, checked, label, onChange) {
    const input = h("input", { type: "checkbox", id, checked });
    input.setAttribute("aria-label", label);
    input.addEventListener("change", () => onChange(input.checked));
    return h("label", { className: "switch" }, input, h("span"));
  }

  /**
   * A small menu floating next to a ⋯ button. It is position: fixed, outside
   * the layout, so opening it never resizes the popup. It opens upward when
   * there is more room above the button. Toggles; closes on a choice, Escape,
   * a click elsewhere, or when the page re-renders.
   * @param {{label: string, onSelect: Function}[]} items
   */
  let closeOpenMenu = null;
  function openMenu(button, items) {
    const wasOpenHere = closeOpenMenu && button.getAttribute("aria-expanded") === "true";
    if (closeOpenMenu) closeOpenMenu();
    if (wasOpenHere) return;

    const menu = h("div", { className: "menu floating" });
    menu.setAttribute("role", "menu");
    for (const item of items) {
      const b = h("button", { type: "button", textContent: item.label });
      b.setAttribute("role", "menuitem");
      b.onclick = () => {
        close();
        item.onSelect();
      };
      menu.append(b);
    }
    document.body.append(menu);

    const r = button.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const up = r.top - m.height - 4 >= 4 && (r.bottom + m.height + 4 > vh || r.top > vh / 2);
    menu.style.top = `${up ? r.top - m.height - 4 : Math.min(r.bottom + 4, vh - m.height - 4)}px`;
    // Align to the button's left edge (it sits at the left end of its row in RTL).
    menu.style.left = `${Math.max(4, Math.min(r.left, vw - m.width - 4))}px`;
    button.setAttribute("aria-expanded", "true");
    menu.firstChild.focus();

    function onDoc(e) {
      if (e.type === "keydown" ? e.key === "Escape" : !menu.contains(e.target) && !button.contains(e.target)) close();
    }
    function close() {
      menu.remove();
      button.setAttribute("aria-expanded", "false");
      document.removeEventListener("click", onDoc, true);
      document.removeEventListener("keydown", onDoc, true);
      window.removeEventListener("blur", close);
      if (closeOpenMenu === close) closeOpenMenu = null;
    }
    setTimeout(() => {
      document.addEventListener("click", onDoc, true);
      document.addEventListener("keydown", onDoc, true);
      window.addEventListener("blur", close);
    });
    closeOpenMenu = close;
  }
  const closeMenus = () => closeOpenMenu && closeOpenMenu();

  const DOTS =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="18.5" r="1.7"/></svg>';

  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = h("a", { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  /**
   * @param {HTMLElement} container
   * @param {{inPopup?: boolean}} [opts] In the popup a file picker can close
   *   the popup (Firefox), so import there opens the options page instead.
   */
  function mountSettings(container, opts = {}) {
    let addOpen = false;
    let flash = null; // { text, err }
    let flashTimer;
    const showFlash = (text, err = false, ms = 5000) => {
      flash = { text, err };
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        flash = null;
        render();
      }, ms);
      render();
    };

    const filePicker = h("input", { type: "file", accept: ".json,application/json", hidden: true });
    filePicker.onchange = async () => {
      const file = filePicker.files[0];
      filePicker.value = "";
      if (!file) return;
      try {
        const { added, skipped } = await AAP.importSitesJson(await file.text());
        if (!added && !skipped) showFlash(AAP.t("importNone"), true);
        else if (!added) showFlash(AAP.t("importAllExist"));
        else
          showFlash(AAP.t("imported", added, skipped));
      } catch {
        showFlash(AAP.t("importBad"), true);
      }
    };
    container.after(filePicker);

    const menuItems = [
      {
        label: AAP.t("exportFile"),
        onSelect: async () => {
          const prefs = await AAP.getPrefs();
          download("accountant-sites.json", AAP.exportSitesJson(prefs));
          const n = Object.keys(prefs.sites).length;
          showFlash(AAP.t("exported", n));
        },
      },
      {
        label: AAP.t("importFile"),
        onSelect: () => {
          if (opts.inPopup) {
            chrome.tabs.create({ url: chrome.runtime.getURL("src/options/options.html#import") });
            window.close();
          } else filePicker.click();
        },
      },
    ];
    let addError = "";
    let draft = ""; // kept across re-renders, so a rejected address stays editable
    let domainsOpen = false; // switch turned on, list not saved yet
    let domainsDraft = null;
    let domainsError = "";

    /** "Only on these domains": a switch, and when on, a one-line list. */
    function domainsRows(prefs) {
      const on = domainsOpen || prefs.onlyDomains.length > 0;
      const row = h(
        "div",
        { className: "r" },
        h(
          "div",
          { className: "l" },
          h("div", { textContent: AAP.t("onlyDomains") }),
          h("div", { className: "d", textContent: AAP.t(on ? "onlyDomainsOn" : "onlyDomainsOff") })
        ),
        switchEl("only-domains", on, AAP.t("onlyDomains"), async (v) => {
          domainsOpen = v;
          domainsError = "";
          domainsDraft = null;
          if (!v) await AAP.setPrefs({ onlyDomains: [] });
          render();
        })
      );
      if (!on) return [row];

      const input = h("input", {
        type: "text",
        value: domainsDraft ?? prefs.onlyDomains.join(", "),
        placeholder: "example.com",
        autocomplete: "off",
        spellcheck: false,
      });
      input.setAttribute("aria-label", AAP.t("domains"));
      input.addEventListener("input", () => (domainsDraft = input.value));
      const save = async () => {
        const parts = input.value.split(/[\s,]+/).filter(Boolean);
        const bad = parts.filter((d) => !AAP.normalizeDomain(d));
        if (bad.length) {
          domainsError = AAP.t("notDomain", bad.join(", "));
          return render();
        }
        domainsError = "";
        domainsDraft = null;
        domainsOpen = true;
        await AAP.setPrefs({ onlyDomains: parts.map(AAP.normalizeDomain) });
        render();
      };
      const form = h("form", { className: "add" }, input, h("button", { type: "submit", className: "btn", textContent: AAP.t("save") }));
      form.onsubmit = (e) => {
        e.preventDefault();
        save();
      };
      if (domainsOpen && !prefs.onlyDomains.length && domainsDraft == null) queueMicrotask(() => input.focus());
      return [row, form, domainsError && h("div", { className: "add-error", textContent: domainsError })];
    }

    let portsDraft = null;
    let portsError = "";

    /**
     * "Close the tab after a local sign-in": on = the optional access to
     * 127.0.0.1 / localhost is granted. When on, a one-line list of ports.
     */
    function closeLocalRows(granted, prefs) {
      const origins = [...AAP.TEAM_CONFIG.localReturnOrigins];
      const row = h(
        "div",
        { className: "r" },
        h(
          "div",
          { className: "l" },
          h("div", { textContent: AAP.t("closeLocal") }),
          h("div", { className: "d", textContent: AAP.t(granted ? "closeLocalOn" : "closeLocalSub") })
        ),
        switchEl("close-local", granted, AAP.t("closeLocal"), async (v) => {
          // request() must run straight from the click. A popup may close
          // while the browser asks; the answer still applies.
          try {
            if (v) await chrome.permissions.request({ origins });
            else await chrome.permissions.remove({ origins });
          } catch (err) {
            console.warn("[Accountant]", err);
          }
          render();
        })
      );
      if (!granted) return [row];

      const input = h("input", {
        type: "text",
        value: portsDraft ?? prefs.closeLocalPorts.join(", "),
        placeholder: String(AAP.TEAM_CONFIG.defaultCloseLocalPorts[0]),
        autocomplete: "off",
        spellcheck: false,
        inputMode: "numeric",
      });
      input.setAttribute("aria-label", AAP.t("ports"));
      input.addEventListener("input", () => (portsDraft = input.value));
      const form = h("form", { className: "add" }, input, h("button", { type: "submit", className: "btn", textContent: AAP.t("save") }));
      form.onsubmit = async (e) => {
        e.preventDefault();
        const parts = input.value.split(/[\s,]+/).filter(Boolean);
        const bad = parts.filter((p) => !AAP.normalizePort(p));
        if (bad.length) {
          portsError = AAP.t("notPort", bad.join(", "));
          return render();
        }
        portsError = "";
        portsDraft = null;
        // Empty goes back to the default rather than to "never".
        await AAP.setPrefs({ closeLocalPorts: parts.length ? parts : null });
        render();
      };
      return [row, form, portsError && h("div", { className: "add-error", textContent: portsError })];
    }

    async function render() {
      const [prefs, localGranted] = await Promise.all([
        AAP.getPrefs(),
        chrome.permissions.contains({ origins: [...AAP.TEAM_CONFIG.localReturnOrigins] }).catch(() => false),
      ]);
      closeMenus();

      const sites = Object.entries(prefs.sites).map(([pattern, value]) => {
        const manual = value === AAP.MANUAL;
        const x = h("button", { type: "button", className: "x", textContent: "×", title: AAP.t("remove") });
        x.setAttribute("aria-label", AAP.t("removeSite", pattern));
        x.onclick = () => AAP.setSite(pattern, null);
        return h(
          "div",
          { className: "site-row" },
          h(
            "div",
            { className: "l" },
            h("div", {}, ltr(pattern)),
            h("div", { className: manual ? "who manual" : "who" }, manual ? AAP.t("manual") : ltr(value))
          ),
          x
        );
      });

      let addPart;
      if (addOpen) {
        const input = h("input", { type: "text", value: draft, placeholder: "app.example.com", autocomplete: "off", spellcheck: false });
        input.addEventListener("input", () => (draft = input.value));
        input.setAttribute("aria-label", AAP.t("siteAddress"));
        const form = h("form", { className: "add" }, input, h("button", { type: "submit", className: "btn", textContent: AAP.t("add") }));
        form.onsubmit = async (e) => {
          e.preventDefault();
          draft = input.value;
          if (!input.value.trim()) {
            addOpen = false;
            return render();
          }
          const pattern = await AAP.addManualSite(input.value);
          addError = pattern ? "" : AAP.t("badAddress");
          if (pattern) {
            addOpen = false;
            draft = "";
          }
          render();
        };
        addPart = [form, addError && h("div", { className: "add-error", textContent: addError })];
        queueMicrotask(() => input.focus());
      } else {
        const link = h("button", { type: "button", className: "linkbtn accent", textContent: AAP.t("addManual") });
        link.onclick = () => {
          addOpen = true;
          addError = "";
          render();
        };
        addPart = [h("div", { className: "add-link" }, link)];
      }

      const kebab = h("button", { type: "button", className: "kebab", title: AAP.t("exportImport"), innerHTML: DOTS });
      kebab.setAttribute("aria-label", AAP.t("exportImport"));
      kebab.setAttribute("aria-haspopup", "menu");
      kebab.setAttribute("aria-expanded", "false");
      kebab.onclick = () => openMenu(kebab, menuItems);
      const sitesHeader = h("div", { className: "sec-t sec-t-row" }, h("span", { textContent: AAP.t("sites") }), kebab);

      container.replaceChildren(
        h("section", { className: "sec" }, ...domainsRows(prefs), ...closeLocalRows(localGranted, prefs)),
        h(
          "section",
          { className: "sec" },
          sitesHeader,
          ...(flash ? [h("div", { className: flash.err ? "flash err" : "flash", textContent: flash.text })] : []),
          ...(sites.length
            ? sites
            : [h("div", { className: "empty", textContent: AAP.t("empty") })]),
          ...addPart
        ),
        h("div", { className: "team" }, AAP.t("footer"))
      );
    }

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local") render();
    });
    chrome.permissions.onAdded?.addListener(render);
    chrome.permissions.onRemoved?.addListener(render);
    render();
    return { render, pickImportFile: () => filePicker.click(), showFlash };
  }

  root.AAP = Object.assign(root.AAP || {}, { mountSettings, openMenu, closeMenus });
})(typeof globalThis !== "undefined" ? globalThis : self);
