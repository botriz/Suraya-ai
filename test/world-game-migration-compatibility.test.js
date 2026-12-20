import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("identity challenge purposes remain compatible across startup migrations", async () => {
  const [revocation, game] = await Promise.all([
    readFile(new URL("../migrations/014_world_identity_revocation.sql", import.meta.url), "utf8"),
    readFile(new URL("../migrations/015_world_citizen_game_foundation.sql", import.meta.url), "utf8")
  ]);
  for (const purpose of ["register", "contribution", "profile", "resolve", "revoke", "game-profile", "game-activity", "game-presence"]) {
    assert.ok(revocation.includes(purpose), `Migration 014 rejects ${purpose}`);
    assert.ok(game.includes(purpose), `Migration 015 rejects ${purpose}`);
  }
});
