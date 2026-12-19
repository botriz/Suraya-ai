import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createWorldRouter } from "../world/world-api.js";

let server, baseUrl;
const pool = {
  async query(sql, params = []) {
    if (sql.includes("FROM world_scenarios WHERE slug=$1 AND is_public=TRUE")) {
      return params[0] === "urban-mobility-flow" || params[0] === "emergency-readiness"
        ? { rowCount: 1, rows: [{ slug: params[0] }] }
        : { rowCount: 0, rows: [] };
    }
    throw new Error("Unexpected SQL: " + sql);
  }
};

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/world/v1", createWorldRouter({ pool, isDatabaseReady: () => true }));
  server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/world/v1";
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test("published scenario preview endpoint returns safe hypothetical model output", async () => {
  const response = await fetch(baseUrl + "/scenarios/urban-mobility-flow/preview", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ inputs: { tripsPerHour: 14000, roadCapacityPerHour: 10000, transitCapacityPerHour: 2000 } })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.preview.assessment, "over-capacity");
  assert.equal(body.preview.safety.liveDataConnected, false);
  assert.equal(body.preview.safety.externalEffectsEnabled, false);
});

test("preview endpoint rejects unsupported scenario and invalid parameters", async () => {
  const missing = await fetch(baseUrl + "/scenarios/not-a-published-scenario/preview", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inputs: {} })
  });
  assert.equal(missing.status, 404);
  const invalid = await fetch(baseUrl + "/scenarios/urban-mobility-flow/preview", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inputs: { tripsPerHour: -1 } })
  });
  assert.equal(invalid.status, 400);
});

test("emergency preview is clearly marked as non-operational tabletop output", async () => {
  const response = await fetch(baseUrl + "/scenarios/emergency-readiness/preview", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inputs: {} })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.preview.safety.operationalRecommendation, false);
  assert.ok(body.preview.assumptions.some(x => x.includes("تمرین رومیزی")));
});
