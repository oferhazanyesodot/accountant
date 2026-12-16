# Security policy

## Reporting a vulnerability

Please report security issues privately, through GitHub's **Report a vulnerability** button on this repository's **Security** tab (private vulnerability reporting), rather than in a public issue.

Include what you found, how to reproduce it, and which version (`manifest.json` → `version`). You'll get a reply as soon as possible, and a fix will be released before details are made public.

## Design, in short

- **Smallest access**: host permissions only for `login.microsoftonline.com` and `login.microsoft.com`; `activeTab` for the popup; `storage`; `declarativeNetRequestWithHostAccess`. Optional, only when the user turns on closing local sign-in tabs: `http://127.0.0.1/*` and `http://localhost/*`, used only to see a tab's address (no script runs there). No access to other sites, no `tabs`, `cookies`, `webRequest` or `scripting`.
- **No input fields**: the content script reads only the account tiles' email addresses and the sign-in URL. It never reads or fills passwords or other fields.
- **Fails closed**: if the site a sign-in is for can't be determined from the sign-in URL or referrer, nothing is clicked or learned. Only a pick the user makes on Microsoft's own page can teach it an account, and the background accepts that only from a Microsoft sign-in page.
- **No injected values**: `login_hint` is added through declarativeNetRequest with a fixed key, and only an address that passes a strict pattern (`[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}`) is ever stored or used.
- **Loop guard**: at most one automatic click per tab every 30 seconds.
- **No remote code, no network requests**, no dependencies at runtime.
