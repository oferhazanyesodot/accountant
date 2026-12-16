# העלאה ל-Chrome Web Store: צעד אחרי צעד

כל מה שצריך נמצא בתיקייה הזו:

| קובץ | מה זה |
|---|---|
| [`chrome-web-store.md`](chrome-web-store.md) | כל הטקסטים להעתקה, לפי הלשוניות בדשבורד: תיאור בעברית ובאנגלית, קטגוריה, מטרה יחידה, הצדקה לכל הרשאה, תשובות לטופס הפרטיות |
| `assets/icon-128.png` | אייקון החנות |
| `assets/en/`, `assets/he/` | 5 צילומי מסך 1280×800, אריח קידום קטן 440×280, באנר 1400×560, לכל שפה |
| [`../PRIVACY.md`](../PRIVACY.md) | מדיניות הפרטיות (הקישור אליה נכנס לטופס) |
| `assets-src/compose.html` | המקור של התמונות. `npm run store-assets` מרנדר אותן מחדש |

כל הנתונים בתמונות פיקטיביים: contoso.com, fabrikam.com, "Dana Cohen".

## לפני ההעלאה

1. **ריפו ציבורי:** https://github.com/oferhazanyesodot/accountant. מדיניות הפרטיות: https://github.com/oferhazanyesodot/accountant/blob/main/PRIVACY.md (כבר מוכנס בטקסטים).
2. **גרסה.** כל העלאה צריכה מספר גרסה גבוה יותר ב-`manifest.json` (וב-`package.json`).
3. **בנייה ובדיקה:**
   ```bash
   npm test
   npm run build
   ```
   מעלים את `dist/accountant-chrome-<version>.zip`.

## בדשבורד

1. https://chrome.google.com/webstore/devconsole: בפעם הראשונה נרשמים כמפתח (תשלום חד-פעמי) ומאמתים כתובת מייל.
2. **New item** → מעלים את ה-zip.
3. **Store listing**: מדביקים את התיאור באנגלית. מוסיפים שפה → Hebrew ומדביקים את התיאור בעברית. מעלים את התמונות לכל שפה. קטגוריה, דף בית, תמיכה.
4. **Privacy practices**: מטרה יחידה, הצדקה לכל הרשאה, "No remote code", לא מסמנים אף סוג נתונים, מסמנים את שלוש ההצהרות, ומדביקים את קישור מדיניות הפרטיות.
5. **Distribution**: Public (או Unlisted, למי שיש קישור), כל האזורים, חינם.
6. **Submit for review.** הבדיקה לוקחת בדרך כלל כמה ימים. הרשאות על אתרי התחברות עלולות להאריך אותה. ההצדקות בקובץ כתובות כדי לענות על השאלות שהבודקים שואלים.

## פיירפוקס / Zen

לא מעלים ל-Firefox Add-ons. בפיירפוקס טוענים את התוסף מחנות כרום דרך תוסף שמתקין תוספי כרום, או מריצים `npm run build:firefox` וטוענים ידנית את `dist/firefox` (`about:debugging` → Load Temporary Add-on).

## פרסום אוטומטי (אחרי ההעלאה הראשונה)

אחרי שהגרסה הראשונה עלתה ידנית, כל גרסה הבאה עולה מגיטהאב:

```bash
npm run release              # 2.1.0 → 2.1.1  (או: -- minor / -- major / -- 2.3.0)
git push --follow-tags
```

`npm run release` מעלה את מספר הגרסה, מריץ בדיקות, ויוצר commit ותג. הדחיפה של התג מפעילה את [`publish.yml`](../.github/workflows/publish.yml): בדיקות, בנייה, העלאה לחנות ושליחה לבדיקה, ו-Release בגיטהאב עם ה-zip. הטקסטים והתמונות בחנות לא מתעדכנים מכאן; משנים אותם בדשבורד.

### הגדרה חד-פעמית

1. **Google Cloud**: https://console.cloud.google.com → פרויקט חדש (למשל `accountant-publish`) → APIs & Services → Library → **Chrome Web Store API** → Enable.
2. **Service account**: IAM & Admin → Service Accounts → Create (בלי תפקידים) → בתוכו Keys → Add key → JSON. נשמר קובץ JSON.
3. **חיבור לחנות**: בדשבורד של החנות → **Account** → מוסיפים את המייל של ה-service account (`…@….iam.gserviceaccount.com`).
4. **מזהים**: Publisher ID נמצא בדשבורד תחת Publisher → Settings. Extension ID נמצא בלשונית Package של התוסף.
5. **שמירה בגיטהאב** (מהתיקייה של הפרויקט):
   ```bash
   gh secret set CWS_SERVICE_ACCOUNT_KEY < ~/Downloads/<הקובץ>.json
   ```
   ```bash
   gh variable set CWS_PUBLISHER_ID --body "<publisher id>"
   ```
   ```bash
   gh variable set CWS_EXTENSION_ID --body "<extension id>"
   ```
   ואז מוחקים את קובץ ה-JSON מהמחשב. המפתח נשמר רק בגיטהאב כ-secret.

בדיקה בלי לשלוח לבדיקת החנות: GitHub → Actions → Publish → Run workflow → מסמנים "Upload to the store without submitting for review".
