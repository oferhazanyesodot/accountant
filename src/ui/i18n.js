/**
 * Hebrew / English for the popup and options page. Follows the browser's
 * language unless the user picked one with the עב | EN switch; picking the
 * browser's own language again returns to "follow the browser". Kept in
 * localStorage so it is read before the first paint, like the theme.
 *
 * Static text in the HTML is marked with data-i18n (textContent),
 * data-i18n-title (title + aria-label) and data-i18n-aria (aria-label).
 * Scripts call AAP.t(key, ...args). A value may be a function (plurals,
 * values) and may return an array of parts, where {ltr: "…"} marks a host or
 * address that keeps left-to-right order inside Hebrew.
 *
 * Load in <head>, before theme.js.
 */
(function (root) {
  const KEY = "lang";
  const LANGS = ["he", "en"];

  const STRINGS = {
    he: {
      name: "רואה חשבון",
      settings: "הגדרות",
      back: "חזרה",
      onOff: "הפעלה / כיבוי",
      on: "הפעלה",
      siteMenu: "אפשרויות לאתר הזה",
      themeDark: "מצב כהה",
      themeLight: "מצב בהיר",
      language: "שפה",

      needAccess: "צריך לאשר גישה",
      needAccessSub: "לדפי ההתחברות של מייקרוסופט",
      approve: "אישור",
      off: "התוסף כבוי",
      offSub: "המתג למעלה מפעיל אותו מחדש",
      noSite: "אין כאן אתר",
      noSiteSub: "פותחים את החלון מתוך אתר",
      outOfScope: "לא פעיל באתר הזה",
      onlyOn: (d) => ["פועל רק ב-", { ltr: d }],
      manual: "בחירה ידנית",
      byPattern: (p) => ["לפי ", { ltr: p }],
      cancel: "ביטול",
      auto: "מתחבר אוטומטית",
      signsInAs: (e) => ["מתחבר עם ", { ltr: e }],
      pickOther: "לבחור חשבון אחר",
      alwaysManual: "תמיד לבחור ידנית באתר הזה",
      notLearned: "עוד לא נלמד",
      notLearnedHint: "החשבון שתבחר בהתחברות הבאה יישמר",

      onlyDomains: "רק בדומיינים מסוימים",
      onlyDomainsOn: "כולל תתי-דומיינים. אפשר כמה, מופרדים בפסיק.",
      onlyDomainsOff: "כרגע: בכל האתרים",
      closeLocal: "סגירת הלשונית אחרי התחברות מקומית",
      closeLocalSub: "לאפליקציות כמו AWS VPN. דורש גישה לכתובות מקומיות.",
      closeLocalOn: "רק בפורטים האלה, כדי לא לסגור שרת פיתוח. אפשר כמה, מופרדים בפסיק.",
      ports: "פורטים",
      notPort: (list) => `לא פורט תקין: ${list}`,
      domains: "דומיינים",
      notDomain: (list) => `לא דומיין תקין: ${list}`,
      save: "שמירה",
      remove: "הסרה",
      removeSite: (p) => `הסרת ${p}`,
      siteAddress: "כתובת אתר",
      add: "הוספה",
      badAddress: "כתובת לא תקינה. אפשר להזין שם אתר או כתובת מלאה.",
      addManual: "+ אתר עם בחירה ידנית",
      exportImport: "ייצוא וייבוא",
      sites: "אתרים",
      empty: "עוד אין. בכל אתר, החשבון שתבחר במסך של מייקרוסופט יישמר כאן.",
      footer: "הכל נשמר רק בדפדפן הזה, ולא נשלח לשום מקום.",
      exportFile: "ייצוא לקובץ",
      importFile: "ייבוא מקובץ",
      exported: (n) => (n === 1 ? "יוצא אתר אחד." : `יוצאו ${n} אתרים.`),
      imported: (added, skipped) =>
        (added === 1 ? "יובא אתר אחד." : `יובאו ${added} אתרים.`) +
        (skipped === 1 ? " אתר אחד שכבר קיים לא השתנה." : skipped ? ` ${skipped} שכבר קיימים לא השתנו.` : ""),
      importNone: "לא נמצאו אתרים בקובץ.",
      importAllExist: "כל האתרים בקובץ כבר קיימים. לא השתנה כלום.",
      importBad: 'הקובץ לא תקין. צריך קובץ שנוצר מ"ייצוא לקובץ".',

      optionsTitle: "רואה חשבון: הגדרות",
      optionsSub: "נשמרות רק בדפדפן הזה. אפשר לפתוח אותן גם מגלגל השיניים בחלון של התוסף.",
      permTitle: "צריך לאשר גישה לדפי ההתחברות של מייקרוסופט",
      permBody: "בפיירפוקס מאשרים את זה פעם אחת. זו הגישה היחידה שהתוסף צריך:",
      importTitle: "ייבוא אתרים",
      importBody: 'בוחרים קובץ שנוצר מ"ייצוא לקובץ". אתרים שכבר קיימים כאן לא ישתנו.',
      pickFile: "בחירת קובץ",
      onDesc: "כיבוי עוצר את התוסף בכל האתרים",
    },
    en: {
      name: "Accountant",
      settings: "Settings",
      back: "Back",
      onOff: "On / off",
      on: "On",
      siteMenu: "Options for this site",
      themeDark: "Dark mode",
      themeLight: "Light mode",
      language: "Language",

      needAccess: "Access needed",
      needAccessSub: "to Microsoft's sign-in pages",
      approve: "Allow",
      off: "Turned off",
      offSub: "The switch above turns it back on",
      noSite: "No site here",
      noSiteSub: "Open this from a site",
      outOfScope: "Not active on this site",
      onlyOn: (d) => ["Only on ", { ltr: d }],
      manual: "Pick by hand",
      byPattern: (p) => ["via ", { ltr: p }],
      cancel: "Cancel",
      auto: "Signs in automatically",
      signsInAs: (e) => ["Using ", { ltr: e }],
      pickOther: "Pick another account",
      alwaysManual: "Always pick by hand on this site",
      notLearned: "Not learned yet",
      notLearnedHint: "The account you pick next time will be saved",

      onlyDomains: "Only on certain domains",
      onlyDomainsOn: "Includes subdomains. Separate several with commas.",
      onlyDomainsOff: "Now: every site",
      closeLocal: "Close the tab after a local sign-in",
      closeLocalSub: "For apps like AWS VPN. Needs access to local addresses.",
      closeLocalOn: "Only on these ports, so a dev server is never closed. Separate several with commas.",
      ports: "Ports",
      notPort: (list) => `Not a valid port: ${list}`,
      domains: "Domains",
      notDomain: (list) => `Not a valid domain: ${list}`,
      save: "Save",
      remove: "Remove",
      removeSite: (p) => `Remove ${p}`,
      siteAddress: "Site address",
      add: "Add",
      badAddress: "Not a valid address. Enter a site name or a full URL.",
      addManual: "+ Site to pick by hand",
      exportImport: "Export and import",
      sites: "Sites",
      empty: "None yet. On each site, the account you pick on Microsoft's screen is saved here.",
      footer: "Everything stays in this browser and is never sent anywhere.",
      exportFile: "Export to file",
      importFile: "Import from file",
      exported: (n) => `Exported ${n} site${n === 1 ? "" : "s"}.`,
      imported: (added, skipped) =>
        `Imported ${added} site${added === 1 ? "" : "s"}.` + (skipped ? ` ${skipped} already here, left as is.` : ""),
      importNone: "No sites found in the file.",
      importAllExist: "Every site in the file is already here. Nothing changed.",
      importBad: 'Not a valid file. Use a file made with "Export to file".',

      optionsTitle: "Accountant: Settings",
      optionsSub: "Saved in this browser only. Also available from the gear in the extension's popup.",
      permTitle: "Allow access to Microsoft's sign-in pages",
      permBody: "Firefox asks for this once. It's the only access the extension needs:",
      importTitle: "Import sites",
      importBody: 'Pick a file made with "Export to file". Sites already here won\'t change.',
      pickFile: "Choose file",
      onDesc: "Off stops it on every site",
    },
  };

  if (typeof document === "undefined") {
    // Node (unit tests): the strings only.
    if (typeof module === "object" && module.exports) module.exports = { STRINGS };
    return;
  }

  function browserLang() {
    let ui = "";
    try {
      ui = (root.chrome && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || "";
    } catch {}
    return (ui || navigator.language || "en").toLowerCase().startsWith("he") ? "he" : "en";
  }

  function current() {
    const saved = localStorage.getItem(KEY);
    return LANGS.includes(saved) ? saved : browserLang();
  }

  const lang = current();

  function t(key, ...args) {
    const v = key in STRINGS[lang] ? STRINGS[lang][key] : STRINGS.en[key];
    if (v === undefined) return key;
    return typeof v === "function" ? v(...args) : v;
  }

  /** Switch language. The page reloads to repaint; the popup comes back to the screen it was on. */
  function setLang(next, keepHash) {
    if (next === lang) return;
    if (next === browserLang()) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
    if (keepHash !== undefined) history.replaceState(null, "", keepHash);
    location.reload();
  }

  function translateStatic() {
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll("[data-i18n-title]")) {
      el.title = t(el.dataset.i18nTitle);
      el.setAttribute("aria-label", el.title);
    }
    for (const el of document.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));
  }

  /** The עב | EN switch, in every .lang-seg slot. */
  function paintLangSwitches() {
    for (const slot of document.querySelectorAll(".lang-seg")) {
      slot.setAttribute("role", "group");
      slot.setAttribute("aria-label", t("language"));
      slot.replaceChildren(
        ...[
          ["he", "עב", "עברית"],
          ["en", "EN", "English"],
        ].map(([code, label, full]) => {
          const b = document.createElement("button");
          b.type = "button";
          b.lang = code;
          b.textContent = label;
          b.title = full;
          b.setAttribute("aria-pressed", String(code === lang));
          b.onclick = () => setLang(code, slot.dataset.keepHash);
          return b;
        })
      );
    }
  }

  const docEl = document.documentElement;
  docEl.lang = lang;
  docEl.dir = lang === "he" ? "rtl" : "ltr";
  document.addEventListener("DOMContentLoaded", () => {
    translateStatic();
    paintLangSwitches();
  });
  // Another open extension page (popup ↔ options) switched language.
  addEventListener("storage", (e) => e.key === KEY && current() !== lang && location.reload());

  root.AAP = Object.assign(root.AAP || {}, { t, lang, setLang });
})(globalThis);
