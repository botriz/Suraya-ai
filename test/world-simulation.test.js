import test from "node:test";
import assert from "node:assert/strict";
import { describeWorldTime } from "../world/world-simulation.js";

test("world clock uses Tabriz time zone and identifies dawn", () => {
  const result = describeWorldTime("2026-03-21T02:00:00Z");
  assert.equal(result.timeZone, "Asia/Tehran");
  assert.equal(result.skyPhase, "dawn");
  assert.equal(result.skyPhaseLabel, "سپیده‌دم");
  assert.equal(result.season, "spring");
  assert.equal(result.seasonLabel, "بهار");
  assert.equal(result.liveWeather, false);
});

test("world clock identifies daytime and summer", () => {
  const result = describeWorldTime("2026-06-01T08:00:00Z");
  assert.equal(result.skyPhase, "day");
  assert.equal(result.season, "summer");
  assert.equal(result.lightLevel, 1);
});

test("world clock identifies dusk and autumn", () => {
  const result = describeWorldTime("2026-09-01T14:00:00Z");
  assert.equal(result.skyPhase, "dusk");
  assert.equal(result.season, "autumn");
});

test("world clock identifies night and winter", () => {
  const result = describeWorldTime("2026-12-01T18:00:00Z");
  assert.equal(result.skyPhase, "night");
  assert.equal(result.season, "winter");
  assert.equal(result.lightLevel, 0.12);
});

test("invalid world timestamps are rejected", () => {
  assert.throws(() => describeWorldTime("not-a-date"), TypeError);
});
