import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../migrations/021_east_azerbaijan_county_seat_reference_points.sql", import.meta.url), "utf8");
const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
const manifest = await readFile(new URL("../public/world/manifest.json", import.meta.url), "utf8");
const explorer = await readFile(new URL("../public/world/explorer.html", import.meta.url), "utf8");

test("imports 23 source-referenced OSM settlement points without claiming boundary geometry", () => {
  const valuesBlock = migration.match(/FROM \(VALUES([\s\S]*?)\) AS seed\(entity_slug,osm_id,lat,lon\)/);
  assert.ok(valuesBlock, "point seed values must exist");
  const rows = [...valuesBlock[1].matchAll(/\('([^']+)',\s*(\d+),\s*([\d.]+),\s*([\d.]+)\)/g)];
  assert.equal(rows.length, 23);
  assert.equal(new Set(rows.map(row => row[1])).size, 23);
  assert.equal(new Set(rows.map(row => row[2])).size, 23);
  for (const row of rows) {
    const lat = Number(row[3]), lon = Number(row[4]);
    assert.ok(lat >= 36 && lat <= 40);
    assert.ok(lon >= 44 && lon <= 49);
  }
  assert.match(migration,/county-seat-leylan/);
  assert.match(migration,/county-seat-torkamanchay/);
  assert.match(migration,/coordinateSource','OpenStreetMap place node'/);
  assert.match(migration,/coordinateLicense','ODbL 1\.0'/);
  assert.match(migration,/geometryStatus','point-only'/);
  assert.match(migration,/administrativeBoundaryImported',false/);
  assert.match(migration,/Expected 23 published county-seat reference points/);
});

test("startup and public manifests expose the county-seat point layer", () => {
  assert.match(server,/021_east_azerbaijan_county_seat_reference_points\.sql/);
  assert.match(api,/worldVersion: "0\\.30\\.0"/);
  assert.match(api,/countySeatReferencePoints: true/);
  assert.match(api,/countySeatReferencePointCount: 23/);
  assert.match(manifest,/"version": "0\\.30\\.0"/);
  assert.match(manifest,/"countySeatReferencePoints": true/);
  assert.match(manifest,/"countySeatReferencePointCount": 23/);
});

test("province explorer fits the map to available points and labels the boundary limitation", () => {
  assert.match(explorer,/geographicMap\.fitBounds/);
  assert.match(explorer,/selectedRegion="east-azerbaijan"/);
  assert.match(explorer,/اطلس جغرافیایی استان آذربایجان شرقی/);
  assert.match(explorer,/مرزهای شهرستان و محله هنوز تأیید و وارد نشده‌اند/);
  assert.match(explorer,/OpenStreetMap/);
});
