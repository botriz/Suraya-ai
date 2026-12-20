import test from "node:test";
import assert from "node:assert/strict";
import { auditOverpassPayload, buildOverpassQuery, fetchOverpassAudit, OVERPASS_ENDPOINTS, EAST_AZERBAIJAN_BBOX, EAST_AZERBAIJAN_OSM_RELATION_ID } from "../scripts/audit-tabriz-osm-boundaries.js";

test("spatially scopes the read-only Overpass query to the East Azerbaijan OSM area", () => {
  const query = buildOverpassQuery();
  assert.match(query, /rel\(2232180\)/);
  assert.match(query, /map_to_area/);
  assert.match(query, /area\.eastAzerbaijan/);
  assert.match(query, /admin_level/);
  assert.match(query, /place/);
  assert.match(query, /node/);
  assert.match(query, /out center geom/);
  assert.equal(EAST_AZERBAIJAN_OSM_RELATION_ID, 2232180);
  assert.deepEqual(EAST_AZERBAIJAN_BBOX, { south: 36.8, west: 44.0, north: 40.0, east: 47.7 });
});

test("classifies province, county, city, village, district and suburb candidates", () => {
  const report = auditOverpassPayload({ elements: [
    { type: "relation", id: 11, tags: { name: "استان آذربایجان شرقی", boundary: "administrative", admin_level: "4" }, members: [{ role: "outer", geometry: [{lat:38.0,lon:46.2},{lat:38.1,lon:46.3}] }] },
    { type: "relation", id: 12, tags: { name: "شهرستان مراغه", boundary: "administrative", admin_level: "5" }, members: [] },
    { type: "relation", id: 13, tags: { name: "مراغه", place: "city", admin_level: "7" }, members: [] },
    { type: "relation", id: 15, tags: { name: "روستای نمونه", place: "village", admin_level: "8" }, members: [] },
    { type: "relation", id: 14, tags: { name: "شهرداری منطقه ۱ تبریز", boundary: "administrative", admin_level: "9" }, members: [{ role: "outer", geometry: [{lat:38.0,lon:46.2},{lat:38.1,lon:46.3}] }] },
    { type: "way", id: 22, tags: { "name:en": "Tabriz Municipal District 2", boundary: "administrative", admin_level: "10" }, nodes: [1,2,3,1], geometry: [{lat:38.0,lon:46.2}] },
    { type: "relation", id: 33, tags: { name: "ناحیه ۱۰ تبریز", place: "district", admin_level: "9" }, members: [] },
    { type: "node", id: 55, lat: 38.0, lon: 46.0, tags: { name: "محله نمونه", place: "suburb" } },
    { type: "relation", id: 56, tags: { name: "بخش مرکزی", place: "district", admin_level: "6" }, members: [] },
    { type: "node", id: 57, lat: 38.07, lon: 46.29, tags: { name: "تبریز", place: "city", admin_level: "4" } },
    { type: "relation", id: 44, tags: { name: "نامشخص" }, members: [] }
  ]});
  assert.equal(report.totals.provinceCandidates, 1);
  assert.equal(report.totals.countyCandidates, 1);
  assert.equal(report.totals.cityCandidates, 2);
  assert.equal(report.totals.villageCandidates, 1);
  assert.equal(report.totals.neighborhoodCandidates, 4);
  assert.equal(report.totals.subcountyCandidates, 1);
  assert.deepEqual(report.foundDistrictNumbers, [1,2,10]);
  assert.deepEqual(report.missingDistrictNumbers, [3,4,5,6,7,8,9]);
  assert.equal(report.totals.completeMunicipalDistrictNumberCoverage, false);
  assert.equal(report.candidates.length, 11);
  assert.equal(report.importPerformed, false);
  assert.equal(report.candidates[0].geometryNodes, 2);
  assert.equal(report.candidates[0].osmUrl, "https://www.openstreetmap.org/relation/11");
  assert.equal(report.candidates[3].candidateType, "village");
  assert.equal(report.candidates[4].geometryReview, "outer-members-present-review-topology");
  assert.equal(report.candidates[5].geometryReview, "closed-way-review-topology");
  assert.deepEqual(report.candidates[7].center, {lat:38.0,lon:46.0});
  assert.equal(report.candidates[8].candidateType, "subcounty");
  assert.equal(report.candidates[9].candidateType, "city");
});

test("tries the remaining public Overpass endpoints when the primary network request fails", async () => {
  const calls = [];
  const report = await fetchOverpassAudit({ fetchImpl: async url => {
    calls.push(url);
    if (calls.length < OVERPASS_ENDPOINTS.length) throw new Error("network unavailable");
    return { ok: true, json: async () => ({ elements: [] }) };
  }});
  assert.deepEqual(calls, OVERPASS_ENDPOINTS);
  assert.equal(report.totals.osmElements, 0);
  assert.equal(report.importPerformed, false);
});

test("rejects malformed Overpass payloads", () => {
  assert.throws(() => auditOverpassPayload({ elements: null }), /ساختار معتبر/);
});
