# Privacy policy

_Accountant (רואה חשבון), browser extension. Last updated: December 16, 2026._

**Accountant collects no data and sends nothing anywhere.** There are no accounts, servers, analytics, ads or third parties.

## What it handles, and where it stays

- **On Microsoft's sign-in pages only** (`login.microsoftonline.com`, `login.microsoft.com`), it reads the sign-in address and the email addresses shown on the "Pick an account" screen, to click the account you picked before for that site, or to note which account you click. It never reads or changes input fields, including passwords.
- **It does not run on any other site.** When you open its popup, it reads the address of the current tab (the browser's `activeTab` permission) to show that site's state. That address is not stored.
- **Optional: local sign-in pages.** If you turn on "Close the tab after a local sign-in", the browser asks you to allow access to `127.0.0.1` and `localhost`. Desktop apps such as the AWS VPN Client end their sign-in on such a page. The extension then only checks whether a tab it saw signing in has reached that page, and closes it. It reads nothing on those pages. Turning the setting off removes the access.
- **Stored in your browser only** (the browser's local extension storage, not synced): the list of sites with the account you picked on each, and your settings (on/off, the domains it is limited to). The theme and language you choose are kept in the extension's own page storage.
- **Export to file** saves the list of sites as a file on your computer, only when you ask.

## Your control

Remove any site from the extension's settings, or turn the extension off with one switch. Removing the extension deletes everything it stored.

## Network

The extension makes no network requests and loads no remote code. It only adds `login_hint` to Microsoft sign-in addresses in your own browser, so Microsoft knows which of your accounts to use.

## Contact

Questions: open an issue in the project's repository.
