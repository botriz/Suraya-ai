import test from "node:test";
import assert from "node:assert/strict";
import { listSimulationModels, previewScenario } from "../world/simulation-engine.js";

test("all six published scenario templates have deterministic preview models", () => {
  const models = listSimulationModels();
  assert.equal(models.length, 6);
  for (const model of models) {
    const result = previewScenario(model.slug, {});
    assert.equal(result.mode, "hypothetical-preview");
    assert.equal(result.safety.liveDataConnected, false);
    assert.equal(result.safety.externalEffectsEnabled, false);
    assert.ok(Array.isArray(result.indicators));
    assert.ok(result.indicators.length >= 2);
  }
});

test("mobility preview exposes demand pressure and unserved trips", () => {
  const result = previewScenario("urban-mobility-flow", {
    tripsPerHour: 14000, roadCapacityPerHour: 10000, transitCapacityPerHour: 2000
  });
  assert.equal(result.assessment, "over-capacity");
  assert.equal(result.indicators.find(x => x.key === "unservedTripsPerHour").value, 2000);
});

test("water and energy models expose deficits without operational claims", () => {
  const water = previewScenario("water-demand-stress", { demandM3PerDay: 100, availableSupplyM3PerDay: 80 });
  const energy = previewScenario("energy-demand-balance", { demandMW: 100, availableSupplyMW: 90 });
  assert.equal(water.assessment, "supply-gap");
  assert.equal(energy.assessment, "assumed-shortfall");
  assert.equal(energy.safety.operationalRecommendation, false);
});

test("heat and heritage models remain explicitly illustrative", () => {
  const heat = previewScenario("urban-heat-island", {});
  const heritage = previewScenario("heritage-visitor-flow", {});
  assert.ok(heat.assumptions.some(x => x.includes("کالیبراسیون")));
  assert.ok(heritage.assumptions.some(x => x.includes("ظرفیت ایمن")));
});

test("emergency readiness is a tabletop exercise only", () => {
  const result = previewScenario("emergency-readiness", { serviceReadinessPercent: 100, responseCoveragePercent: 100, drillsPerYear: 52 });
  assert.equal(result.assessment, "exercise-strong");
  assert.ok(result.assumptions.some(x => x.includes("تمرین رومیزی")));
  assert.equal(result.safety.externalEffectsEnabled, false);
});

test("unknown, nonnumeric, infinite, and out-of-range inputs are rejected", () => {
  assert.throws(() => previewScenario("unknown", {}), /پشتیبانی نمی‌شود/);
  assert.throws(() => previewScenario("urban-mobility-flow", { surprise: 1 }), /ناشناخته/);
  assert.throws(() => previewScenario("urban-mobility-flow", { tripsPerHour: "100" }), /باید عددی/);
  assert.throws(() => previewScenario("urban-mobility-flow", { tripsPerHour: Infinity }), /باید عددی/);
  assert.throws(() => previewScenario("urban-mobility-flow", { tripsPerHour: 100001 }), /بین/);
});
