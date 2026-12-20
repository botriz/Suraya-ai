import test from "node:test";
import assert from "node:assert/strict";
import { auditOverpassPayload, buildOverpassQuery } from "../scripts/audit-tabriz-osm-boundaries.js";

test("builds a bounded, read-only Overpass query for administrative candidates", () => {
  const query = buildOverpassQuery();
  assert.match(query, /boundary/);
  assert.match(query, /place/);
  assert.match(query, /out center geom/);
  assert.match(query, /37\.95,46\.15,38\.18,46\.48/);
});

test("recognizes Persian and English district numbers without inventing missing districts", () => {
  const report = auditOverpassPayload({ elements: [
    { type: "relation", id: 11, tags: { name: "شهرداری منطقه ۱ تبریز", boundary: "administrative", admin_level: "10" }, members: [{ role: "outer", geometry: [{lat:38.0,lon:46.2},{lat:38.1,lon:46.3}] }] },
    { type: "way", id: 22, tags: { "name:en": "Tabriz Municipal District 2", boundary: "administrative" }, nodes: [1,2,3,1], geometry: [{lat:38.0,lon:46.2}] },
    { type: "relation", id: 33, tags: { name: "ناحیه ۱۰ تبریز", place: "district" }, members: [] },
    { type: "relation", id: 44, tags: { name: "Tabriz", boundary: "administrative" }, members: [] }
  ]});
  assert.deepEqual(report.foundDistrictNumbers, [1,2,10]);
  assert.deepEqual(report.missingDistrictNumbers, [3,4,5,6,7,8,9]);
  assert.equal(report.totals.completeNumberCoverage, false);
  assert.equal(report.candidates.length, 3);
  assert.equal(report.importPerformed, false);
  assert.equal(report.candidates[0].geometryNodes, 2);
  assert.equal(report.candidates[0].osmUrl, "https://www.openstreetmap.org/relation/11");
  assert.equal(report.candidates[0].geometryReview, "outer-members-present-review-topology");
  assert.equal(report.candidates[1].geometryReview, "closed-way-review-topology");
  assert.equal(report.candidates[2].geometryReview, "incomplete-or-missing-outer-member-geometry");
});

test("rejects malformed Overpass payloads", () => {
  assert.throws(() => auditOverpassPayload({ elements: null }), /ساختار معتبر/);
});
