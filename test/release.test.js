const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { nextVersion } = require("../scripts/release.js");
const { serviceAccountJwt } = require("../.github/cws-publish.js");

test("nextVersion: patch / minor / major / exact", () => {
  assert.equal(nextVersion("2.1.0"), "2.1.1");
  assert.equal(nextVersion("2.1.9", "minor"), "2.2.0");
  assert.equal(nextVersion("2.1.9", "major"), "3.0.0");
  assert.equal(nextVersion("2.1", "patch"), "2.1.1");
  assert.equal(nextVersion("2.1.0", "2.3.0"), "2.3.0");
  assert.throws(() => nextVersion("2.1.0", "2.1.0"), /not above/);
  assert.throws(() => nextVersion("2.1.0", "2.0.9"), /not above/);
  assert.throws(() => nextVersion("2.1.0", "v2.2"), /not a version/);
  assert.throws(() => nextVersion("2.1.0", "70000.0.0"), /not a version/);
});

test("service account JWT is RS256-signed with the right claims", () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const key = {
    client_email: "publisher@example-project.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    private_key_id: "k1",
    token_uri: "https://oauth2.googleapis.com/token",
  };
  const jwt = serviceAccountJwt(key, 1_000_000);
  const [h, c, s] = jwt.split(".");
  const dec = (x) => JSON.parse(Buffer.from(x, "base64url").toString());
  assert.deepEqual(dec(h), { alg: "RS256", typ: "JWT", kid: "k1" });
  assert.deepEqual(dec(c), {
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/chromewebstore",
    aud: key.token_uri,
    iat: 1_000_000,
    exp: 1_003_600,
  });
  assert.ok(crypto.createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(s, "base64url")));
  assert.throws(() => serviceAccountJwt({ client_email: "x" }), /service account/);
});
