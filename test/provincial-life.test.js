import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const migration = await readFile(new URL("../migrations/020_provincial_life_travel_network.sql", import.meta.url), "utf8");
const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
const page = await readFile(new URL("../public/world/province.html", import.meta.url), "utf8");
const worldIndex = await readFile(new URL("../public/world/index.html", import.meta.url), "utf8");
const manifest = await readFile(new URL("../public/world/manifest.json", import.meta.url), "utf8");

test("provincial travel persists citizen location and records auditable virtual journeys", () => {
  for (const token of [
    "world_game_travel_state",
    "world_game_travel_routes",
    "world_game_travel_events",
    "current_region_slug",
    "local_x",
    "local_z",
    "virtual-hub-network",
    "virtual-connection-only"
  ]) assert.ok(migration.includes(token), "Missing travel schema token: " + token);
  assert.match(migration,/physicalRoadGeometry',false/);
  assert.match(migration,/distance_km NUMERIC/);
  assert.match(migration,/geometry JSONB/);
  assert.match(server,/020_provincial_life_travel_network\.sql/);
});

test("county service network seeds virtual residents without creating real municipal control", () => {
  assert.match(migration,/province-service-hub-/);
  assert.match(migration,/county-coordinator-/);
  assert.match(migration,/regional-maintainer-/);
  assert.match(migration,/county-service-coordinator/);
  assert.match(migration,/regional-maintenance-agent/);
  assert.match(migration,/'realAgency',false/);
  assert.match(migration,/'externalAccess',false/);
  assert.match(migration,/'realMunicipalControl',false/);
});

test("journey APIs restrict travel to published East Azerbaijan county-seat cities", () => {
  assert.match(api,/router\.get\("\/game\/journey"/);
  assert.match(api,/router\.post\("\/game\/journey\/travel"/);
  assert.match(api,/province\.slug='east-azerbaijan'/);
  assert.match(api,/virtual-hub-network/);
  assert.match(api,/physicalDistanceKm:null/);
  assert.match(api,/presence\.region_slug=\$1/);
  assert.match(api,/chat\.region_slug=\$2/);
  assert.match(api,/resident\.home_region_slug=\$1/);
});

test("province experience is a playable third-person mobile environment with persistent region selection", () => {
  for (const token of [
    "new THREE.WebGLRenderer",
    "PerspectiveCamera",
    "function buildZone(",
    'id="joy"',
    'id="interact"',
    'id="travelBtn"',
    'id="peopleBtn"',
    'id="servicesBtn"',
    "/game/journey",
    "/game/journey/travel",
    "/game/presence",
    "/game/residents?region=",
    "/game/industry?region=",
    
    "چیدمان شماتیک",
    "هیچ‌کدام انسان واقعی"
  ]) assert.ok(page.includes(token), "Missing province experience token: " + token);
  assert.match(worldIndex,/province\.html/);
  assert.match(manifest,/"defaultLocale": "fa-IR"/);
  assert.match(manifest,/"avatars": true/);
});

test("province 3D module has valid JavaScript syntax", () => {
  const match=page.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match,"Missing provincial 3D module");
  const checked=spawnSync(process.execPath,["--check","--input-type=module"],{input:match[1],encoding:"utf8"});
  assert.equal(checked.status,0,checked.stderr||checked.stdout);
});
