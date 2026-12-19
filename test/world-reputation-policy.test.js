import test from "node:test";
import assert from "node:assert/strict";
import { reputationPolicySummary, suggestReputationPoints } from "../world/reputation-policy.js";

test("reputation policy is versioned, non-financial, and non-transferable", () => {
  const policy = reputationPolicySummary();
  assert.equal(policy.version, "suraya-reputation-v1");
  assert.equal(policy.financialValue, false);
  assert.equal(policy.transferable, false);
  assert.equal(policy.scoring.humanReviewRequired, true);
});

test("suggestion transparently combines category, impact, quality, and evidence", () => {
  const result = suggestReputationPoints({
    type: "mapping", hasHttpsEvidence: true, hasRegisteredSource: true,
    impactScore: 3, qualityScore: 4
  });
  assert.equal(result.suggestedPoints, 50);
  assert.deepEqual(result.breakdown, {
    categoryBase: 15, impact: 10, quality: 15, httpsEvidence: 5, registeredSource: 5
  });
  assert.equal(result.reviewRequired, true);
  assert.equal(result.financialValue, false);
});

test("suggestion is capped and requires bounded integer reviewer scores", () => {
  const result = suggestReputationPoints({
    type: "software", hasHttpsEvidence: true, hasRegisteredSource: true,
    impactScore: 5, qualityScore: 5
  });
  assert.equal(result.suggestedPoints, 60);
  assert.throws(() => suggestReputationPoints({ type: "mapping", impactScore: 0, qualityScore: 5 }), /بین ۱ تا ۵/);
  assert.throws(() => suggestReputationPoints({ type: "unknown", impactScore: 3, qualityScore: 3 }), /معتبر نیست/);
});
