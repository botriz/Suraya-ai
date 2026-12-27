import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("identity purpose constraints preserve verified contact challenges on every startup", () => {
  for (const migration of [
    "../migrations/014_world_identity_revocation.sql",
    "../migrations/015_world_citizen_game_foundation.sql",
    "../migrations/028_world_verified_contact_accounts.sql"
  ]) {
    const sql = read(migration);
    assert.match(sql, /CHECK\s*\(purpose\s+IN\s*\([^)]*'contact-bind'[^)]*\)\)/i, migration);
  }
});

test("identity challenge API accepts every persisted game purpose", () => {
  const api = read("../world/world-api.js");
  assert.match(api, /game-profile","game-activity","game-presence","game-session","contact-bind/);
});
