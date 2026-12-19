import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import express from "express";
import { createServer } from "node:http";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { createWorldRouter } from "../world/world-api.js";

let server, baseUrl;
const { publicKey: publicKeyObject, privateKey } = generateKeyPairSync("ed25519");
const publicKey = publicKeyObject.export({ format: "der", type: "spki" }).toString("base64url");
const fingerprint = createHash("sha256").update(Buffer.from(publicKey, "base64url")).digest("hex");
const challenges = new Map();
let citizen = null, nextEvent = 1, nextContribution = 1, lastRegisterRequest = null;
const citizens = new Map();
let lastHash = "0".repeat(64);
const auditEvents = [];
const contributions = [];

function proofMessage(challenge, purpose, payload) {
  const challengeBytes = Buffer.from(challenge, "base64url");
  const canonical = JSON.stringify({ protocol: "SURAYA-ID-V1", purpose, payload });
  const digest = createHash("sha256").update(canonical).digest();
  return Buffer.concat([Buffer.from("SURAYA-ID-V1\\0"), challengeBytes, digest]);
}
function signed(challenge, purpose, payload) {
  return sign(null, proofMessage(challenge, purpose, payload), privateKey).toString("base64url");
}

const pool = {
  async query(sql, params = []) {
    if (sql.includes("DELETE FROM world_identity_challenges")) return { rowCount: 0, rows: [] };
    if (sql.includes("SELECT 1 FROM world_citizens WHERE key_fingerprint=$1 LIMIT 1")) {
      const found = citizens.get(params[0]); return { rowCount: found ? 1 : 0, rows: found ? [{ one: 1 }] : [] };
    }
    if (sql.includes("SELECT 1 FROM world_citizens WHERE key_fingerprint=$1 AND identity_model")) {
      const found = citizens.get(params[0]); return { rowCount: found && found.account_status === "active" ? 1 : 0, rows: found ? [{ one: 1 }] : [] };
    }
    if (sql.includes("INSERT INTO world_identity_challenges")) {
      challenges.set(params[0], { challenge_id: params[0], key_fingerprint: params[1], challenge_hash: params[2], purpose: params[3], consumed_at: null });
      return { rowCount: 1, rows: [{ expires_at: new Date(Date.now() + 300000).toISOString() }] };
    }
    throw new Error("Unexpected pool SQL: " + sql);
  },
  async connect() {
    return {
      async query(sql, params = []) {
        if (["BEGIN","COMMIT","ROLLBACK"].includes(sql)) return { rowCount: 0, rows: [] };
        if (sql.includes("SELECT challenge_id,key_fingerprint,challenge_hash")) {
          const row = challenges.get(params[0]);
          return row && row.purpose === "register" && !row.consumed_at
            ? { rowCount: 1, rows: [row] } : { rowCount: 0, rows: [] };
        }
        if (sql.includes("SELECT challenge.key_fingerprint,challenge.challenge_hash")) {
          const row = challenges.get(params[0]); const found = row ? citizens.get(row.key_fingerprint) : null;
          return row && ["resolve","revoke"].includes(row.purpose) && !row.consumed_at && found
            ? { rowCount: 1, rows: [{ key_fingerprint: row.key_fingerprint, challenge_hash: row.challenge_hash, citizen_id: found.citizen_id, public_id: found.public_id, public_alias: found.public_alias, identity_model: found.identity_model, public_profile: found.public_profile, public_key: found.public_key, account_status: found.account_status }] }
            : { rowCount: 0, rows: [] };
        }
        if (sql.includes("SELECT challenge.key_fingerprint,citizen.citizen_id,citizen.public_id,citizen.public_key")) {
          const row = challenges.get(params[0]); const found = row ? citizens.get(row.key_fingerprint) : null;
          return row && row.purpose === "contribution" && !row.consumed_at && found
            ? { rowCount: 1, rows: [{ key_fingerprint: row.key_fingerprint, citizen_id: found.citizen_id, public_id: found.public_id, public_key: found.public_key }] }
            : { rowCount: 0, rows: [] };
        }
        if (sql.includes("SELECT challenge.key_fingerprint,citizen.citizen_id,citizen.public_id")) {
          const row = challenges.get(params[0]); const found = row ? citizens.get(row.key_fingerprint) : null;
          return row && row.purpose === "profile" && !row.consumed_at && found
            ? { rowCount: 1, rows: [{ key_fingerprint: row.key_fingerprint, citizen_id: found.citizen_id, public_id: found.public_id }] }
            : { rowCount: 0, rows: [] };
        }
        if (sql.includes("SELECT challenge_hash FROM world_identity_challenges")) {
          const row = challenges.get(params[0]);
          return row ? { rowCount: 1, rows: [{ challenge_hash: row.challenge_hash }] } : { rowCount: 0, rows: [] };
        }
        if (sql.includes("SELECT public_key FROM world_citizens")) { const found = [...citizens.values()].find(item => item.citizen_id === params[0]); return { rowCount: found ? 1 : 0, rows: found ? [{ public_key: found.public_key }] : [] }; }
        if (sql.includes("INSERT INTO world_citizens")) {
          citizen = { citizen_id: 7 + citizens.size, public_id: params[0], public_alias: params[1], display_name: params[2], identity_model: "self-controlled-key", public_key: params[2], key_fingerprint: params[3], public_profile: false, account_status: "active" }; citizens.set(citizen.key_fingerprint, citizen);
          return { rowCount: 1, rows: [{ citizen_id: citizen.citizen_id, public_id: citizen.public_id, public_alias: citizen.public_alias, identity_model: citizen.identity_model, public_profile: citizen.public_profile, created_at: new Date().toISOString() }] };
        }
        if (sql.includes("UPDATE world_citizens SET account_status='suspended'")) { const found = [...citizens.values()].find(item => item.citizen_id === params[0]); found.account_status = "suspended"; found.public_profile = false; return { rowCount: 1, rows: [] }; }
        if (sql.includes("UPDATE world_contributions SET public_visibility=FALSE")) return { rowCount: contributions.length, rows: [] };
        if (sql.includes("UPDATE world_citizens SET public_profile")) {
          const found = [...citizens.values()].find(item => item.citizen_id === params[0]); found.public_profile = params[1];
          return { rowCount: 1, rows: [] };
        }
        if (sql.includes("UPDATE world_identity_challenges SET consumed_at")) {
          const row = challenges.get(params[0]); if (row) row.consumed_at = new Date().toISOString();
          return { rowCount: row ? 1 : 0, rows: [] };
        }
        if (sql.includes("SELECT last_event_hash FROM world_participation_chain")) return { rowCount: 1, rows: [{ last_event_hash: lastHash }] };
        if (sql.includes("INSERT INTO world_participation_events")) {
          const event = { event_id: nextEvent++, event_type: params[0], citizen_id: params[1], payload: JSON.parse(params[2]), canonical_payload: params[3], previous_hash: params[4], event_hash: params[5] };
          auditEvents.push(event);
          return { rowCount: 1, rows: [{ event_id: event.event_id }] };
        }
        if (sql.includes("UPDATE world_participation_chain")) { lastHash = params[1]; return { rowCount: 1, rows: [] }; }
        if (sql.includes("INSERT INTO world_contributions")) {
          const item = { public_id: params[0], citizen_id: params[1], contribution_type: params[2], title: params[3], summary: params[4], review_status: "pending", reputation_points: 0, created_at: new Date().toISOString() };
          contributions.push(item); return { rowCount: 1, rows: [item] };
        }
        throw new Error("Unexpected transaction SQL: " + sql);
      },
      release() {}
    };
  }
};

before(async () => {
  const app = express(); app.use(express.json());
  app.use("/api/world/v1", createWorldRouter({ pool, isDatabaseReady: () => true }));
  server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = "http://127.0.0.1:" + server.address().port;
});
after(async () => { if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });

async function challenge(purpose) {
  const response = await fetch(baseUrl + "/api/world/v1/identity/challenge", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicKey, purpose })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  return body;
}

test("identity challenge accepts Ed25519 keys and rejects unsupported key algorithms", async () => {
  const response = await fetch(baseUrl + "/api/world/v1/identity/challenge", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicKey, purpose: "register" })
  });
  assert.equal(response.status, 200);
  const bad = await fetch(baseUrl + "/api/world/v1/identity/challenge", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicKey: Buffer.from("not-a-key").toString("base64url"), purpose: "register" })
  });
  assert.equal(bad.status, 400);
});

test("citizen can register a pseudonymous identity with a payload-bound Ed25519 proof", async () => {
  const issued = await challenge("register");
  const payload = { publicAlias: "شهروند-کلیدی" };
  lastRegisterRequest = { challengeId: issued.challengeId, challenge: issued.challenge, signature: signed(issued.challenge, "register", payload), publicKey, publicAlias: payload.publicAlias };
  const response = await fetch(baseUrl + "/api/world/v1/identity/register", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(lastRegisterRequest)
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.citizen.identity_model, "self-controlled-key");
  assert.equal(body.citizen.public_profile, false);
  assert.equal("public_key" in body.citizen, false);
  assert.match(body.audit.eventHash, /^[a-f0-9]{64}$/);
});

test("restored key can resolve its pseudonymous citizen record without server-side private key", async () => {
  const issued = await challenge("resolve");
  const response = await fetch(baseUrl + "/api/world/v1/identity/resolve", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: issued.challengeId, challenge: issued.challenge, signature: signed(issued.challenge, "resolve", {}) })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.citizen.identity_model, "self-controlled-key");
  assert.equal(body.citizen.public_alias, "شهروند-کلیدی");
  assert.equal("public_key" in body.citizen, false);
});

test("identity challenge is single-use and cannot be replayed", async () => {
  const response = await fetch(baseUrl + "/api/world/v1/identity/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lastRegisterRequest) });
  assert.equal(response.status, 401);
});

test("registration signature cannot be reused for a different alias", async () => {
  const pair = generateKeyPairSync("ed25519");
  const alternatePublic = pair.publicKey.export({ format: "der", type: "spki" }).toString("base64url");
  const issueResponse = await fetch(baseUrl + "/api/world/v1/identity/challenge", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ publicKey: alternatePublic, purpose: "register" })
  });
  const issued = await issueResponse.json();
  const original = { publicAlias: "نام-اصلی" };
  const sig = sign(null, proofMessage(issued.challenge, "register", original), pair.privateKey).toString("base64url");
  const response = await fetch(baseUrl + "/api/world/v1/identity/register", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: issued.challengeId, challenge: issued.challenge, signature: sig, publicKey: alternatePublic, publicAlias: "نام-تغییریافته" })
  });
  assert.equal(response.status, 401);
});

test("citizen can change public profile consent with a signed one-time challenge", async () => {
  const issued = await challenge("profile");
  const payload = { publicProfile: true };
  const response = await fetch(baseUrl + "/api/world/v1/identity/profile", {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: issued.challengeId, challenge: issued.challenge, signature: signed(issued.challenge, "profile", payload), ...payload })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.publicProfile, true);
});

test("citizen can submit a signed contribution but receives no immediate points", async () => {
  const issued = await challenge("contribution");
  const payload = { type: "research", title: "پژوهش دربارهٔ شهر", summary: "یک توضیح پژوهشی معتبر با شواهد قابل بررسی.", evidenceUrl: null, sourceSlug: null };
  const response = await fetch(baseUrl + "/api/world/v1/participation/contributions", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: issued.challengeId, challenge: issued.challenge, signature: signed(issued.challenge, "contribution", payload), ...payload })
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.contribution.review_status, "pending");
  assert.equal(body.contribution.reputation_points, 0);
});

test("contribution payload cannot be altered after the citizen signs it", async () => {
  const issued = await challenge("contribution");
  const signedPayload = { type: "research", title: "عنوان نخست", summary: "شرح پژوهشی با بیش از بیست نویسه برای آزمون.", evidenceUrl: null, sourceSlug: null };
  const signature = signed(issued.challenge, "contribution", signedPayload);
  const response = await fetch(baseUrl + "/api/world/v1/participation/contributions", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: issued.challengeId, challenge: issued.challenge, signature, ...signedPayload, title: "عنوان دستکاری‌شده" })
  });
  assert.equal(response.status, 401);
});

test("citizen can revoke identity with signed proof and withdraw public visibility", async () => {
  const issued = await challenge("revoke");
  const payload = { confirm: true };
  const response = await fetch(baseUrl + "/api/world/v1/identity/revoke", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: issued.challengeId, challenge: issued.challenge, signature: signed(issued.challenge, "revoke", payload), ...payload })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.revoked, true);
  assert.equal(body.publicProfile, false);
  assert.equal(citizen.account_status, "suspended");
  const nextChallenge = await fetch(baseUrl + "/api/world/v1/identity/challenge", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicKey, purpose: "profile" })
  });
  assert.equal(nextChallenge.status, 404);
});

test("identity migration stores public keys only and one-time challenge hashes", async () => {
  const migration = await readFile(new URL("../migrations/013_world_self_controlled_identity.sql", import.meta.url), "utf8");
  assert.match(migration, /public_key TEXT/);
  assert.match(migration, /key_fingerprint CHAR\(64\)/);
  assert.match(migration, /world_identity_challenges/);
  assert.match(migration, /challenge_hash CHAR\(64\)/);
  assert.match(migration, /publicSelfRegistration":true/);
  assert.match(migration, /privateKeyStorage":"local-encrypted-vault"/);
});
