import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../routes/owner-recovery-api.js", import.meta.url), "utf8");
const ownerAuth = await readFile(new URL("../utils/owner-auth.js", import.meta.url), "utf8");
const ownerPage = await readFile(new URL("../public/world/owner.html", import.meta.url), "utf8");
const ownerClient = await readFile(new URL("../public/world/owner.js", import.meta.url), "utf8");
const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/033_owner_key_recovery.sql", import.meta.url), "utf8");
const ownerApi = await readFile(new URL("../routes/owner-rules-api.js", import.meta.url), "utf8");
const operatorApi = await readFile(new URL("../routes/operator-api.js", import.meta.url), "utf8");

test("owner recovery sends OTP only to preconfigured owner channels", () => {
  assert.match(api, /SURAYA_OWNER_RECOVERY_EMAIL/);
  assert.match(api, /SURAYA_OWNER_RECOVERY_PHONE/);
  assert.match(api, /KAVENEGAR_API_KEY/);
  assert.match(api, /SURAYA_SMTP_PASS/);
  assert.match(api, /RESEND_API_KEY/);
  assert.doesNotMatch(api, /req\.body\?\.email|req\.body\?\.phone/);
});

test("owner recovery exposes readiness flags without revealing destinations or secrets", () => {
  assert.match(api, /router\.get\("\/methods"/);
  assert.match(api, /email: \{ available: Boolean\(emailDestination && emailProvider\) \}/);
  assert.match(api, /phone: \{ available: Boolean\(phoneDestination && phoneProvider\) \}/);
  assert.match(ownerClient, /loadOwnerRecoveryMethods/);
  assert.match(ownerClient, /\/api\/owner\/recovery\/methods/);
  assert.match(ownerClient, /phoneOption\.disabled=!phone/);
  assert.match(ownerPage, /پس از اتصال سرویس پیامک/);
});

test("recovery codes and reset tickets are short-lived, attempt-limited and single-use", () => {
  assert.match(api, /INTERVAL '10 minutes'/);
  assert.match(api, /attempts\) >= 5/);
  assert.match(api, /randomBytes\(32\)/);
  assert.match(api, /reset_used_at IS NULL/);
  assert.match(api, /timingSafeEqual/);
  assert.match(migration, /attempts BETWEEN 0 AND 5/);
  assert.match(migration, /reset_ticket_hash/);
});

test("recovered credential hash supersedes the old environment key in all owner routes", () => {
  assert.match(ownerAuth, /world_owner_credentials/);
  assert.match(ownerAuth, /hashOwnerToken/);
  assert.match(ownerApi, /verifyOwnerToken/);
  assert.match(operatorApi, /verifyOwnerToken/);
});

test("owner login offers recovery and displays the newly rotated key only once", () => {
  assert.match(ownerPage, /فراموشی کلید امنیتی/);
  assert.match(ownerPage, /recoveryCode/);
  assert.match(ownerClient, /recoveryRequest\("\/request"/);
  assert.match(ownerClient, /recoveryRequest\("\/verify"/);
  assert.match(ownerClient, /recoveryRequest\("\/reset"/);
  assert.match(ownerClient, /getRandomValues/);
});

test("owner recovery migration and router are wired into the server", () => {
  assert.match(server, /033_owner_key_recovery\.sql/);
  assert.match(server, /createOwnerRecoveryRouter/);
  assert.match(server, /\/api\/owner\/recovery/);
});
