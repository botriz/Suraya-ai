import test from "node:test";
import assert from "node:assert/strict";
import {
  RESOURCE_PROTOCOL_VERSION, canonicalize, hashCanonical, listMaterialDefinitions,
  calculateUsefulWork, createWorkReceipt, verifyWorkReceipt, resourceProtocolSummary
} from "../world/resource-protocol.js";

test("canonical JSON is key-order independent and SHA-256 fingerprints are stable", () => {
  assert.equal(canonicalize({ b: 2, a: 1 }), canonicalize({ a: 1, b: 2 }));
  assert.equal(hashCanonical({ b: 2, a: 1 }), hashCanonical({ a: 1, b: 2 }));
  assert.equal(hashCanonical({ a: 1 }).length, 64);
});

test("material definitions bind real-world anchors, uses, and unique fingerprints", () => {
  const definitions = listMaterialDefinitions();
  assert.ok(definitions.length >= 7);
  assert.equal(new Set(definitions.map(x => x.specificationHash)).size, definitions.length);
  for (const item of definitions) {
    assert.ok(item.realWorldAnchor);
    assert.ok(item.uses.length);
    assert.equal(item.algorithmVersion, RESOURCE_PROTOCOL_VERSION);
    assert.equal(item.financialValue, false);
  }
  assert.equal(definitions.find(x => x.code === "copper").realWorldAnchor.symbol, "Cu");
  assert.equal(definitions.find(x => x.code === "diamond").realWorldAnchor.composition, "carbon");
});

test("useful-work proposal is bounded and cannot issue units automatically", () => {
  const work = calculateUsefulWork({
    type: "extraction", quantity: 12, qualityScore: 4,
    evidenceHash: "a".repeat(64), sourceVerified: true
  });
  assert.equal(work.issuanceStatus, "pending-review");
  assert.equal(work.requiresHumanReview, true);
  assert.equal(work.financialValue, false);
  assert.throws(() => calculateUsefulWork({
    type: "extraction", quantity: 12, qualityScore: 4, evidenceHash: "bad"
  }), /هش مدرک معتبر/);
  assert.throws(() => calculateUsefulWork({
    type: "unknown", quantity: 12, qualityScore: 4, evidenceHash: "a".repeat(64)
  }), /شناخته‌شده نیست/);
});

test("work receipt is tamper evident and chained to previous receipt hash", () => {
  const work = calculateUsefulWork({
    type: "research", quantity: 3, qualityScore: 5, evidenceHash: "b".repeat(64), sourceVerified: true
  });
  const receipt = createWorkReceipt({
    receiptId: "receipt_0001", actorRef: "citizen_001", work,
    previousHash: "0".repeat(64), createdAt: "2026-12-20T12:00:00.000Z"
  });
  assert.equal(verifyWorkReceipt(receipt), true);
  assert.equal(verifyWorkReceipt({ ...receipt, actorRef: "citizen_999" }), false);
  assert.equal(verifyWorkReceipt({ ...receipt, proposedUnits: 999 }), false);
});

test("protocol explicitly avoids energy-waste mining and financial claims", () => {
  const summary = resourceProtocolSummary();
  assert.equal(summary.mining.energyWastePuzzle, false);
  assert.equal(summary.issuance.automatic, false);
  assert.equal(summary.realWorldValue, false);
  assert.equal(summary.transferable, false);
});
