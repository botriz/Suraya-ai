import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import express from "express";
import { createServer } from "node:http";
import { createAnaWalletRouter } from "../world/ana-wallet-api.js";

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  const pool = {
    async query() { return { rowCount: 0, rows: [] }; },
    async connect() { throw new Error("Database connection must not be opened for unauthenticated requests"); }
  };
  app.use("/api/world/v1/wallet", createAnaWalletRouter({
    pool, isDatabaseReady: () => true
  }));
  server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/world/v1/wallet";
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

test("ANA wallet status clearly reports virtual-only boundaries", async () => {
  const response = await fetch(baseUrl + "/status");
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.assetCode, "ANA");
  assert.equal(payload.assetName, "آنا");
  assert.equal(payload.accountPerCitizen, true);
  assert.equal(payload.peerTransfers, true);
  assert.equal(payload.rialDeposits, false);
  assert.equal(payload.rialWithdrawals, false);
  assert.equal(payload.externalCrypto, false);
  assert.equal(payload.financialValue, false);
});

test("wallet summary requires an authenticated citizen session", async () => {
  const response = await fetch(baseUrl + "/");
  assert.equal(response.status, 401);
});

test("wallet history requires an authenticated citizen session", async () => {
  const response = await fetch(baseUrl + "/history");
  assert.equal(response.status, 401);
});

test("ANA transfer requires a citizen session and idempotency key", async () => {
  const response = await fetch(baseUrl + "/transfer", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": "transfer-test-0001" },
    body: JSON.stringify({ recipientPublicId: "citizen_public_123", amountAna: 5 })
  });
  assert.equal(response.status, 401);
});

test("ANA wallet schema is append-only, double-entry and has no mint or cash-out route", async () => {
  const migration = await readFile(new URL("../migrations/035_ana_wallet_ledger_foundation.sql", import.meta.url), "utf8");
  const api = await readFile(new URL("../world/ana-wallet-api.js", import.meta.url), "utf8");
  const serverSource = await readFile(new URL("../server.js", import.meta.url), "utf8");
  for (const token of [
    "world_wallet_accounts", "UNIQUE (citizen_id, asset_code)",
    "world_wallet_transactions", "UNIQUE (from_account_id, idempotency_key)",
    "world_wallet_entries", "world_wallet_reject_ledger_mutation",
    "world_wallet_assert_balanced_transaction", "DEFERRABLE INITIALLY DEFERRED",
    "entry_count <> 2 OR net_amount <> 0 OR from_entry_count <> 1 OR to_entry_count <> 1", "world_wallet_transactions_balance_check", "035_ana_wallet_ledger_foundation"
  ]) assert.ok(migration.includes(token), "Missing ledger safeguard: " + token);
  assert.match(api, /resolveGameSession|sessionFor/);
  assert.match(api, /Idempotency-Key|idempotency-key/);
  assert.match(api, /balance < BigInt\(amount\)/);
  assert.match(api, /assetCode: "ANA"/);
  assert.doesNotMatch(api, /router\.post\(["']\/(?:mint|deposit|withdraw|cashout)/i);
  assert.match(serverSource, /035_ana_wallet_ledger_foundation\.sql/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION world_wallet_assert_balanced_transaction\(\)[\s\S]*?AS \$\$[\s\S]*?END;\s*\$\$;/);
  assert.match(serverSource, /createAnaWalletRouter/);
});
