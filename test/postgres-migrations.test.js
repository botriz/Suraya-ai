import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";

const connectionString = process.env.DATABASE_URL;

test("PostgreSQL migrations are repeatable and support order-event persistence", {
  skip: !connectionString
}, async () => {
  const client = new pg.Client({ connectionString });
  const schema = "suraya_ci_" + process.pid;
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}", public`);
    await client.query(`
      CREATE TABLE suraya_orders (
        id BIGSERIAL PRIMARY KEY,
        public_id TEXT UNIQUE NOT NULL,
        customer_name VARCHAR(120) NOT NULL,
        customer_email VARCHAR(254),
        service_code VARCHAR(60) NOT NULL,
        service_title VARCHAR(160) NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        status VARCHAR(24) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const revenueMigration = await readFile(new URL("../migrations/002_revenue_operations.sql", import.meta.url), "utf8");
    const worldMigration = await readFile(new URL("../migrations/001_world_foundation.sql", import.meta.url), "utf8");
    const worldExpansionMigration = await readFile(new URL("../migrations/002_world_expansion.sql", import.meta.url), "utf8");
    const agentMigration = await readFile(new URL("../migrations/004_autonomous_agent.sql", import.meta.url), "utf8");
    const provinceAtlasMigration = await readFile(new URL("../migrations/018_east_azerbaijan_province_atlas.sql", import.meta.url), "utf8");
    const citySimulationMigration = await readFile(new URL("../migrations/019_city_residents_industry_simulation.sql", import.meta.url), "utf8");
    const worldSystemsMigration = await readFile(new URL("../migrations/008_world_systems_catalog.sql", import.meta.url), "utf8");
    const citizenLedgerMigration = await readFile(new URL("../migrations/012_world_citizen_participation_ledger.sql", import.meta.url), "utf8");
    const identityMigration = await readFile(new URL("../migrations/013_world_self_controlled_identity.sql", import.meta.url), "utf8");
    const identityRevocationMigration = await readFile(new URL("../migrations/014_world_identity_revocation.sql", import.meta.url), "utf8");
    const gameFoundationMigration = await readFile(new URL("../migrations/015_world_citizen_game_foundation.sql", import.meta.url), "utf8");
    const onlineCityMigration = await readFile(new URL("../migrations/016_world_game_online_presence_chat.sql", import.meta.url), "utf8");
    const verifiedContactMigration = await readFile(new URL("../migrations/028_world_verified_contact_accounts.sql", import.meta.url), "utf8");
    const provincialLifeMigration = await readFile(new URL("../migrations/020_provincial_life_travel_network.sql", import.meta.url), "utf8");

    await client.query(revenueMigration);
    await client.query(worldMigration);
    await client.query(worldExpansionMigration);
    await client.query(provinceAtlasMigration);
    await client.query(citySimulationMigration);
    await client.query(agentMigration);
    await client.query(worldSystemsMigration);
    await client.query(citizenLedgerMigration);
    await client.query(identityMigration);
    await client.query(identityRevocationMigration);
    await client.query(gameFoundationMigration);
    await client.query(onlineCityMigration);
    await client.query(verifiedContactMigration);
    await client.query(verifiedContactMigration);
    await client.query(provincialLifeMigration);
    await client.query(revenueMigration);
    await client.query(worldMigration);
    await client.query(worldExpansionMigration);
    await client.query(provinceAtlasMigration);
    await client.query(citySimulationMigration);
    await client.query(agentMigration);
    await client.query(citizenLedgerMigration);
    await client.query(identityMigration);
    await client.query(identityRevocationMigration);
    await client.query(gameFoundationMigration);
    await client.query(onlineCityMigration);
    await client.query(provincialLifeMigration);

    const inserted = await client.query(
      "INSERT INTO suraya_orders (public_id, customer_name, service_code, service_title) VALUES ($1, $2, $3, $4) RETURNING public_id",
      ["SUR-CI12345678", "CI Test", "social_content", "CI test order"]
    );
    await client.query(
      "INSERT INTO suraya_order_events (public_id, event_type, details) VALUES ($1, $2, $3)",
      [inserted.rows[0].public_id, "ci.migration_verified", JSON.stringify({ ok: true })]
    );

    const result = await client.query(`
      SELECT o.public_id, o.quoted_currency, e.event_type
      FROM suraya_orders o
      JOIN suraya_order_events e USING (public_id)
      WHERE o.public_id = $1
    `, ["SUR-CI12345678"]);
    assert.equal(result.rowCount, 2);
    assert.equal(result.rows[0].quoted_currency, null);
    assert.deepEqual(
      new Set(result.rows.map((row) => row.event_type)),
      new Set(["order.created", "ci.migration_verified"])
    );

    const simulationCounts = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM world_city_residents) AS residents,
        (SELECT COUNT(*)::int FROM world_city_facilities) AS facilities,
        (SELECT COUNT(*)::int FROM world_city_work_orders) AS work_orders,
        (SELECT enabled FROM world_city_simulation_control WHERE control_id=1) AS enabled
    `);
    assert.equal(simulationCounts.rows[0].residents, 150);
    assert.equal(simulationCounts.rows[0].facilities, 73);
    assert.equal(simulationCounts.rows[0].work_orders, 150);
    assert.equal(simulationCounts.rows[0].enabled, true);

    const provincialCounts = await client.query("SELECT (SELECT COUNT(*)::int FROM world_game_travel_routes) AS routes,(SELECT COUNT(*)::int FROM world_game_travel_state) AS travel_states,(SELECT COUNT(*)::int FROM world_game_travel_events) AS travel_events,(SELECT COUNT(*)::int FROM world_city_residents WHERE resident_role IN ('county-service-coordinator','regional-maintenance-agent','regional-production-operator','regional-quality-controller','regional-logistics-planner','regional-warehouse-coordinator')) AS county_residents,(SELECT COUNT(*)::int FROM world_city_facilities WHERE slug LIKE 'province-service-hub-%') AS county_hubs,(SELECT COUNT(*)::int FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='world_game_presence' AND column_name='region_slug') AS regional_presence_columns");
    assert.equal(provincialCounts.rows[0].routes, 44);
    assert.equal(provincialCounts.rows[0].travel_states, 0);
    assert.equal(provincialCounts.rows[0].travel_events, 0);
    assert.equal(provincialCounts.rows[0].county_residents, 138);
    assert.equal(provincialCounts.rows[0].county_hubs, 23);
    const industryCounts = await client.query("SELECT (SELECT COUNT(*)::int FROM world_city_facilities WHERE slug LIKE 'regional-factory-%') AS factories,(SELECT COUNT(*)::int FROM world_city_facilities WHERE slug LIKE 'regional-logistics-%') AS logistics_hubs,(SELECT COUNT(*)::int FROM world_city_residents WHERE resident_role IN ('regional-production-operator','regional-quality-controller','regional-logistics-planner','regional-warehouse-coordinator')) AS industrial_residents,(SELECT COUNT(*)::int FROM world_city_work_orders WHERE slug LIKE 'factory-production-cycle-%' OR slug LIKE 'factory-quality-cycle-%' OR slug LIKE 'logistics-distribution-cycle-%' OR slug LIKE 'logistics-inventory-cycle-%') AS industrial_work_orders");
    assert.equal(industryCounts.rows[0].factories, 23);
    assert.equal(industryCounts.rows[0].logistics_hubs, 23);
    assert.equal(industryCounts.rows[0].industrial_residents, 92);
    assert.equal(industryCounts.rows[0].industrial_work_orders, 92);
    assert.equal(provincialCounts.rows[0].regional_presence_columns, 1);

    const agentTable = await client.query("SELECT to_regclass($1) AS tasks", [schema + ".suraya_agent_tasks"]);
    assert.ok(agentTable.rows[0].tasks);

    const worldTables = await client.query(
      "SELECT to_regclass($1) AS regions, to_regclass($2) AS events",
      [schema + ".world_regions", schema + ".world_events"]
    );
    assert.ok(worldTables.rows[0].regions);
    assert.ok(worldTables.rows[0].events);
  } finally {
    await client.query("RESET search_path").catch(() => {});
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => {});
    await client.end();
  }
});
