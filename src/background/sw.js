// Chrome service worker entry. Firefox loads the same files via background.scripts.
importScripts(
  "../lib/team-config.js",
  "../lib/match.js",
  "../lib/resolve-origin.js",
  "../lib/prefs.js",
  "../lib/hint-rules.js",
  "index.js"
);
