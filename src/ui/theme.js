/**
 * Light / dark theme for the popup and options page. Follows the system
 * unless the user flipped it with the sun/moon button; a flip back to what
 * the system shows returns to "follow the system". Kept in localStorage (not
 * storage.local) so it is read synchronously before the first paint: no flash.
 * Load in <head>, after i18n.js and before the stylesheets render.
 */
(function (root) {
  const KEY = "theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const SUN =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>';
  const MOON =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';

  const current = () => document.documentElement.dataset.theme;

  function apply() {
    const saved = localStorage.getItem(KEY);
    document.documentElement.dataset.theme = saved === "light" || saved === "dark" ? saved : system.matches ? "dark" : "light";
    for (const b of document.querySelectorAll(".theme-btn")) paintButton(b);
  }

  /** Shows what a click switches to: a moon in light mode, a sun in dark mode. */
  function paintButton(b) {
    const dark = current() === "dark";
    b.innerHTML = dark ? SUN : MOON;
    b.title = root.AAP.t(dark ? "themeLight" : "themeDark");
    b.setAttribute("aria-label", b.title);
  }

  function toggle() {
    const next = current() === "dark" ? "light" : "dark";
    if ((next === "dark") === system.matches) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
    apply();
  }

  apply();
  system.addEventListener("change", apply);
  // Another open extension page (popup ↔ options) flipped it.
  addEventListener("storage", (e) => e.key === KEY && apply());
  document.addEventListener("DOMContentLoaded", () => {
    for (const b of document.querySelectorAll(".theme-btn")) b.addEventListener("click", toggle);
    apply();
  });

  root.AAP = Object.assign(root.AAP || {}, { toggleTheme: toggle });
})(globalThis);
