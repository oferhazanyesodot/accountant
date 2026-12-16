/**
 * Builds both browser packages from one source tree.
 *
 *   dist/chrome/   + dist/accountant-chrome-<version>.zip
 *   dist/firefox/  + dist/accountant-firefox-<version>.zip
 *
 * The root manifest.json loads as-is in both browsers (handy for loading the
 * repo root unpacked): it has background.service_worker for Chrome,
 * background.scripts for Firefox, and Firefox's browser_specific_settings.
 * Each package gets only its own keys, so neither store sees the other's.
 *
 * Usage: node scripts/build.js [chrome|firefox]
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const base = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));

function chromeManifest() {
  const m = structuredClone(base);
  m.background = { service_worker: base.background.service_worker };
  delete m.browser_specific_settings;
  return m;
}

function firefoxManifest() {
  const m = structuredClone(base);
  m.background = { scripts: base.background.scripts };
  return m;
}

function copyDir(src, dest, skip = () => false) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (skip(s)) continue;
    if (entry.isDirectory()) copyDir(s, d, skip);
    else fs.copyFileSync(s, d);
  }
}

function build(target, manifest) {
  const out = path.join(DIST, target);
  fs.rmSync(out, { recursive: true, force: true });
  // Firefox has no service worker entry; leave sw.js out of its package.
  const skip = (p) => target === "firefox" && p.endsWith(path.join("background", "sw.js"));
  copyDir(path.join(ROOT, "src"), path.join(out, "src"), skip);
  copyDir(path.join(ROOT, "icons"), path.join(out, "icons"));
  copyDir(path.join(ROOT, "_locales"), path.join(out, "_locales"));
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  const zip = path.join(DIST, `accountant-${target}-${manifest.version}.zip`);
  // Keep one zip per browser: drop this browser's zips from earlier versions.
  for (const f of fs.readdirSync(DIST)) {
    if (f.endsWith(".zip") && f.includes(`-${target}-`)) fs.rmSync(path.join(DIST, f), { force: true });
  }
  execFileSync("zip", ["-qrX", zip, "."], { cwd: out });
  console.log(`✓ ${target}: ${path.relative(ROOT, out)}  →  ${path.relative(ROOT, zip)}`);
}

const only = process.argv[2];
if (!only || only === "chrome") build("chrome", chromeManifest());
if (!only || only === "firefox") build("firefox", firefoxManifest());
