/**
 * Renders the Chrome Web Store images from store/assets-src/compose.html into
 * store/assets/: five 1280×800 screenshots and two promo tiles per language,
 * plus the 128×128 store icon. Made-up data only (contoso / fabrikam).
 *
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core \
 *   CHROME_FOR_TESTING="/path/to/Google Chrome for Testing" \
 *   npm run store-assets
 */
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "store", "assets");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

(async () => {
  if (!process.env.CHROME_FOR_TESTING) {
    console.error("Set CHROME_FOR_TESTING to a Chrome for Testing / Chromium executable.");
    process.exit(2);
  }
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/store/assets-src/compose.html`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_FOR_TESTING, headless: true });
  const jobs = [];
  for (const lang of ["en", "he"]) {
    for (let n = 1; n <= 5; n++) jobs.push([`shot=${n}&lang=${lang}`, `${lang}/screenshot-${n}.png`, 1280, 800]);
    jobs.push([`promo=small&lang=${lang}`, `${lang}/promo-small-440x280.png`, 440, 280]);
    jobs.push([`promo=marquee&lang=${lang}`, `${lang}/promo-marquee-1400x560.png`, 1400, 560]);
  }
  for (const [query, file, width, height] of jobs) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: "light" });
    page.on("pageerror", (e) => console.error(`  ${file}: ${e.message}`));
    await page.goto(`${base}?${query}`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
    await page.waitForTimeout(200);
    fs.mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
    await page.screenshot({ path: path.join(OUT, file) });
    await page.close();
    console.log(`✓ store/assets/${file}`);
  }
  fs.copyFileSync(path.join(ROOT, "icons", "icon128.png"), path.join(OUT, "icon-128.png"));
  console.log("✓ store/assets/icon-128.png");
  await browser.close();
  server.close();
})();
