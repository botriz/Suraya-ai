import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("online city migration stores hashed sessions and bounded virtual presence", async () => {
  const migration = await readFile(new URL("../migrations/016_world_game_online_presence_chat.sql", import.meta.url), "utf8");
  const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
  for (const token of ["world_game_sessions", "session_hash CHAR(64)", "world_game_presence", "position_x BETWEEN -120 AND 120", "position_z BETWEEN -120 AND 120", "world_game_chat", "VARCHAR(280)", "016_world_game_online_presence_chat"]) {
    assert.ok(migration.includes(token), "Missing migration control: " + token);
  }
  assert.match(server, /016_world_game_online_presence_chat\.sql/);
  assert.match(migration, /session_hash CHAR\(64\) NOT NULL UNIQUE/);
});

test("game identity migrations both allow secure online session challenges", async () => {
  const [revocation, game] = await Promise.all([
    readFile(new URL("../migrations/014_world_identity_revocation.sql", import.meta.url), "utf8"),
    readFile(new URL("../migrations/015_world_citizen_game_foundation.sql", import.meta.url), "utf8")
  ]);
  assert.match(revocation, /'game-session'/);
  assert.match(game, /'game-session'/);
});
