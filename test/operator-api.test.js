import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createOperatorRouter } from "../routes/operator-api.js";

let server, baseUrl;
const orders = [{ public_id: "SUR-ABCDEF1234", customer_name: "Test", service_title: "Test service", status: "pending" }];
const pool = {
  async query(sql, params) { if (/FROM world_owner_credentials/.test(sql)) return { rowCount: 0, rows: [] }; if (/FROM suraya_order_events/.test(sql)) return { rows: [{ event_type: "operator.status_changed", details: { status: "quoted" }, created_at: "2026-12-19T10:00:00Z" }] }; assert.match(sql, /FROM suraya_orders/); return { rows: orders }; },
  async connect() { return {
    async query(sql, params) {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rowCount: 0, rows: [] };
      if (/UPDATE suraya_orders/.test(sql)) return { rowCount: 1, rows: [{ public_id: params[0], status: params[1] }] };
      if (/INSERT INTO suraya_order_events/.test(sql)) return { rowCount: 1, rows: [] };
      throw new Error("Unexpected SQL");
    },
    release() {}
  }; }
};
before(async()=>{const app=express();app.use(express.json());app.use("/api/operator/v1",createOperatorRouter({pool,getToken:()=>"test-secret",getOwnerToken:()=>"owner-test-secret"}));server=createServer(app);await new Promise(r=>server.listen(0,"127.0.0.1",r));baseUrl="http://127.0.0.1:"+server.address().port;});
after(async()=>{if(server)await new Promise((r,j)=>server.close(e=>e?j(e):r()));});
test("operator API rejects missing token",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders");assert.equal(r.status,401);});
test("owner profile token can access the protected operator workspace",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders",{headers:{Authorization:"Bearer owner-test-secret"}});const b=await r.json();assert.equal(r.status,200);assert.equal(b.orders.length,1);});
test("operator API lists orders with valid token",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders",{headers:{Authorization:"Bearer test-secret"}});const b=await r.json();assert.equal(r.status,200);assert.equal(b.orders.length,1);});
test("operator API validates order status",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234",{method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},body:JSON.stringify({status:"paid"})});assert.equal(r.status,400);});
test("operator cannot accept a quote on behalf of the customer",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234",{method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},body:JSON.stringify({status:"accepted"})});assert.equal(r.status,400);});
test("operator API requires an explicit currency for a quote",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234",{method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},body:JSON.stringify({status:"quoted",quotedAmount:12})});assert.equal(r.status,400);});
test("operator must provide customer-visible delivery details",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234",{method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},body:JSON.stringify({status:"delivered"})});assert.equal(r.status,400);});
test("operator rejects insecure delivery URLs",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234",{method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},body:JSON.stringify({status:"delivered",deliveryUrl:"http://example.com/file"})});assert.equal(r.status,400);});
test("operator can deliver an order with a validated HTTPS artifact link",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234",{method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},body:JSON.stringify({status:"delivered",deliveryUrl:"https://example.com/delivery.zip"})});assert.equal(r.status,200);});
test("operator API records approved status changes transactionally",async()=>{const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234",{method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},body:JSON.stringify({status:"quoted",quotedAmount:120000,quotedCurrency:"IRT",operatorNote:"Scope confirmed"})});const b=await r.json();assert.equal(r.status,200);assert.equal(b.order.status,"quoted");});

test("operator API returns order event history with valid token",async()=>{
 const r=await fetch(baseUrl+"/api/operator/v1/orders/SUR-ABCDEF1234/events",{headers:{Authorization:"Bearer test-secret"}});
 const b=await r.json();assert.equal(r.status,200);assert.equal(b.events.length,1);assert.equal(b.events[0].details.status,"quoted");
});
test("operator API validates order history identifiers",async()=>{
 const r=await fetch(baseUrl+"/api/operator/v1/orders/not-an-id/events",{headers:{Authorization:"Bearer test-secret"}});
 assert.equal(r.status,400);
});

test("operator cannot manually approve game XP; Shahpar owns automatic scoring",async()=>{
 const r=await fetch(baseUrl+"/api/operator/v1/world/game/claims/123e4567-e89b-42d3-a456-426614174000/review",{
  method:"PATCH",headers:{Authorization:"Bearer test-secret","Content-Type":"application/json"},
  body:JSON.stringify({status:"approved",xpAwarded:100,reviewerNote:"manual"})
 });
 const body=await r.json();
 assert.equal(r.status,409);
 assert.match(body.error,/شاهپر/);
});
