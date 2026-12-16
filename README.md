# Accountant (רואה חשבון)

Browser extension for Chrome and Firefox. It remembers which Microsoft account you use on each site, and signs you in with it next time, without Microsoft's **"Pick an account"** screen.

- **Learn**: nothing is guessed. The first time you sign in to a site, the picker shows as usual; the account you click is saved for that site (for example `argocd.apps.contoso.com → xd.name@contoso.com`, `partner.apps.contoso.com → 123456789@fabrikam.com`). A ✓ shows on the toolbar icon for a few seconds when an account is saved.
- **Skip the picker (`login_hint`)**: from then on, the extension adds `login_hint=<that site's account>` to Microsoft's sign-in URL, so Microsoft never shows the picker. Nothing is visible and there's no extra round trip.
- **Auto-pick**: whenever the picker does show for a site with a saved account (for example when the site asks for it with `prompt=select_account`), the extension clicks that account.

It works on every site by default. Settings has **Only on certain domains** to limit it (for example `contoso.com`, which includes its subdomains).

## Permissions

Only the Microsoft sign-in pages: `login.microsoftonline.com` and `login.microsoft.com`, plus `storage`, `declarativeNetRequestWithHostAccess` (acts only on those hosts) and `activeTab` (the popup reads the current tab's address when you open it). The extension never runs on, or reads, the sites themselves: which site a sign-in is for comes from the sign-in URL. It makes no network requests of its own and reads no input fields.

## Skipping the picker

- A `declarativeNetRequest` rule per learned site adds `login_hint` to Microsoft sign-in URLs whose `redirect_uri` is exactly that site. The browser rewrites the URL before the request leaves, including on a server-side 302 like ArgoCD's `/auth/login`.
- The URL is left alone when:
  - it already has `login_hint`, `prompt` or `id_token_hint`
  - the `redirect_uri` site has no saved account, is set to "always pick by hand", or is outside the chosen domains
  - the extension is off
- SAML / WS-Fed sign-ins are not rewritten; the auto-pick handles them.

Chrome compiles every `regexFilter` with RE2 and rejects any over 2KB of memory. The Microsoft host is matched with `requestDomains` rather than the regex, which leaves room for site names up to about 58 characters. A site with a longer name gets no rule (only that site: the background checks each rule with `isRegexSupported` and drops the ones that fail), and its saved account is clicked on the picker instead. See [`src/lib/hint-rules.js`](src/lib/hint-rules.js).

## Auto-pick on the picker screen

1. Runs on `login.microsoftonline.com` and `login.microsoft.com`.
2. When the account picker appears, it works out which site the sign-in is for: `redirect_uri` (OIDC/OAuth), `wreply` (WS-Fed), or the `AssertionConsumerServiceURL` inside a `SAMLRequest` (SAML); otherwise `document.referrer`. If it can't tell, it does nothing.
   Sites are https hosts, with one exception: a SAML return address on this computer, such as the AWS VPN Client's `http://127.0.0.1:35001`, is the site `127.0.0.1:35001` (the port is part of the name). OAuth loopback redirects (`az login` and the like) are ignored, since their port changes every time.
   With **Close the tab after a local sign-in** on (settings; asks for access to `127.0.0.1` / `localhost`, off by default), the local "Authentication successful" tab such a sign-in ends on is closed about a second after it loads. Only tabs the extension saw signing in to that local site are closed. It applies only to the ports listed under the switch (default `35001`, the AWS VPN Client), so a dev server such as `localhost:3000` is never closed.
3. If the site is in scope and the extension is on:
   - the site has a saved account that is on the screen → it clicks it, immediately;
   - otherwise it waits for you, and saves the account you click for the site. Your click is held for a moment (at most 0.5s) until the account is saved, then let through. Sites set to "always pick by hand" are never learned.
4. Wrong account saved? ⋯ → **Pick another account** in the popup. Then sign out of that system and sign in again; the picker will show.
5. Loop guard: at most one automatic click per tab every 30 seconds.

## Personal settings

Kept in `chrome.storage.local`: in this browser only, never synced.

- **Popup**: an on/off switch (off = nothing happens anywhere), and the state of the site in the current tab: not learned yet (?), signing in automatically (with the account, and a ⋯ menu: **Pick another account**, which forgets it so the next sign-in shows the picker, or **Always pick by hand**), or pick by hand (with **Cancel**). This also works from the sign-in screen itself. Menus float over the popup, so it never changes size.
- **Settings** (gear icon in the popup): **Only on certain domains**, and the list of sites, each with its account or "pick by hand", and × to remove. The ⋯ next to "Sites" has **Export to file** and **Import from file** (JSON; import only adds sites that aren't there yet, and never changes existing ones; from the popup it opens the options page, since a file picker can close a popup). You can add a "pick by hand" site (`app.contoso.com`, or `*.lab.contoso.com` for a domain and all its subdomains). The browser's own **Options** link opens the same rows as a page, plus the Firefox permission button. Both use `src/ui/settings-view.js`.
- **עב | EN**: Hebrew or English, next to the sun/moon in settings. Follows the browser's language until switched; switching back to the browser's language returns to following it. Strings are in [`src/ui/i18n.js`](src/ui/i18n.js); the store name and description in [`_locales/`](_locales) (the store shows "רואה חשבון" or "Accountant" by the browser's language).
- **Light / dark**: follows the system. The sun/moon button at the top of settings flips it; flipping back to what the system shows returns to following the system ([`src/ui/theme.js`](src/ui/theme.js)).
- Upgrading: 1.x blocked sites become "pick by hand", and the old single account and skip switch are dropped (the picker is always skipped for a learned site).

## Team builds

[`src/lib/team-config.js`](src/lib/team-config.js) has the login hosts and `defaultOnlyDomains`: a team can ship a build that starts limited to its own domains (each person can still change it).

## Development

```bash
npm test                 # unit tests (node:test, no dependencies)
npm run test:e2e         # the built Chrome extension in a real browser, see below
npm run build            # dist/chrome + dist/accountant-chrome-<ver>.zip (old zips are removed)
npm run build:firefox    # dist/firefox + its zip, only if you need it
npm run icons            # icons/icon.svg → icons/icon{16,32,48,128}.png (needs the e2e env vars)
```

The root `manifest.json` loads as-is in both Chrome and Firefox (`service_worker` for Chrome, `background.scripts` for Firefox). The build gives each package only its own keys.

- **Chrome**: `chrome://extensions` → Developer mode → Load unpacked → the repo root (or `dist/chrome`). Chrome shows a warning about the unrecognized `browser_specific_settings` key in the root; that's expected.
- **Firefox / Zen**: `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `manifest.json` in the root (or `dist/firefox/manifest.json`). In Firefox you must approve access to the Microsoft sign-in pages once (the options page opens with a button for it). Lint and run: `npm run lint:firefox`, `npm run run:firefox` (these download `web-ext` through npx).
- **UI previews**: `test/fixtures/ui-preview.html` renders the real popup (`?view=settings` for its settings screen, `?page=options` for the options page) with a stub API, in the system's light or dark theme.
- **Picker mock**: `test/fixtures/mock-picker.html` simulates the picker screen with a stub of the extension API. Serve the repo root over http (for example `python3 -m http.server`) and open it with parameters: `redirect_uri=…`, `accounts=a@x,b@x`, `sites={…}` (JSON), `variant=plain` (without `data-test-id`), `password=1`, `guard=deny`, `tab=host`. What happened is recorded in `window.__log`.

- **End-to-end test** ([`test/e2e/chrome-e2e.js`](test/e2e/chrome-e2e.js)): loads `dist/chrome` into Chrome for Testing, with the sites (`*.contoso.com`, `portal.azure.com`) and Microsoft mocked through Playwright routes and DNS disabled. 31 checks: nothing guessed on a first sign-in, the user's pick is learned per site (with the ✓ on the icon), then the picker is skipped (including after a server-side 302), forgetting a site, `prompt=select_account`, "only on certain domains" on and off, "pick by hand", a site name too long for a rule, a saved account missing from the picker, extension off, and migration. Needs `PLAYWRIGHT_CORE` (path to a `playwright-core` package) and `CHROME_FOR_TESTING` (path to the executable). Branded Chrome no longer loads `--load-extension`.

### Chrome vs Firefox differences (handled in `scripts/build.js`)

| | Chrome | Firefox |
|---|---|---|
| Background | `service_worker` → `sw.js` (`importScripts`) | `background.scripts` (event page); Firefox refuses `service_worker` on its own |
| Extension ID | — | `browser_specific_settings.gecko.id` |
| Data collection declaration | — | `data_collection_permissions: none` |
| Host permissions (Microsoft sign-in only) | granted at install | approved separately (options page) |

## Distribution

- **Chrome Web Store**: upload `dist/accountant-chrome-<ver>.zip`. Everything for the listing (texts to paste, permission justifications, privacy answers, screenshots and promo tiles in English and Hebrew) is in [`store/`](store/README.md). `npm run store-assets` re-renders the images.
- **Releases**: `npm run release` (bumps the version, tests, commits), then `git push`. A new version on `main` runs the [Publish workflow](.github/workflows/publish.yml): tests, build, upload to the Chrome Web Store (API v2, keyless sign-in through Workload Identity Federation), submit for review, then tag `v<version>` and make a GitHub Release with the zips. Setup: [store/README.md](store/README.md).
- **Firefox / Zen**: not published to Firefox Add-ons. Load it by hand (`npm run build:firefox`, then `dist/firefox`), or install from the Chrome Web Store through an add-on that installs Chrome extensions.

## License

[MIT](LICENSE). Security reports: see [SECURITY.md](SECURITY.md).
