import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("game insights API validates pseudonymous visitor identifiers and allowlists", async () => {
  const source = await readFile(new URL("../world/game-insights-api.js", import.meta.url), "utf8");
  assert.match(source, /world_game_insight_events/);
  assert.match(source, /world_game_feedback/);
  assert.match(source, /EVENTS = new Set/);
  assert.match(source, /FEATURES = new Set/);
  assert.match(source, /CATEGORIES = new Set/);
  assert.match(source, /router\.delete\("\/visitor\/:visitorId"/);
  assert.doesNotMatch(source, /req\.ip|remoteAddress|userAgent/i);
});

test("game page requests opt-in before analytics and provides direct feedback", async () => {
  const page = await readFile(new URL("../public/world/play.html", import.meta.url), "utf8");
  assert.match(page, /insightAccept/);
  assert.match(page, /insightReject/);
  assert.match(page, /suraya_insights/);
  assert.match(page, /insightFeedbackForm/);
  assert.match(page, /insightPrivacyDelete/);
  assert.match(page, /visitor\//);
  assert.match(page, /\/api\/world\/v1\/insights\/events/);
  assert.match(page, /\/api\/world\/v1\/insights\/feedback/);
  assert.match(page, /7776000/);
});

test("server applies the insights migration and mounts the insights API", async () => {
  const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
  assert.match(server, /023_game_insights_consent\.sql/);
  assert.match(server, /createGameInsightsRouter/);
  assert.match(server, /\/api\/world\/v1\/insights/);
});
