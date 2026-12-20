import test from "node:test";
import assert from "node:assert/strict";
import { auditOverpassPayload, buildOverpassQuery, EAST_AZERBAIJAN_BBOX } from "../scripts/audit-tabriz-osm-boundaries.js";

test("builds a bounded, read-only Overpass query for East Azerbaijan administrative candidates", () => {
  const query = buildOverpassQuery();
  assert.match(query, /boundary/);
  assert.match(query, /place/);
  assert.match(query, /out center geom/);
  assert.match(query, /36\\.8,44,40,47\\.7/);
  assert.deepEqual(EAST_AZERBAIJAN_BBOX, { south: 36.8, west: 44.0, north: 40.0, east: 47.7 });
});

test("classifies province, county, city and Tabriz district candidates without inventing coverage", () => {
  const report = auditOverpassPayload({ elements: [
    { type: "relation", id: 11, tags: { name: "استان آذربایجان شرقی", boundary: "administrative", admin_level: "4" }, members: [{ role: "outer", geometry: [{lat:38.0,lon:46.2},{lat:38.1,lon:46.3}] }] },
    { type: "relation", id: 12, tags: { name: "شهرستان مراغه", boundary: "administrative", admin_level: "6" }, members: [] },
    { type: "relation", id: 13, tags: { name: "مراغه", place: "city" }, members: [] },
    { type: "relation", id: 14, tags: { name: "شهرداری منطقه ۱ تبریز", boundary: "administrative", admin_level: "10" }, members: [{ role: "outer", geometry: [{lat:38.0,lon:46.2},{lat:38.1,lon:46.3}] }] },
    { type: "way", id: 22, tags: { "name:en": "Tabriz Municipal District 2", boundary: "administrative", admin_level: "10" }, nodes: [1,2,3,1], geometry: [{lat:38.0,lon:46.2}] },
    { type: "relation", id: 33, tags: { name: "ناحیه ۱۰ تبریز", place: "district" }, members: [] },
    { type: "relation", id: 44, tags: { name: "Tabriz", boundary: "administrative" }, members: [] }
  ]});
  assert.equal(report.totals.provinceCandidates, 1);
  assert.equal(report.totals.countyCandidates, 1);
  assert.equal(report.totals.cityCandidates, 1);
  assert.equal(report.totals.districtCandidates, 3);
  assert.deepEqual(report.foundDistrictNumbers, [1,2,10]);
  assert.deepEqual(report.missingDistrictNumbers, [3,4,5,6,7,8,9]);
  assert.equal(report.totals.completeTabrizDistrictNumberCoverage, false);
  assert.equal(report.candidates.length, 7);
  assert.equal(report.importPerformed, false);
  assert.equal(report.candidates[0].geometryNodes, 2);
  assert.equal(report.candidates[0].osmUrl, "https://www.openstreetmap.org/relation/11");
  assert.equal(report.candidates[3].geometryReview, "outer-members-present-review-topology");
  assert.equal(report.candidates[4].geometryReview, "closed-way-review-topology");
  assert.equal(report.candidates[5].geometryReview, "incomplete-or-missing-outer-member-geometry");
});

test("rejects malformed Overpass payloads", () => {
  assert.throws(() => auditOverpassPayload({ elements: null }), /ساختار معتبر/);
});
