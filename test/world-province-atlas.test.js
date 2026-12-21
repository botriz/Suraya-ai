import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../migrations/018_east_azerbaijan_province_atlas.sql", import.meta.url), "utf8");
const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
const explorer = await readFile(new URL("../public/world/explorer.html", import.meta.url), "utf8");

test("province atlas registers 23 county hierarchy nodes and county seats without fabricated geometry", () => {
  assert.match(migration,/CHECK \(region_type IN .*'county'/);
  assert.match(migration,/countyCount":23/);
  assert.match(migration,/geometryStatus','not-imported'/);
  assert.match(migration,/officialGeometryImported',false/);
  assert.match(migration,/county-seat-/);
  assert.match(migration,/018_east_azerbaijan_province_atlas/);
});

test("province atlas includes regional heritage and descriptive non-live environment layers", () => {
  assert.match(migration,/kandovan-village/);
  assert.match(migration,/st-stepanos-monastery/);
  assert.match(migration,/babak-castle/);
  assert.match(migration,/quri-gol-wetland/);
  assert.match(migration,/seed\.source_url/);
  assert.doesNotMatch(migration,/seed\.source\b/);
  assert.match(migration,/east-azerbaijan-curated-0.21.0/);
  assert.match(migration,/"live":false/);
});

test("server startup applies province atlas migration and public region API sorts county level", () => {
  assert.match(server,/018_east_azerbaijan_province_atlas\.sql/);
  assert.match(api,/worldVersion: "0\\.30\\.0"/);
  assert.match(api,/WHEN 'county' THEN 3 WHEN 'city' THEN 4/);
  assert.match(explorer,/county:"شهرستان"/);
  assert.match(explorer,/tabriz-county/);
  assert.match(explorer,/selectedRegionScope/);
  assert.match(explorer,/scope.has\(region.parent_slug\)/);
});
