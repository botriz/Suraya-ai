import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import express from "express";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { createWorldRouter } from "../world/world-api.js";
import { createOperatorRouter } from "../routes/operator-api.js";

let publicServer, operatorServer, publicUrl, operatorUrl;
const citizenId = "11111111-1111-4111-8111-111111111111";
const contributionId = "22222222-2222-4222-8222-222222222222";
const publicPool = {
  async query(sql, params = []) {
    if (sql.includes("COUNT(*)") && sql.includes("FROM world_citizens")) return { rowCount: 1, rows: [{ count: 2 }] };
    if (sql.includes("COUNT(*)") && sql.includes("FROM world_contributions")) return { rowCount: 1, rows: [{ count: 5 }] };
    if (sql.includes("GROUP BY citizen.citizen_id") && sql.includes("ORDER BY reputation_points")) return { rowCount: 1, rows: [{ public_id: citizenId, public_alias: "نقشه‌ساز", verified_contributions: 5, reputation_points: 55 }] };
    if (sql.includes("WHERE citizen.public_id=$1") && sql.includes("GROUP BY citizen.citizen_id")) return { rowCount: 1, rows: [{ public_id: citizenId, public_alias: "نقشه‌ساز", verified_contributions: 5, reputation_points: 55 }] };
    if (sql.includes("SUM(contribution.reputation_points)")) return { rowCount: 1, rows: [{ total: 55 }] };
    if (sql.includes("GROUP BY contribution.contribution_type")) return { rowCount: 1, rows: [{ contribution_type: "mapping", verified_count: 5, reputation_points: 55 }] };
    if (sql.includes("FROM world_contributions contribution") && sql.includes("ORDER BY contribution.created_at DESC")) return { rowCount: 1, rows: [{ public_id: contributionId, contribution_type: "mapping", title: "ثبت نقطهٔ میراثی", summary: "یک نقطهٔ مرجع با منبع بررسی‌شده ثبت شد.", reputation_points: 11, public_alias: "نقشه‌ساز" }] };
    throw new Error("Unexpected public SQL: " + sql);
  }
};

let nextCitizen = 10, nextContribution = 20, nextEvent = 1;
let lastHash = "0".repeat(64);
const auditEvents = [];
const operatorPool = {
  async query(sql, params = []) {
    if (sql.includes("SELECT contribution_type,evidence_url,source_slug FROM world_contributions")) return { rowCount: 1, rows: [{ contribution_type: "mapping", evidence_url: "https://example.org/evidence", source_slug: null }] };
    if (sql.includes("FROM world_participation_events")) return { rowCount: auditEvents.length, rows: sql.includes("ORDER BY event_id ASC") ? auditEvents.slice() : auditEvents.slice().reverse() };
    if (sql.includes("FROM world_participation_chain")) return { rowCount: 1, rows: [{ last_event_id: nextEvent - 1, last_event_hash: lastHash }] };
    throw new Error("Unexpected operator pool query: " + sql);
  },
  async connect() {
    return {
      async query(sql, params = []) {
        if (["BEGIN","COMMIT","ROLLBACK"].includes(sql)) return { rowCount: 0, rows: [] };
        if (sql.includes("SELECT last_event_hash")) return { rowCount: 1, rows: [{ last_event_hash: lastHash }] };
        if (sql.includes("INSERT INTO world_citizens")) {
          const row = { citizen_id: nextCitizen++, public_id: params[0], public_alias: params[1], display_name: params[2], account_status: "active", identity_model: "operator-created-pseudonym", public_profile: params[3], created_at: new Date().toISOString() };
          this.lastCitizen = row;
          return { rowCount: 1, rows: [row] };
        }
        if (sql.includes("SELECT citizen_id FROM world_citizens WHERE public_id=$1")) return { rowCount: 1, rows: [{ citizen_id: this.lastCitizen?.citizen_id || 10 }] };
        if (sql.includes("SELECT citizen_id FROM world_citizens WHERE public_id=$1 AND account_status='active'")) return { rowCount: 1, rows: [{ citizen_id: 10 }] };
        if (sql.includes("INSERT INTO world_contributions")) {
          const row = { contribution_id: nextContribution++, public_id: params[0], contribution_type: params[2], title: params[3], summary: params[4], review_status: "pending", reputation_points: 0, created_at: new Date().toISOString() };
          this.lastContribution = row;
          return { rowCount: 1, rows: [row] };
        }
        if (sql.includes("SELECT contribution_id FROM world_contributions")) return { rowCount: 1, rows: [{ contribution_id: this.lastContribution?.contribution_id || 20 }] };
        if (sql.includes("UPDATE world_contributions")) return { rowCount: 1, rows: [{ contribution_id: 20, citizen_id: 10, public_id: contributionId, review_status: params[1], reputation_points: params[2], contribution_type: "mapping", title: "ثبت نقطهٔ میراثی", evidence_url: "https://example.org/evidence", source_slug: null, public_visibility: params[4] }] };
        if (sql.includes("INSERT INTO world_participation_events")) {
          const row = { event_id: nextEvent++, event_type: params[0], citizen_id: params[1], contribution_id: params[2], payload: JSON.parse(params[3]), canonical_payload: params[4], previous_hash: params[5], event_hash: params[6], created_at: new Date().toISOString() };
          auditEvents.push(row);
          return { rowCount: 1, rows: [row] };
        }
        if (sql.includes("UPDATE world_participation_chain")) { lastHash = params[1]; return { rowCount: 1, rows: [] }; }
        throw new Error("Unexpected operator transaction SQL: " + sql);
      },
      release() {}
    };
  }
};

before(async () => {
  const publicApp = express();
  publicApp.use("/api/world/v1", createWorldRouter({ pool: publicPool, isDatabaseReady: () => true }));
  publicServer = createServer(publicApp);
  await new Promise(resolve => publicServer.listen(0, "127.0.0.1", resolve));
  publicUrl = "http://127.0.0.1:" + publicServer.address().port;

  const operatorApp = express();
  operatorApp.use(express.json());
  operatorApp.use("/api/operator/v1", createOperatorRouter({ pool: operatorPool, getToken: () => "test-secret" }));
  operatorServer = createServer(operatorApp);
  await new Promise(resolve => operatorServer.listen(0, "127.0.0.1", resolve));
  operatorUrl = "http://127.0.0.1:" + operatorServer.address().port;
});
after(async () => {
  for (const server of [publicServer, operatorServer]) if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test("public reputation policy exposes transparent non-financial scoring rules", async () => {
  const response = await fetch(publicUrl + "/api/world/v1/participation/reputation-policy");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.policy.version, "suraya-reputation-v1");
  assert.equal(body.policy.financialValue, false);
  assert.equal(body.policy.transferable, false);
  assert.equal(body.policy.scoring.humanReviewRequired, true);
});

test("public participation overview exposes only verified non-financial totals", async () => {
  const response = await fetch(publicUrl + "/api/world/v1/participation");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.counts.activePublicCitizens, 2);
  assert.equal(body.counts.verifiedPublicContributions, 5);
  assert.equal(body.counts.nonFinancialReputationPoints, 55);
  assert.equal(body.publicSelfRegistration, false);
  assert.equal(body.financialValue, false);
});

test("public feed returns verified contributions without evidence links or private notes", async () => {
  const response = await fetch(publicUrl + "/api/world/v1/participation/contributions");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.contributions.length, 1);
  assert.equal(body.contributions[0].public_alias, "نقشه‌ساز");
  assert.equal("evidence_url" in body.contributions[0], false);
  assert.equal("reviewer_note" in body.contributions[0], false);
});

test("public leaderboard contains pseudonyms and non-financial points only", async () => {
  const response = await fetch(publicUrl + "/api/world/v1/participation/leaderboard");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.leaderboard[0].public_alias, "نقشه‌ساز");
  assert.equal(body.rankingBasis, "verified-non-financial-contributions");
});

test("public citizen profile validates UUID and returns only public aggregate", async () => {
  const invalid = await fetch(publicUrl + "/api/world/v1/participation/citizens/nope");
  assert.equal(invalid.status, 400);
  const response = await fetch(publicUrl + "/api/world/v1/participation/citizens/" + citizenId);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.citizen.public_alias, "نقشه‌ساز");
  assert.equal("display_name" in body.citizen, false);
});

test("operator participation routes require bearer authorization", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/citizens", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: "شهروند", publicAlias: "شهروند" }) });
  assert.equal(response.status, 401);
});

test("operator creates pseudonymous citizen with no PII fields", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/citizens", {
    method: "POST", headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: "شهروند نمونه", publicAlias: "نقشه‌ساز", email: "ignored@example.com", phone: "ignored" })
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.citizen.identity_model, "operator-created-pseudonym");
  assert.equal(body.citizen.public_profile, false);
  assert.equal("email" in body.citizen, false);
  assert.match(body.audit.eventHash, /^[a-f0-9]{64}$/);
});

test("operator rejects malformed contribution before database write", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/contributions", {
    method: "POST", headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ citizenPublicId: citizenId, type: "financial-transfer", title: "پرداخت", summary: "این نباید به عنوان مشارکت ثبت شود." })
  });
  assert.equal(response.status, 400);
});

test("operator submits pending contribution with zero reputation", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/contributions", {
    method: "POST", headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ citizenPublicId: citizenId, type: "mapping", title: "ثبت نقطهٔ میراثی", summary: "یک نقطهٔ مرجع با منبع بررسی‌شده ثبت شد.", evidenceUrl: "https://example.org/evidence" })
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.contribution.review_status, "pending");
  assert.equal(body.contribution.reputation_points, 0);
});

test("operator receives a transparent recommendation for a contribution", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/contributions/" + contributionId + "/recommendation", {
    method: "POST", headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ impactScore: 1, qualityScore: 1 })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.recommendation.suggestedPoints, 20);
  assert.equal(body.recommendation.financialValue, false);
});

test("operator must explain any deviation from the suggested score", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/contributions/" + contributionId + "/review", {
    method: "PATCH", headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ status: "verified", reputationPoints: 21, impactScore: 1, qualityScore: 1, reviewerNote: "اختلاف", publicVisibility: true })
  });
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.suggestedPoints, 20);
});

test("operator awards reputation only after verification", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/contributions/" + contributionId + "/review", {
    method: "PATCH", headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ status: "verified", reputationPoints: 20, impactScore: 1, qualityScore: 1, reviewerNote: "منبع بررسی شد", publicVisibility: true })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.contribution.review_status, "verified");
  assert.equal(body.contribution.reputation_points, 20);
  assert.equal(body.recommendation.suggestedPoints, 20);
  assert.equal(auditEvents[2].payload.policyVersion, "suraya-reputation-v1");
  assert.equal(body.contribution.public_visibility, true);
  assert.equal(auditEvents.length, 3);
  assert.notEqual(auditEvents[0].event_hash, auditEvents[1].event_hash);
  assert.equal(auditEvents[1].previous_hash, auditEvents[0].event_hash);
});

test("operator can independently verify the participation hash chain", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/participation/audit/verify", {
    headers: { Authorization: "Bearer test-secret" }
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.chainValid, true);
  assert.equal(body.checkedEvents, 3);
  assert.equal(body.integrityModel, "sha256-hash-linked-append-only");
});

test("operator cannot award points to rejected or pending contributions", async () => {
  const response = await fetch(operatorUrl + "/api/operator/v1/world/contributions/" + contributionId + "/review", {
    method: "PATCH", headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ status: "rejected", reputationPoints: 2 })
  });
  assert.equal(response.status, 400);
});

test("participation migration establishes append-only hash-linked audit and no financial assets", async () => {
  const migration = await readFile(new URL("../migrations/012_world_citizen_participation_ledger.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_citizens/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_contributions/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_participation_events/);
  assert.match(migration, /world_participation_events_no_update/);
  assert.match(migration, /REPEAT\('0',64\)/);
  assert.match(migration, /canonical_payload TEXT NOT NULL/);
  assert.match(migration, /public_profile BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.match(migration, /public_visibility BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.match(migration, /financialValue":false/);
  assert.match(migration, /publicSelfRegistration":false/);
});
