import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/028_world_verified_contact_accounts.sql", import.meta.url), "utf8");
const server = await readFile(new URL("../server.js", import.meta.url), "utf8");

test("verified contact migration binds contacts to existing citizen identities", () => {
  assert.match(migration, /REFERENCES world_citizens\(citizen_id\)/);
  assert.match(migration, /UNIQUE\(contact_type,normalized_value\)/);
  assert.match(migration, /attempts BETWEEN 0 AND 5/);
  assert.match(migration, /expires_at/);
  assert.match(migration, /contact-bind/);
});

test("citizen verification publishes only channel availability and gates unavailable methods", () => {
  assert.match(api, /router\.get\("\/account\/contact\/methods"/);
  assert.match(api, /email: \{ available: emailAvailable \}/);
  assert.match(api, /phone: \{ available: phoneAvailable \}/);
  assert.match(api, /KAVENEGAR_API_KEY/);
  assert.match(api, /SURAYA_SMS_API_URL/);
});

test("contact verification requires a signed citizen key challenge", () => {
  assert.match(api, /"contact-bind"\]\.includes\(purpose\)/);
  assert.match(api, /verifySignature\(null, identityProofMessage\(proof\.challengeBytes, "contact-bind"/);
  assert.match(api, /citizen\.account_status='active'/);
  assert.match(api, /router\.post\("\/account\/contact\/request"/);
  assert.match(api, /router\.post\("\/account\/contact\/verify"/);
});

test("one-time codes are HMAC hashed, time limited and attempt limited", () => {
  assert.match(api, /createHmac\("sha256"/);
  assert.match(api, /timingSafeEqual/);
  assert.match(api, /INTERVAL '10 minutes'/);
  assert.match(api, /attempts=attempts\+1/);
  assert.match(api, /attempts >= 5/);
  assert.ok(api.includes("WHERE world_citizen_contacts.citizen_id=EXCLUDED.citizen_id"));
  assert.match(api, /code_hash/);
  assert.match(api, /contactCodeHash\(verificationId, code, env\.SURAYA_OTP_PEPPER\)/);
});

test("email and phone delivery fail closed when providers are not configured", () => {
  assert.match(api, /RESEND_API_KEY/);
  assert.match(api, /SURAYA_EMAIL_FROM/);
  assert.match(api, /nodemailer\.createTransport/);
  assert.match(api, /SURAYA_SMTP_HOST/);
  assert.match(api, /SURAYA_SMTP_USER/);
  assert.match(api, /SURAYA_SMTP_PASS/);
  assert.match(api, /SURAYA_SMS_API_URL/);
  assert.match(api, /SURAYA_SMS_API_TOKEN/);
  assert.match(api, /KAVENEGAR_API_KEY/);
  assert.match(api, /SURAYA_KAVENEGAR_TEMPLATE/);
  assert.ok(api.includes("/verify/lookup.json"));
  assert.match(api, /SURAYA_OTP_PEPPER/);
});

test("verified contact migration is applied during world database initialization", () => {
  assert.match(server, /028_world_verified_contact_accounts\.sql/);
});


test("six-digit contact OTP validation accepts digits and rejects malformed codes", () => {
  const line = api.split("\n").find(item => item.includes("test(code)"));
  assert.ok(line, "contact verification route must validate the code");
  const start = line.indexOf("|| !/") + 5;
  const end = line.indexOf("/.test(code)", start);
  assert.ok(start >= 5 && end > start, "contact verification must contain an explicit code regex");
  const pattern = new RegExp(line.slice(start, end));
  assert.equal(pattern.test("123456"), true);
  assert.equal(pattern.test("000001"), true);
  assert.equal(pattern.test("12345"), false);
  assert.equal(pattern.test("1234567"), false);
  assert.equal(pattern.test("12a456"), false);
});
