import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateFeatureCollection, isSourceImportApproved, isSourceUrlAllowed } from "../scripts/import-world-geojson.js";

const polygonFeature = (overrides = {}) => ({
  type: "Feature",
  properties: { slug: "tabriz-municipal-district-01", entity_type: "district", ...overrides.properties },
  geometry: {
    type: "Polygon",
    coordinates: [[[46.25, 38.05], [46.26, 38.05], [46.26, 38.06], [46.25, 38.05]]],
    ...overrides.geometry
  }
});

test("validates a closed Polygon for a known entity shape", () => {
  const result = validateFeatureCollection({ type: "FeatureCollection", features: [polygonFeature()] });
  assert.equal(result.features, 1);
  assert.equal(result.types.district, 1);
  assert.equal(result.positions, 4);
});

test("rejects unclosed rings", () => {
  const feature = polygonFeature();
  feature.geometry.coordinates[0][3] = [46.24, 38.05];
  assert.throws(() => validateFeatureCollection({ type: "FeatureCollection", features: [feature] }), /بسته نیست/);
});

test("rejects coordinates outside the Tabriz validation envelope", () => {
  const feature = polygonFeature();
  feature.geometry.coordinates[0][1] = [50, 38.05];
  assert.throws(() => validateFeatureCollection({ type: "FeatureCollection", features: [feature] }), /خارج از محدوده/);
});

test("rejects duplicate slugs and non-polygon geometry", () => {
  const feature = polygonFeature();
  assert.throws(() => validateFeatureCollection({ type: "FeatureCollection", features: [feature, feature] }), /تکراری/);
  feature.geometry.type = "Point";
  assert.throws(() => validateFeatureCollection({ type: "FeatureCollection", features: [feature] }), /فقط Polygon/);
});

test("rejects unsupported entity types", () => {
  const feature = polygonFeature({ properties: { entity_type: "nature" } });
  assert.throws(() => validateFeatureCollection({ type: "FeatureCollection", features: [feature] }), /نوع موجودیت مجاز نیست/);
});

test("production Docker image includes the GeoJSON importer directory", async () => {
  const dockerfile = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
  assert.match(dockerfile, /^COPY scripts \.\/scripts$/m);
});

test("allows geometry import only for verified sources with reviewed or inherited licenses", () => {
  assert.equal(isSourceImportApproved({
    geometry_import_allowed: true, verification_status: "verified", license_status: "reviewed"
  }), true);
  assert.equal(isSourceImportApproved({
    geometry_import_allowed: true, verification_status: "verified", license_status: "inherited"
  }), true);
  assert.equal(isSourceImportApproved({
    geometry_import_allowed: true, verification_status: "secondary-reported", license_status: "unknown"
  }), false);
  assert.equal(isSourceImportApproved({
    geometry_import_allowed: false, verification_status: "verified", license_status: "reviewed"
  }), false);
  assert.equal(isSourceImportApproved(null), false);
});

test("source URL must match a registered HTTPS source endpoint", () => {
  const source = {
    source_url: "https://www.openstreetmap.org/copyright",
    metadata: { queryEndpoint: "https://overpass-api.de/api/interpreter" }
  };
  assert.equal(isSourceUrlAllowed(source, "https://overpass-api.de/api/interpreter?data=abc"), true);
  assert.equal(isSourceUrlAllowed(source, "https://overpass-api.de.evil.test/api/interpreter"), false);
  assert.equal(isSourceUrlAllowed(source, "http://overpass-api.de/api/interpreter"), false);
  assert.equal(isSourceUrlAllowed(source, "https://example.com/data.geojson"), false);
});
