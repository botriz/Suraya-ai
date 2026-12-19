import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createCustomerOrderRouter } from "../routes/customer-order-api.js";
import { hashOrderTrackingToken } from "../utils/order-tracking.js";

const token = "A".repeat(43);
let server, baseUrl, currentStatus, events, queries;
function makePool() {
  return {
    async connect() {
      return {
        async query(sql, params = []) {
          queries.push({ sql, params });
          if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rowCount: 0, rows: [] };
          if (/UPDATE suraya_orders/.test(sql)) {
            if (currentStatus !== "quoted") return { rowCount: 0, rows: [] };
            currentStatus = params[1];
            return { rowCount: 1, rows: [{
              public_id: "SUR-ABCDEF1234", status: currentStatus,
              quoted_amount: "125000", quoted_currency: "IRT",
              updated_at: "2026-12-19T12:00:00Z"
            }] };
          }
          if (/SELECT status, quoted_amount/.test(sql)) {
            return { rowCount: 1, rows: [{ status: currentStatus, quoted_amount: "125000", quoted_currency: "IRT" }] };
          }
          if (/INSERT INTO suraya_order_events/.test(sql)) {
            events.push({ type: params[1], details: JSON.parse(params[2]) });
            return { rowCount: 1, rows: [] };
          }
          throw new Error("Unexpected SQL: " + sql);
        },
        release() {}
      };
    }
  };
}
before(async () => {
  currentStatus = "quoted"; events = []; queries = [];
  const app = express(); app.use(express.json());
  app.use("/api/order", createCustomerOrderRouter({ pool: makePool(), isDatabaseReady: () => true }));
  server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = "http://127.0.0.1:" + server.address().port;
});
after(async () => { if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });

test("customer can accept a quoted order and an audit event is written", async () => {
  const response = await fetch(baseUrl + "/api/order/quote/respond", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action: "accept" })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.order.status, "accepted");
  assert.match(body.message, /به معنی پرداخت نیست/);
  assert.equal(events.at(-1).type, "customer.quote_accepted");
  assert.equal(queries.find(item => /UPDATE suraya_orders/.test(item.sql)).params[0], hashOrderTrackingToken(token));
});
test("customer can decline a quote and the order is cancelled", async () => {
  currentStatus = "quoted";
  const response = await fetch(baseUrl + "/api/order/quote/respond", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action: "decline" })
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.order.status, "cancelled");
  assert.equal(events.at(-1).type, "customer.quote_declined");
});
test("a quote cannot be answered twice", async () => {
  currentStatus = "accepted";
  const response = await fetch(baseUrl + "/api/order/quote/respond", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action: "accept" })
  });
  assert.equal(response.status, 409);
});
test("invalid tracking tokens and actions are rejected", async () => {
  const invalidToken = await fetch(baseUrl + "/api/order/quote/respond", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "bad", action: "accept" })
  });
  assert.equal(invalidToken.status, 400);
  const invalidAction = await fetch(baseUrl + "/api/order/quote/respond", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action: "pay" })
  });
  assert.equal(invalidAction.status, 400);
});
