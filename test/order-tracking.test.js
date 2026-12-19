import test from "node:test";
import assert from "node:assert/strict";
import { createOrderTrackingToken, hashOrderTrackingToken } from "../utils/order-tracking.js";

test("tracking tokens are high-entropy URL-safe values", () => {
  const first = createOrderTrackingToken();
  const second = createOrderTrackingToken();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
});

test("tracking token hashes are deterministic SHA-256 hex digests", () => {
  const token = createOrderTrackingToken();
  const first = hashOrderTrackingToken(token);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(first, hashOrderTrackingToken(token));
  assert.notEqual(first, hashOrderTrackingToken(createOrderTrackingToken()));
});
