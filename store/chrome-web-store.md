# Chrome Web Store: what to paste where

Dashboard: https://chrome.google.com/webstore/devconsole → **New item** → upload `dist/accountant-chrome-<version>.zip`.

The name and the short summary come from the package (`_locales/*/messages.json`), in English and Hebrew. Everything below is typed into the dashboard.

---

## Store listing tab

### Description, English (default language)

```
Accountant remembers which Microsoft account you use on each site, and signs you in with it next time, without Microsoft's "Pick an account" screen.

If you have more than one Microsoft account (work, school, a client's tenant, an admin account), every sign-in starts with the same question: which account? Accountant learns the answer once per site, and answers it for you from then on.

HOW IT WORKS
• Learns, never guesses: the first time you sign in to a site, the picker shows as usual. The account you click is saved for that site, and a ✓ appears on the toolbar icon.
• Skips the screen: next time, Accountant tells Microsoft which account to use, so the picker doesn't appear at all.
• Picks for you: if a site asks for the picker anyway, Accountant clicks the saved account.
• A different account per site: one site with your work account, another with a client's.

YOU STAY IN CONTROL
• The popup shows which account the current site uses. Its ⋯ menu lets you pick another account, or always pick by hand on that site.
• Settings list every site. Remove any of them, add sites to always pick by hand, and export or import the list.
• Limit it to certain domains (for example your company's), or let it work everywhere.
• One switch turns it all off.

PRIVATE BY DESIGN
• Runs only on Microsoft's sign-in pages (login.microsoftonline.com, login.microsoft.com). It doesn't run on, or read, any other site.
• Never reads or fills passwords, or any other input field.
• Everything stays in your browser. No accounts, no servers, no analytics, no network requests.
• Open source: https://github.com/oferhazanyesodot/accountant

In English and Hebrew, light and dark.

Accountant is an independent project. It is not affiliated with or endorsed by Microsoft.
```

### Description, Hebrew (add language → Hebrew)

```
רואה חשבון זוכר עם איזה חשבון מייקרוסופט נכנסים לכל אתר, ונכנס איתו בפעם הבאה, בלי מסך "בחירת חשבון".

מי שיש לו יותר מחשבון מייקרוסופט אחד (עבודה, לימודים, חשבון של לקוח, חשבון אדמין) נתקל באותה שאלה בכל התחברות: עם איזה חשבון? רואה חשבון לומד את התשובה פעם אחת לכל אתר, ועונה עליה בשבילך מאז.

איך זה עובד
• לומד, לא מנחש: בהתחברות הראשונה לאתר מסך הבחירה מופיע כרגיל. החשבון שבחרת נשמר לאתר הזה, ו-✓ מופיע על אייקון התוסף.
• מדלג על המסך: בפעם הבאה רואה חשבון אומר למייקרוסופט באיזה חשבון להשתמש, והמסך לא מופיע בכלל.
• בוחר בשבילך: אם אתר מבקש את מסך הבחירה בכל זאת, רואה חשבון לוחץ על החשבון השמור.
• חשבון אחר לכל אתר: אתר אחד עם חשבון העבודה, אחר עם החשבון של הלקוח.

השליטה אצלך
• החלון של התוסף מראה עם איזה חשבון האתר הנוכחי מתחבר. מתפריט ה-⋯ אפשר לבחור חשבון אחר, או לבחור תמיד ידנית באתר הזה.
• בהגדרות רואים את כל האתרים: מסירים, מוסיפים אתרים לבחירה ידנית, ומייצאים או מייבאים את הרשימה.
• אפשר להגביל לדומיינים מסוימים (למשל של החברה), או לתת לו לעבוד בכל מקום.
• מתג אחד מכבה הכל.

פרטי מהיסוד
• רץ רק בדפי ההתחברות של מייקרוסופט (login.microsoftonline.com, login.microsoft.com). לא רץ ולא קורא שום אתר אחר.
• אף פעם לא קורא או ממלא סיסמאות, או כל שדה אחר.
• הכל נשאר בדפדפן. בלי חשבונות, בלי שרתים, בלי אנליטיקס, בלי בקשות רשת.
• קוד פתוח: https://github.com/oferhazanyesodot/accountant

בעברית ובאנגלית, בבהיר ובכהה.

רואה חשבון הוא פרויקט עצמאי, ואינו קשור למייקרוסופט או מאושר על ידה.
```

### Category
**Tools** (under Productivity; or **Workflow & Planning**)

### Graphic assets (`store/assets/`)
| Field | English | Hebrew |
|---|---|---|
| Store icon (128×128) | `icon-128.png` | same |
| Screenshots (1280×800, up to 5) | `en/screenshot-1.png` … `-5.png` | `he/screenshot-1.png` … `-5.png` |
| Small promo tile (440×280) | `en/promo-small-440x280.png` | `he/promo-small-440x280.png` |
| Marquee promo tile (1400×560, optional) | `en/promo-marquee-1400x560.png` | `he/promo-marquee-1400x560.png` |

Upload the English set under English, and the Hebrew set under Hebrew.

### Additional fields
- **Official URL**: none (leave empty)
- **Homepage URL**: `https://github.com/oferhazanyesodot/accountant`
- **Support URL**: `https://github.com/oferhazanyesodot/accountant/issues`
- **Mature content**: No

---

## Privacy practices tab

### Single purpose
```
Signs the user in to each website with the Microsoft account they chose there before, by skipping or completing Microsoft's "Pick an account" screen.
```

### Permission justifications

**storage**
```
Saves, on the user's device only, which Microsoft account the user picked for each site, and the user's settings (on/off, domain limit). Nothing is synced or sent anywhere.
```

**declarativeNetRequestWithHostAccess**
```
Adds login_hint=<the account the user picked for that site> to Microsoft sign-in URLs (login.microsoftonline.com, login.microsoft.com) for sites where the user already picked an account, so Microsoft skips its "Pick an account" screen. Rules act only on those two Microsoft hosts, and only on sign-in requests whose redirect_uri is a site the user picked an account for.
```

**activeTab**
```
When the user opens the extension's popup, it reads the address of the current tab to show that site's state (which account it signs in with, or that it is set to "pick by hand"). The extension has no access to any site otherwise.
```

**Host permissions** (`https://login.microsoftonline.com/*`, `https://login.microsoft.com/*`)
```
A content script runs only on Microsoft's sign-in pages. On the "Pick an account" screen it reads the email addresses on the account tiles, clicks the tile of the account the user picked before for that site, or notes which tile the user clicks. It never reads or changes input fields, including passwords. The declarativeNetRequest rules also need these hosts.

Optional, off by default (http://127.0.0.1/*, http://localhost/*): asked for only when the user turns on "Close the tab after a local sign-in". Desktop apps such as the AWS VPN Client end their Microsoft sign-in on a local page (http://127.0.0.1:35001, "Authentication successful"). With this access the extension can see that the tab reached that page and close it, only on the ports the user lists (default 35001). It reads nothing on those pages and runs no script there.
```

### Remote code
**No, I am not using remote code.**
```
All code is in the package. The extension loads no remote scripts and makes no network requests.
```

### Data usage
Check **nothing** in the list of data types: the extension doesn't collect or transmit any user data. (The account list is stored on the device only; Chrome's definition of "collect" is sending data off the device.)

Then tick all three certifications:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

### Privacy policy URL
```
https://github.com/oferhazanyesodot/accountant/blob/main/PRIVACY.md
```

---

## Distribution tab
- **Visibility**: Public (or Unlisted, to share by link only)
- **Regions**: All regions
- **Payments**: Free

## Account (one time)
- Developer registration fee (one time, paid by you in the dashboard)
- A contact email on the account must be verified before publishing
