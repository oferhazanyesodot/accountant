const test = require("node:test");
const assert = require("node:assert");
const { STRINGS } = require("../src/ui/i18n.js");
const he = require("../_locales/he/messages.json");
const en = require("../_locales/en/messages.json");

test("Hebrew and English have the same keys, and the same kind of value", () => {
  assert.deepEqual(Object.keys(STRINGS.he).sort(), Object.keys(STRINGS.en).sort());
  for (const k of Object.keys(STRINGS.he)) assert.equal(typeof STRINGS.he[k], typeof STRINGS.en[k], k);
});

test("functions take the same values in both languages", () => {
  const parts = (v) => [].concat(v).map((p) => (typeof p === "string" ? "s" : "ltr")).join();
  assert.equal(parts(STRINGS.he.signsInAs("a@b.com")), parts(STRINGS.en.signsInAs("a@b.com")));
  assert.equal(STRINGS.en.imported(1, 0), "Imported 1 site.");
  assert.equal(STRINGS.en.imported(3, 2), "Imported 3 sites. 2 already here, left as is.");
  assert.equal(STRINGS.he.imported(1, 1), "יובא אתר אחד. אתר אחד שכבר קיים לא השתנה.");
});

test("store listing: same messages in both languages", () => {
  assert.deepEqual(Object.keys(he).sort(), Object.keys(en).sort());
  assert.equal(en.extName.message, "Accountant");
  assert.equal(he.extName.message, "רואה חשבון");
});

test("store summary fits the Chrome Web Store's 132 characters", () => {
  for (const m of [he, en]) assert.ok(m.extDescription.message.length <= 132, m.extDescription.message.length);
  for (const m of [he, en]) assert.ok(m.extName.message.length <= 45);
});
