import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("revenue migration records an audit event for every new order", async () => {
  const sql = await readFile(new URL("../migrations/002_revenue_operations.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE OR REPLACE FUNCTION suraya_record_order_created\(\)/);
  assert.match(sql, /'order\.created'/);
  assert.match(sql, /CREATE TRIGGER suraya_orders_created_event[\s\S]*?AFTER INSERT ON suraya_orders[\s\S]*?EXECUTE FUNCTION suraya_record_order_created\(\)/);
});
