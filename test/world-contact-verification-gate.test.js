import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");

test("verified-contact gate is configurable and only applies to citizens created after migration", () => {
  assert.match(api, /SURAYA_REQUIRE_VERIFIED_CONTACTS === "true"/);
  assert.match(api, /citizen\.created_at/);
  assert.match(api, /028_world_verified_contact_accounts/);
  assert.match(api, /createdAt >= gateSince/);
  assert.match(api, /VERIFIED_CONTACT_REQUIRED/);
});

test("contact gate checks verified contacts before issuing an online session", () => {
  const gate = api.indexOf("VERIFIED_CONTACT_REQUIRED");
  const sessionIssue = api.indexOf("const sessionToken=randomBytes(32).toString(\"base64url\")", gate);
  assert.ok(gate > 0);
  assert.ok(sessionIssue > gate);
});
