/* global AAP */
const $ = (id) => document.getElementById(id);
const ORIGINS = chrome.runtime.getManifest().host_permissions;
document.title = AAP.t("optionsTitle");

async function render() {
  const [prefs, granted] = await Promise.all([AAP.getPrefs(), chrome.permissions.contains({ origins: ORIGINS })]);
  $("enabled").checked = prefs.enabled;
  $("perm-card").hidden = granted;
  $("perm-list").replaceChildren(...ORIGINS.map((o) => Object.assign(document.createElement("li"), { textContent: o })));
}

$("grant").addEventListener("click", async () => {
  // Must run directly from the click (user gesture) for Firefox.
  await chrome.permissions.request({ origins: ORIGINS });
  render();
});
$("enabled").addEventListener("change", (e) => AAP.setPrefs({ enabled: e.target.checked }));

// The skip / account / sites rows are the same component the popup uses.
const settings = AAP.mountSettings($("settings"));

// Opened from the popup's "import": a file picker needs a click on this page.
if (location.hash === "#import") {
  $("import-row").hidden = false;
  $("import-pick").addEventListener("click", () => {
    $("import-row").hidden = true;
    history.replaceState(null, "", location.pathname);
    settings.pickImportFile();
  });
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") render();
});
chrome.permissions.onAdded?.addListener(render);
render();
