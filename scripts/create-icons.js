/**
 * Renders icons/icon.svg to icons/icon{16,32,48,128}.png.
 * Uses Chrome for Testing through playwright-core, like the e2e test:
 *
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core \
 *   CHROME_FOR_TESTING="/path/to/Google Chrome for Testing" \
 *   npm run icons
 */
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "..", "icons");
const SIZES = [16, 32, 48, 128];

(async () => {
  if (!process.env.CHROME_FOR_TESTING) {
    console.error("Set CHROME_FOR_TESTING to a Chrome for Testing / Chromium executable.");
    process.exit(2);
  }
  const svg = fs.readFileSync(path.join(DIR, "icon.svg"), "utf8");
  const browser = await chromium.launch({ executablePath: process.env.CHROME_FOR_TESTING, headless: true });
  for (const s of SIZES) {
    const page = await browser.newPage({ viewport: { width: s, height: s }, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`);
    await page.screenshot({ path: path.join(DIR, `icon${s}.png`), omitBackground: true });
    await page.close();
    console.log(`✓ icons/icon${s}.png`);
  }
  await browser.close();
})();
