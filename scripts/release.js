/**
 * Prepare a release: bump the version in manifest.json and package.json,
 * run the tests, commit and tag. Pushing the tag is what publishes
 * (.github/workflows/publish.yml), so it is left to you:
 *
 *   npm run release              2.1.0 → 2.1.1
 *   npm run release -- minor     2.1.0 → 2.2.0
 *   npm run release -- major     2.1.0 → 3.0.0
 *   npm run release -- 2.3.4     exactly that
 *   git push --follow-tags       → tests, build, upload to the Chrome Web Store, submit for review
 */
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

/** Next version from "patch" | "minor" | "major" | "x.y.z"; Chrome allows up to 4 numbers, each 0–65535. */
function nextVersion(current, how = "patch") {
  const parts = current.split(".").map(Number);
  while (parts.length < 3) parts.push(0);
  const [maj, min, pat] = parts;
  if (how === "patch") return `${maj}.${min}.${pat + 1}`;
  if (how === "minor") return `${maj}.${min + 1}.0`;
  if (how === "major") return `${maj + 1}.0.0`;
  if (!/^\d{1,5}(\.\d{1,5}){0,3}$/.test(how) || how.split(".").some((n) => Number(n) > 65535)) {
    throw new Error(`not a version or patch/minor/major: ${how}`);
  }
  if (compare(how, current) <= 0) throw new Error(`${how} is not above ${current}`);
  return how;
}

function compare(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 4; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Replace only the "version" value, keeping the file's formatting. */
function setVersionInJson(file, version) {
  const text = fs.readFileSync(file, "utf8");
  const out = text.replace(/("version"\s*:\s*")[^"]*(")/, `$1${version}$2`);
  if (out === text && !text.includes(`"${version}"`)) throw new Error(`no "version" in ${file}`);
  fs.writeFileSync(file, out);
}

function main() {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
  if (git("status", "--porcelain")) throw new Error("commit or stash your changes first");
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  if (branch !== "main") throw new Error(`release from main (you are on ${branch})`);

  const manifest = path.join(ROOT, "manifest.json");
  const current = JSON.parse(fs.readFileSync(manifest, "utf8")).version;
  const version = nextVersion(current, process.argv[2]);
  if (git("tag", "--list", `v${version}`)) throw new Error(`tag v${version} already exists`);

  setVersionInJson(manifest, version);
  setVersionInJson(path.join(ROOT, "package.json"), version);
  try {
    execFileSync("npm", ["test", "--silent"], { cwd: ROOT, stdio: "inherit" });
  } catch {
    git("checkout", "--", "manifest.json", "package.json");
    throw new Error("tests failed: version left at " + current);
  }
  git("commit", "-q", "-am", `Release ${version}`);
  git("tag", "-a", `v${version}`, "-m", `Accountant ${version}`);
  console.log(`\n✓ ${current} → ${version}, committed and tagged v${version}.`);
  console.log("  To publish:  git push --follow-tags");
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  }
}

module.exports = { nextVersion, compare };
