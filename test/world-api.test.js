import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import express from "express";
import { createServer } from "node:http";
import { createWorldRouter } from "../world/world-api.js";

let server;
let baseUrl;
let capturedLimit;
let capturedEntityLimit;

before(async () => {
  const app = express();
  const pool = {
    async query(sql, params = []) {
      capturedLimit = params[0];
      if (sql.includes("FROM world_scenarios") && sql.includes("WHERE slug=$1")) {
        return params[0] === "urban-mobility-flow"
          ? { rowCount: 1, rows: [{ slug: "urban-mobility-flow", display_name: "جریان جابه‌جایی شهری", domain: "transport", simulation_status: "design-only", requires_live_data: true, requires_human_approval: true, external_effects_enabled: false }] }
          : { rowCount: 0, rows: [] };
      }
      if (sql.includes("FROM world_scenarios") && sql.includes("GROUP BY simulation_status")) {
        return { rowCount: 1, rows: [{ simulation_status: "design-only", external_effects_enabled: false, count: 6 }] };
      }
      if (sql.includes("COUNT(*)") && sql.includes("FROM world_scenarios")) return { rowCount: 1, rows: [{ count: 6 }] };
      if (sql.includes("FROM world_scenarios")) {
        return { rowCount: 6, rows: [{ slug: "urban-mobility-flow", display_name: "جریان جابه‌جایی شهری", domain: "transport", description: "قالب تحلیل جریان جابه‌جایی", simulation_status: "design-only", requires_live_data: true, requires_human_approval: true, external_effects_enabled: false }] };
      }
      if (sql.includes("FROM world_agent_profiles agent") && sql.includes("WHERE agent.slug=$1")) {
        return params[0] === "world-observer"
          ? { rowCount: 1, rows: [{ slug: "world-observer", display_name: "ناظر جهان", runtime_status: "disabled", autonomy_level: "observe", enabled: false, approval_required: true, max_actions_per_hour: 0, daily_budget_usd: "0.00", permissions: [{ permission_key: "read:public-world", decision: "allow" }, { permission_key: "write:world-state", decision: "deny" }] }] }
          : { rowCount: 0, rows: [] };
      }
      if (sql.includes("FROM world_agent_profiles") && sql.includes("GROUP BY runtime_status")) {
        return { rowCount: 1, rows: [{ runtime_status: "disabled", autonomy_level: "observe", enabled: false, count: 4 }] };
      }
      if (sql.includes("COUNT(*)") && sql.includes("FROM world_agent_profiles")) return { rowCount: 1, rows: [{ count: 4 }] };
      if (sql.includes("FROM world_agent_profiles agent")) {
        return { rowCount: 4, rows: [{ slug: "world-observer", display_name: "ناظر جهان", runtime_status: "disabled", autonomy_level: "observe", enabled: false, approval_required: true, max_actions_per_hour: 0, daily_budget_usd: "0.00", permissions: [{ permission_key: "read:public-world", decision: "allow" }] }] };
      }
      if (sql.includes("FROM world_data_sources") && sql.includes("WHERE slug=$1")) {
        return params[0] === "openstreetmap"
          ? { rowCount: 1, rows: [{ slug: "openstreetmap", display_name: "OpenStreetMap و مشارکت‌کنندگان", license_name: "ODbL 1.0", access_status: "public", verification_status: "verified", license_status: "reviewed", geometry_import_allowed: false }] }
          : { rowCount: 0, rows: [] };
      }
      if (sql.includes("FROM world_data_sources") && sql.includes("GROUP BY verification_status")) {
        return { rowCount: 3, rows: [
          { verification_status: "verified", license_status: "reviewed", count: 1, geometry_import_allowed: 1 },
          { verification_status: "verified", license_status: "inherited", count: 1, geometry_import_allowed: 1 },
          { verification_status: "secondary-reported", license_status: "unknown", count: 3, geometry_import_allowed: 0 }
        ] };
      }
      if (sql.includes("COUNT(*)") && sql.includes("FROM world_data_sources")) return { rowCount: 1, rows: [{ count: 5 }] };
      if (sql.includes("FROM world_data_sources")) {
        return { rowCount: 5, rows: [{ slug: "openstreetmap", display_name: "OpenStreetMap و مشارکت‌کنندگان", license_name: "ODbL 1.0", access_status: "public", verification_status: "verified", license_status: "reviewed", geometry_import_allowed: false }] };
      }
      if (sql.includes("FROM world_systems") && sql.includes("WHERE slug=$1")) {
        return params[0] === "mobility"
          ? { rowCount: 1, rows: [{ slug: "mobility", display_name: "حمل‌ونقل و جابه‌جایی", domain: "transport", maturity_status: "planned", data_status: "not-connected", permission_mode: "read-only", metadata: { liveData: false } }] }
          : { rowCount: 0, rows: [] };
      }
      if (sql.includes("FROM world_systems") && sql.includes("GROUP BY maturity_status")) {
        return { rowCount: 1, rows: [{ maturity_status: "planned", data_status: "not-connected", count: 12 }] };
      }
      if (sql.includes("COUNT(*)") && sql.includes("FROM world_systems")) return { rowCount: 1, rows: [{ count: 12 }] };
      if (sql.includes("FROM world_systems")) {
        return { rowCount: 12, rows: [{ slug: "mobility", display_name: "حمل‌ونقل و جابه‌جایی", domain: "transport", summary: "چارچوب حمل‌ونقل", maturity_status: "planned", data_status: "not-connected", permission_mode: "read-only" }] };
      }
      if (sql.includes("FROM world_events") && sql.includes("event_type")) {
        return { rowCount: 1, rows: [{ event_id: 1, event_type: "world.foundation.created", schema_version: 1, payload: {}, occurred_at: "2026-12-19T12:00:00Z" }] };
      }
      if (sql.includes("FROM world_regions child")) {
        return { rowCount: 1, rows: [{ slug: params[0] || "tabriz", display_name: "تبریز", region_type: "city" }] };
      }
      if (sql.includes("COUNT(*) FILTER (WHERE geometry IS NOT NULL)")) return { rowCount: 1, rows: [{ geojson_geometries: 0, district_geometries: 0, neighborhood_geometries: 0, reference_points: 5 }] };
      if (sql.includes("FROM world_entities entity")) {
        capturedEntityLimit = params[3];
        if (params[0] === "district") return { rowCount: 1, rows: [{ slug: "tabriz-municipal-district-01", display_name: "منطقهٔ ۱ شهرداری تبریز", entity_type: "district", region_slug: "tabriz", metadata: { districtNumber: 1, mapAccuracy: "schematic" } }] };
        if (params[0] === "neighborhood") return { rowCount: 1, rows: [{ slug: "tabriz-neighborhood-idehloo", display_name: "ایده‌لو", entity_type: "neighborhood", region_slug: "tabriz", parent_slug: "tabriz-municipal-district-01", parent_name: "منطقهٔ ۱ شهرداری تبریز", metadata: { mapAccuracy: "not-mapped" } }] };
        if (params[0] === "tabriz-neighborhood-idehloo") return { rowCount: 1, rows: [{ slug: "tabriz-neighborhood-idehloo", display_name: "ایده‌لو", entity_type: "neighborhood", region_slug: "tabriz", parent_slug: "tabriz-municipal-district-01", parent_name: "منطقهٔ ۱ شهرداری تبریز", metadata: { mapAccuracy: "not-mapped" } }] };
        return { rowCount: 1, rows: [{ slug: "el-goli-park", display_name: "ائل‌گلی", entity_type: "nature", region_slug: "tabriz" }] };
      }
      if (sql.includes("FROM world_environment_layers layer")) {
        return { rowCount: 1, rows: [{ layer_type: "ecology", dataset_version: "curated-0.2.0", data: { live: false } }] };
      }
      if (sql.includes("FROM world_simulation_state")) {
        return { rowCount: 1, rows: [{ world_time: "2026-12-19T12:00:00Z", speed: "1.000", paused: false }] };
      }
      if (sql.includes("COUNT(*)") && sql.includes("world_regions")) return { rowCount: 1, rows: [{ count: 4 }] };
      if (sql.includes("verification_mode='shahpar-ai'")) return { rowCount: 1, rows: [{ active_activities: 10 }] };
      if (sql.includes("COUNT(*)") && sql.includes("world_entities")) return { rowCount: 2, rows: [{ entity_type: "nature", count: 2 }] };
      if (sql.includes("COUNT(*)") && sql.includes("world_events")) return { rowCount: 1, rows: [{ count: 2 }] };
      return { rowCount: 0, rows: [] };
    }
  };
  app.use("/api/world/v1", createWorldRouter({ pool, isDatabaseReady: () => true }));
  server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/world/v1`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("status reports read-only foundation state", async () => {
  const response = await fetch(`${baseUrl}/status`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.stage, "expansion");
  assert.equal(body.writable, false);
  assert.equal(body.storage, "ready");
});

test("manifest keeps autonomous execution and payments disabled", async () => {
  const response = await fetch(`${baseUrl}/manifest`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.manifest.activation.autonomousActions, false);
  assert.equal(body.manifest.activation.realPayments, false);
  assert.equal(body.manifest.firstPlannedCity.name, "Tabriz");
  assert.equal(body.manifest.worldVersion, "0.36.0");
  assert.equal(body.manifest.activation.simulatedResidents, true);
  assert.equal(body.manifest.activation.virtualIndustry, true);
  assert.equal(body.manifest.activation.citySimulationRuntime, true);
  assert.equal(body.manifest.activation.provincialTravel, true);
  assert.equal(body.manifest.activation.regionalPresence, true);
  assert.equal(body.manifest.activation.countyServiceHubs, true);
  assert.equal(body.manifest.activation.virtualResidentCount, 138);
  assert.equal(body.manifest.activation.realWorldControl, false);
  assert.equal(body.manifest.activation.worldExplorer, true);
  assert.equal(body.manifest.activation.municipalDistricts, true);
  assert.equal(body.manifest.activation.entityDetails, true);
  assert.equal(body.manifest.activation.neighborhoods, true);
  assert.equal(body.manifest.activation.entityHierarchy, true);
  assert.equal(body.manifest.activation.neighborhoodCoverage, "districts-01-to-10-curated");
  assert.equal(body.manifest.activation.geographicReferencePoints, true);
  assert.equal(body.manifest.activation.municipalBoundaryGeometry, false);
  assert.equal(body.manifest.activation.geoJsonEntityGeometry, true);
  assert.equal(body.manifest.activation.citySystemsCatalog, true);
  assert.equal(body.manifest.activation.systemOperations, false);
  assert.equal(body.manifest.activation.liveCityData, false);
  assert.equal(body.manifest.activation.worldMetrics, true);
  assert.equal(body.manifest.activation.sourceRegistry, true);
  assert.equal(body.manifest.activation.dataProvenance, true);
  assert.equal(body.manifest.activation.unverifiedSourcesNotApproved, true);
  assert.equal(body.manifest.activation.agentCatalog, true);
  assert.equal(body.manifest.activation.agentRuntime, false);
  assert.equal(body.manifest.activation.agentExecution, false);
  assert.equal(body.manifest.activation.agentWriteAccess, false);
  assert.equal(body.manifest.activation.agentPrivateDataAccess, false);
  assert.equal(body.manifest.activation.scenarioCatalog, true);
  assert.equal(body.manifest.activation.scenarioRuns, false);
  assert.equal(body.manifest.activation.citizenRegistry, true);
  assert.equal(body.manifest.activation.citizenPseudonymousProfiles, true);
  assert.equal(body.manifest.activation.participationPublicFeed, true);
  assert.equal(body.manifest.activation.contributionModeration, true);
  assert.equal(body.manifest.activation.reputationPoints, true);
  assert.equal(body.manifest.activation.financialValue, false);
  assert.equal(body.manifest.activation.citizenSelfRegistration, true);
  assert.equal(body.manifest.activation.selfControlledIdentity, true);
  assert.equal(body.manifest.activation.identityProofOfPossession, true);
  assert.equal(body.manifest.activation.privateKeyServerStorage, false);
  assert.equal(body.manifest.activation.realWorldIdentityVerification, false);
  assert.equal(body.manifest.activation.identityRecovery, true);
  assert.equal(body.manifest.activation.identityRevocation, true);
  assert.equal(body.manifest.activation.scenarioPreviewEngine, true);
  assert.equal(body.manifest.activation.reputationScoringPolicy, true);
  assert.equal(body.manifest.activation.humanReviewForReputation, true);
  assert.equal(body.manifest.activation.characters, true);
  assert.equal(body.manifest.activation.cityActivityCatalog, true);
  assert.equal(body.manifest.activation.reviewedGameProgression, true);
  assert.equal(body.manifest.activation.gameActivityHumanReview, false);
  assert.equal(body.manifest.activation.gameActivityAutomaticScoring, true);
  assert.equal(body.manifest.activation.gameGovernanceEngine, "shahpar-central-ai");
  assert.equal(body.manifest.activation.gamePerksVirtualOnly, true);
  assert.equal(body.manifest.activation.gameActivityHumanReview, false);
  assert.equal(body.manifest.activation.gameActivityAutomaticScoring, true);
  assert.equal(body.manifest.activation.gameGovernanceEngine, "shahpar-central-ai");
  assert.equal(body.manifest.activation.threeDimensionalCity, true);
  assert.equal(body.manifest.activation.playableCityPrototype, true);
  assert.equal(body.manifest.activation.realTimeMultiplayer, false);
  assert.equal(body.manifest.activation.liveEconomy, false);
  assert.equal(body.manifest.activation.onlinePlayerPresence, true);
  assert.equal(body.manifest.activation.cityChat, true);
  assert.equal(body.manifest.activation.proximityChat, false);
  assert.equal(body.manifest.activation.presenceTransport, "http-polling");
  assert.equal(body.manifest.activation.liveSimulationData, false);
  assert.equal(body.manifest.activation.externalScenarioEffects, false);
});

test("events endpoint clamps requested page size and returns public events", async () => {
  const response = await fetch(`${baseUrl}/events?limit=500`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(capturedLimit, 50);
  assert.equal(body.events.length, 1);
});

test("public regions endpoint exposes only published regions", async () => {
  const response = await fetch(`${baseUrl}/regions`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.regions[0].slug, "tabriz");
  assert.equal(body.regions[0].display_name, "تبریز");
});

test("entity filters reject unknown entity types", async () => {
  const response = await fetch(`${baseUrl}/entities?type=admin-secret`);
  assert.equal(response.status, 400);
});

test("district entities are available through the public entity filter", async () => {
  const response = await fetch(`${baseUrl}/entities?type=district&region=tabriz`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.entities[0].entity_type, "district");
  assert.equal(body.entities[0].metadata.districtNumber, 1);
});

test("entity listing supports the full current atlas up to 250 records", async () => {
  const response = await fetch(`${baseUrl}/entities?limit=999`);
  assert.equal(response.status, 200);
  assert.equal(capturedEntityLimit, 250);
});

test("neighborhood entities can be filtered by their parent district", async () => {
  const response = await fetch(`${baseUrl}/entities?type=neighborhood&region=tabriz&parent=tabriz-municipal-district-01`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.entities[0].entity_type, "neighborhood");
  assert.equal(body.entities[0].parent_slug, "tabriz-municipal-district-01");
});

test("entity detail endpoint returns parent hierarchy", async () => {
  const response = await fetch(`${baseUrl}/entities/tabriz-neighborhood-idehloo`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.entity.parent_name, "منطقهٔ ۱ شهرداری تبریز");
});

test("geography endpoint reports missing administrative geometry without inventing boundaries", async () => {
  const response = await fetch(`${baseUrl}/geography`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.geometryFormat, "GeoJSON Geometry");
  assert.equal(body.counts.geojson_geometries, 0);
  assert.equal(body.counts.reference_points, 5);
  assert.equal(body.municipalBoundaryGeometry, false);
  assert.equal(body.neighborhoodBoundaryGeometry, false);
});

test("environment endpoint explicitly marks measurements as non-live", async () => {
  const response = await fetch(`${baseUrl}/environment`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.liveMeasurements, false);
  assert.equal(body.layers[0].layer_type, "ecology");
});

test("simulation clock is read-only and available from the API", async () => {
  const response = await fetch(`${baseUrl}/clock`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.clock.speed, "1.000");
  assert.equal(body.clock.timeZone, "Asia/Tehran");
  assert.equal(body.clock.season, "winter");
  assert.equal(body.clock.liveWeather, false);
});

test("snapshot aggregates public world metrics", async () => {
  const response = await fetch(`${baseUrl}/snapshot`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.counts.regions, 4);
  assert.equal(body.counts.entities, 2);
  assert.equal(body.counts.publicEvents, 2);
  assert.equal(body.counts.citySystems, 12);
  assert.equal(body.counts.dataSources, 5);
  assert.equal(body.counts.agentBlueprints, 4);
  assert.equal(body.counts.scenarioTemplates, 6);
});

test("city systems catalog exposes planned domains without claiming live operation", async () => {
  const response = await fetch(`${baseUrl}/systems`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.count, 12);
  assert.equal(body.operationalCount, 0);
  assert.equal(body.liveDataCount, 0);
  assert.match(body.note, /نقشهٔ راه/);
});

test("city system detail validates and returns a read-only domain", async () => {
  const response = await fetch(`${baseUrl}/systems/mobility`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.system.slug, "mobility");
  assert.equal(body.system.permission_mode, "read-only");
  assert.equal(body.system.data_status, "not-connected");
});

test("unknown city system detail returns 404", async () => {
  const response = await fetch(`${baseUrl}/systems/not-a-system`);
  assert.equal(response.status, 404);
});

test("world metrics expose data quality and disabled live operations", async () => {
  const response = await fetch(`${baseUrl}/metrics`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.worldVersion, "0.36.0");
  assert.equal(body.counts.citySystems, 12);
  assert.equal(body.counts.dataSources, 5);
  assert.equal(body.quality.liveCityDataAvailable, false);
  assert.equal(body.quality.sourceRegistryAvailable, true);
  assert.equal(body.quality.unverifiedSourcesPresent, true);
  assert.equal(body.quality.sourceApprovalRequired, true);
  assert.equal(body.counts.agentBlueprints, 4);
  assert.equal(body.quality.agentRuntimeEnabled, false);
  assert.equal(body.quality.agentExecutionEnabled, false);
  assert.equal(body.quality.agentPrivateDataAccessEnabled, false);
  assert.equal(body.counts.scenarioTemplates, 6);
  assert.equal(body.quality.scenarioRunsEnabled, false);
  assert.equal(body.quality.externalScenarioEffectsEnabled, false);
  assert.equal(body.quality.autonomousOperationsEnabled, false);
});

test("public data sources expose licensing and access status", async () => {
  const response = await fetch(`${baseUrl}/sources`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.count, 5);
  assert.equal(body.sources[0].license_name, "ODbL 1.0");
  assert.match(body.note, /مجوز/);
});

test("data source detail returns attribution and license metadata", async () => {
  const response = await fetch(`${baseUrl}/sources/openstreetmap`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.source.slug, "openstreetmap");
  assert.equal(body.source.geometry_import_allowed, false);
});

test("unknown data source detail returns 404", async () => {
  const response = await fetch(`${baseUrl}/sources/not-a-source`);
  assert.equal(response.status, 404);
});

test("data source registry migration records five sources and explicit review states", async () => {
  const migration = await readFile(new URL("../migrations/009_world_data_sources_registry.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_data_sources/);
  const expectedSources = ["openstreetmap", "overpass-api", "tabriz-municipal-gis", "tabriz-geospatial-study", "mapcarta-tabriz-reference"];
  const seededSources = expectedSources.filter(slug => migration.includes(`  '${slug}',`));
  assert.equal(seededSources.length, 5);
  assert.match(migration, /access-unverified/);
  assert.match(migration, /reusePermissionConfirmed":false/);
  assert.match(migration, /world\.data-sources\.registry\.published/);
});

test("world systems migration seeds twelve planned domains without live data", async () => {
  const migration = await readFile(new URL("../migrations/008_world_systems_catalog.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_systems/);
  const seededDomains = migration.match(/^ \('[a-z-]+','/gm) || [];
  assert.equal(seededDomains.length, 12);
  assert.match(migration, /'planned','not-connected','read-only'/);
  assert.match(migration, /world\.systems\.catalog\.published/);
});

test("public intelligent-agent catalog keeps every blueprint disabled", async () => {
  const response = await fetch(`${baseUrl}/agents`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.count, 4);
  assert.equal(body.enabledCount, 0);
  assert.equal(body.executionEnabled, false);
  assert.equal(body.agents[0].runtime_status, "disabled");
});

test("agent detail exposes deny-by-default permissions", async () => {
  const response = await fetch(`${baseUrl}/agents/world-observer`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.agent.enabled, false);
  assert.equal(body.agent.approval_required, true);
  assert.equal(body.agent.max_actions_per_hour, 0);
  assert.ok(body.agent.permissions.some(permission => permission.permission_key === "write:world-state" && permission.decision === "deny"));
});

test("unknown agent blueprint returns 404", async () => {
  const response = await fetch(`${baseUrl}/agents/not-an-agent`);
  assert.equal(response.status, 404);
});

test("agent migration creates four disabled blueprints and explicit deny permissions", async () => {
  const migration = await readFile(new URL("../migrations/010_world_agent_catalog_permissions.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_agent_profiles/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_agent_permissions/);
  const expectedAgents = ["world-observer", "heritage-curator", "environment-analyst", "urban-planning-advisor"];
  const seededAgents = expectedAgents.filter(slug => migration.includes(`  '${slug}',`));
  assert.equal(seededAgents.length, 4);
  const requiredPermissions = ["read:public-world", "write:world-state", "execute:external-tools", "publish:content", "delete:records", "access:private-customer-data", "spend:funds", "manage:wallets", "change:permissions"];
  assert.equal(requiredPermissions.filter(permission => migration.includes(`'${permission}'`)).length, 9);
  assert.match(migration, /'write:world-state','deny'/);
  assert.match(migration, /'access:private-customer-data','deny'/);
  assert.match(migration, /'spend:funds','deny'/);
  assert.match(migration, /world\.agents\.catalog\.published/);
});

test("scenario catalog exposes design-only templates without external effects", async () => {
  const response = await fetch(`${baseUrl}/scenarios`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.count, 6);
  assert.equal(body.runnableCount, 0);
  assert.equal(body.externalEffectsEnabled, false);
  assert.equal(body.scenarios[0].simulation_status, "design-only");
});

test("scenario detail requires live data and human approval where applicable", async () => {
  const response = await fetch(`${baseUrl}/scenarios/urban-mobility-flow`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.scenario.requires_live_data, true);
  assert.equal(body.scenario.requires_human_approval, true);
  assert.equal(body.scenario.external_effects_enabled, false);
});

test("unknown scenario returns 404", async () => {
  const response = await fetch(`${baseUrl}/scenarios/not-a-scenario`);
  assert.equal(response.status, 404);
});

test("scenario migration seeds six design-only templates with no external effects", async () => {
  const migration = await readFile(new URL("../migrations/011_world_simulation_scenarios.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS world_scenarios/);
  const expectedScenarios = ["urban-mobility-flow", "urban-heat-island", "water-demand-stress", "energy-demand-balance", "emergency-readiness", "heritage-visitor-flow"];
  const seededScenarios = expectedScenarios.filter(slug => migration.includes(`  '${slug}',`));
  assert.equal(seededScenarios.length, 6);
  assert.match(migration, /'design-only'/);
  assert.match(migration, /external_effects_enabled/);
  assert.match(migration, /world\.scenarios\.catalog\.published/);
});

test("events endpoint fails closed when storage is unavailable", async () => {
  const app = express();
  app.use("/api/world/v1", createWorldRouter({ pool: null, isDatabaseReady: () => false }));
  const isolated = createServer(app);
  await new Promise((resolve) => isolated.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${isolated.address().port}/api/world/v1/events`);
    assert.equal(response.status, 503);
  } finally {
    await new Promise((resolve, reject) => isolated.close((error) => error ? reject(error) : resolve()));
  }
});


test("virtual residents and industry APIs are public read-only simulation views", async () => {
  const residentsResponse = await fetch(`${baseUrl}/game/residents`);
  const residents = await residentsResponse.json();
  assert.equal(residentsResponse.status, 200);
  assert.equal(residents.ok, true);
  assert.equal(residents.simulationOnly, true);
  assert.equal(residents.realWorldIdentity, false);

  const industryResponse = await fetch(`${baseUrl}/game/industry`);
  const industry = await industryResponse.json();
  assert.equal(industryResponse.status, 200);
  assert.equal(industry.ok, true);
  assert.equal(industry.simulationOnly, true);
  assert.equal(industry.realWorldControl, false);
});

test("public Shahpar governance policy is transparent and non-financial", async () => {
  const response=await fetch(`${baseUrl}/game/governance`);
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.governance.engine,"shahpar-central-ai");
  assert.equal(body.governance.automaticMissionScoring,true);
  assert.equal(body.governance.humanReviewRequired,false);
  assert.equal(body.governance.financialValue,false);
  assert.equal(body.governance.ownerApprovalRequiredForPolicyChanges,true);
  assert.equal(body.governance.activeActivities,10);
});
