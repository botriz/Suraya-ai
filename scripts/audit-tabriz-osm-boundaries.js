import { writeFile } from "node:fs/promises";

export const TABRIZ_BBOX = { south: 37.95, west: 46.15, north: 38.18, east: 46.48 };
const OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";

export function buildOverpassQuery() {
  const { south, west, north, east } = TABRIZ_BBOX;
  return `[out:json][timeout:60];(
 relation["boundary"="administrative"](${south},${west},${north},${east});
 relation["place"="district"](${south},${west},${north},${east});
 way["boundary"="administrative"](${south},${west},${north},${east});
 way["place"="district"](${south},${west},${north},${east});
);out center geom;`;
}

function normalizeDigits(value) {
  return String(value || "").replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function districtNumber(tags = {}) {
  const text = normalizeDigits([
    tags.name, tags["name:fa"], tags["name:en"], tags.official_name, tags["official_name:fa"],
    tags.ref, tags["ref:fa"], tags.description
  ].filter(Boolean).join(" "));
  const match = text.match(/(?:منطقه|ناحیه|district|zone|municipal\s+district)\s*[-#:]?\s*(10|[1-9])\b/i);
  return match ? Number(match[1]) : null;
}

function geometryStats(element) {
  const direct = Array.isArray(element.geometry) ? element.geometry.length : 0;
  const members = Array.isArray(element.members) ? element.members : [];
  const memberCoordinates = members.reduce((sum, member) =>
    sum + (Array.isArray(member.geometry) ? member.geometry.length : 0), 0);
  const outerMembers = members.filter(member => member.role === "outer");
  return {
    geometryNodes: direct + memberCoordinates,
    memberCount: members.length,
    outerMemberCount: outerMembers.length,
    outerMembersWithGeometry: outerMembers.filter(member => Array.isArray(member.geometry) && member.geometry.length >= 2).length,
    closedWay: element.type === "way" && Array.isArray(element.nodes) &&
      element.nodes.length >= 4 && element.nodes[0] === element.nodes[element.nodes.length - 1]
  };
}

export function auditOverpassPayload(payload) {
  if (!payload || !Array.isArray(payload.elements)) throw new Error("پاسخ Overpass ساختار معتبر ندارد.");
  const all = payload.elements.map(element => {
    const tags = element.tags || {};
    const number = districtNumber(tags);
    const geometry = geometryStats(element);
    const name = tags["name:fa"] || tags.name || tags.official_name || null;
    return {
      osmType: element.type,
      osmId: element.id,
      osmUrl: element.type && element.id ? `https://www.openstreetmap.org/${encodeURIComponent(element.type)}/${encodeURIComponent(element.id)}` : null,
      districtNumber: number,
      name,
      nameEn: tags["name:en"] || null,
      adminLevel: tags.admin_level || null,
      boundary: tags.boundary || null,
      place: tags.place || null,
      center: element.center || null,
      geometryReview: element.type === "relation"
        ? (geometry.outerMemberCount > 0 && geometry.outerMembersWithGeometry === geometry.outerMemberCount ? "outer-members-present-review-topology" : "incomplete-or-missing-outer-member-geometry")
        : (geometry.closedWay ? "closed-way-review-topology" : "open-or-incomplete-way"),
      ...geometry
    };
  });
  const candidates = all.filter(item => item.districtNumber !== null);
  const numbers = [...new Set(candidates.map(item => item.districtNumber))].sort((a,b)=>a-b);
  const missingDistrictNumbers = Array.from({length:10},(_,i)=>i+1).filter(number=>!numbers.includes(number));
  return {
    generatedAt: new Date().toISOString(),
    source: "OpenStreetMap contributors via Overpass API",
    license: "ODbL 1.0",
    attribution: "© OpenStreetMap contributors",
    bbox: TABRIZ_BBOX,
    queryScope: "administrative boundary and place=district relations/ways; candidate discovery only",
    totals: {
      osmElements: all.length,
      candidatesWithExplicitDistrictNumber: candidates.length,
      distinctDistrictNumbers: numbers.length,
      completeNumberCoverage: missingDistrictNumbers.length === 0,
      candidatesWithAnyGeometry: candidates.filter(item => item.geometryNodes > 0).length,
      candidatesWithOuterRelationMembers: candidates.filter(item => item.outerMemberCount > 0).length
    },
    foundDistrictNumbers: numbers,
    missingDistrictNumbers,
    candidates,
    reviewRequired: true,
    importPerformed: false,
    note: "پیوند هر نامزد به صفحه OSM اضافه شده است. وجود مختصات اعضا به‌تنهایی توپولوژی حلقه، تطبیق شماره منطقه یا اعتبار مرز شهرداری را ثابت نمی‌کند."
  };
}

export async function fetchOverpassAudit({ endpoint = OVERPASS_ENDPOINT, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      "user-agent": "Suraya-World-Geography-Audit/1.0 (read-only)"
    },
    body: new URLSearchParams({ data: buildOverpassQuery() }),
    signal: AbortSignal.timeout(75000)
  });
  if (!response.ok) throw new Error(`Overpass پاسخ HTTP ${response.status} برگرداند.`);
  return auditOverpassPayload(await response.json());
}

async function main() {
  const report = await fetchOverpassAudit();
  const output = process.argv[2] || "tabriz-osm-boundary-audit.json";
  await writeFile(output, JSON.stringify(report, null, 2) + "\\n", "utf8");
  process.stdout.write(JSON.stringify({
    output,
    totals: report.totals,
    foundDistrictNumbers: report.foundDistrictNumbers,
    missingDistrictNumbers: report.missingDistrictNumbers,
    importPerformed: false
  }, null, 2) + "\\n");
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch(error => {
    process.stderr.write(`OSM boundary audit failed: ${error.message}\\n`);
    process.exitCode = 1;
  });
}
