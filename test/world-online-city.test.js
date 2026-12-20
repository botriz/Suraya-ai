import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createWorldRouter } from "../world/world-api.js";

let server, baseUrl;
before(async () => {
  const app = express();
  app.use(express.json());
  const pool = {
    async query(sql, params = []) {
      if (sql.startsWith("DELETE FROM world_game_presence")) return { rowCount: 0, rows: [] };
      if (sql.includes("FROM world_game_presence presence")) return { rowCount: 1, rows: [{
        public_id: "citizen-public-id", public_alias: "کاوشگر", character_name: "آرمان",
        archetype: "explorer", level: 2, position_x: 12.5, position_z: -8.25,
        heading: 1.2, last_seen_at: "2026-12-20T10:00:00Z"
      }] };
      if (sql.includes("FROM world_game_chat chat")) return { rowCount: 1, rows: [{
        message_id: 7, body: "سلام شهر!", created_at: "2026-12-20T10:00:00Z",
        public_alias: "کاوشگر", character_name: "آرمان"
      }] };
      return { rowCount: 0, rows: [] };
    }
  };
  app.use("/api/world/v1", createWorldRouter({ pool, isDatabaseReady: () => true }));
  server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/world/v1";
});
after(async () => { if (server) await new Promise(resolve => server.close(resolve)); });

test("public presence returns pseudonymous online avatars only", async () => {
  const response = await fetch(baseUrl + "/game/presence");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.count, 1);
  assert.equal(body.players[0].public_alias, "کاوشگر");
  assert.equal(body.players[0].position_x, 12.5);
  assert.equal(body.transport, "http-polling");
  assert.equal("citizen_id" in body.players[0], false);
  assert.equal("public_key" in body.players[0], false);
});

test("public city chat returns display-safe message records", async () => {
  const response = await fetch(baseUrl + "/game/chat");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.messages[0].body, "سلام شهر!");
  assert.equal(body.messages[0].public_alias, "کاوشگر");
});

test("presence writes require a valid game session and bounded coordinates", async () => {
  const invalid = await fetch(baseUrl + "/game/presence", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ x: 999, z: 0, heading: 0 })
  });
  assert.equal(invalid.status, 400);
  const unauthorized = await fetch(baseUrl + "/game/presence", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ x: 0, z: 0, heading: 0 })
  });
  assert.equal(unauthorized.status, 401);
});

test("city chat writes require an authenticated game session", async () => {
  const response = await fetch(baseUrl + "/game/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "سلام" })
  });
  assert.equal(response.status, 401);
});
