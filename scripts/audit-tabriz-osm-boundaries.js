import { writeFile } from "node:fs/promises";

export const EAST_AZERBAIJAN_BBOX = { south: 36.8, west: 44.0, north: 40.0, east: 47.7 };
export const EAST_AZERBAIJAN_OSM_RELATION_ID = 2232180;
export const TABRIZ_BBOX = EAST_AZERBAIJAN_BBOX;
export const OVERPASS_ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter"
];

export function buildOverpassQuery() {
  return `[out:json][timeout:60];
rel(${EAST_AZERBAIJAN_OSM_RELATION_ID});
map_to_area->.eastAzerbaijan;
(
 relation["boundary"="administrative"]["admin_level"~"^(4|5|6|7|8|9|10)$"](area.eastAzerbaijan);
 way["boundary"="administrative"]["admin_level"~"^(4|5|6|7|8|9|10)$"](area.eastAzerbaijan);
 relation["place"~"^(county|city|town|district|suburb|village)$"](area.eastAzerbaijan);
 way["place"~"^(county|city|town|district|suburb|village)$"](area.eastAzerbaijan);
 node["place"~"^(county|city|town|district|suburb|village)$"](area.eastAzerbaijan);
);
out center geom;`;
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

function candidateType(tags = {}) {
  const level = String(tags.admin_level || "");
  const place = String(tags.place || "").toLowerCase();
  const name = [tags["name:fa"], tags.name, tags["name:en"], tags.official_name].filter(Boolean).join(" ");
  if (place === "province") return "province";
  if (place === "county") return "county";
  if (["city", "town"].includes(place)) return "city";
  if (place === "village") return "village";
  if (["suburb", "neighbourhood", "neighborhood"].includes(place)) return "neighborhood";
  if (place === "district") return ["9", "10"].includes(level) ? "neighborhood" : "subcounty";
  if (level === "4") return "province";
  if (level === "5") return "county";
  if (level === "6") return "subcounty";
  if (level === "7" && /دهستان|rural\s+district/i.test(name)) return "rural_district";
  if (level === "8") return "village";
  if (["9", "10"].includes(level)) return "neighborhood";
  return "other";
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
  const candidates = payload.elements.map(element => {
    const tags = element.tags || {};
    const number = districtNumber(tags);
    const geometry = geometryStats(element);
    const name = tags["name:fa"] || tags.name || tags.official_name || tags["name:en"] || null;
    const center = element.center || (Number.isFinite(element.lat) && Number.isFinite(element.lon)
      ? { lat: element.lat, lon: element.lon } : null);
    return {
      osmType: element.type,
      osmId: element.id,
      osmUrl: element.type && element.id ? `https://www.openstreetmap.org/${encodeURIComponent(element.type)}/${encodeURIComponent(element.id)}` : null,
      candidateType: candidateType(tags),
      districtNumber: number,
      name,
      nameEn: tags["name:en"] || null,
      adminLevel: tags.admin_level || null,
      boundary: tags.boundary || null,
      place: tags.place || null,
      center,
      geometryReview: element.type === "relation"
        ? (geometry.outerMemberCount > 0 && geometry.outerMembersWithGeometry === geometry.outerMemberCount ? "outer-members-present-review-topology" : "incomplete-or-missing-outer-member-geometry")
        : (element.type === "way" && geometry.closedWay ? "closed-way-review-topology" : "node-or-open-way-review"),
      ...geometry
    };
  });
  const numberedDistricts = candidates.filter(item => item.candidateType === "neighborhood" && item.districtNumber !== null);
  const numbers = [...new Set(numberedDistricts.map(item => item.districtNumber))].sort((a,b)=>a-b);
  const missingDistrictNumbers = Array.from({length:10},(_,i)=>i+1).filter(number=>!numbers.includes(number));
  const count = type => candidates.filter(item => item.candidateType === type).length;
  const namedCount = type => candidates.filter(item => item.candidateType === type && item.name).length;
  return {
    generatedAt: new Date().toISOString(),
    source: "OpenStreetMap contributors via Overpass API",
    license: "ODbL 1.0",
    attribution: "© OpenStreetMap contributors",
    bbox: EAST_AZERBAIJAN_BBOX,
    scopeBoundary: {
      osmType: "relation",
      osmId: EAST_AZERBAIJAN_OSM_RELATION_ID,
      osmUrl: `https://www.openstreetmap.org/relation/${EAST_AZERBAIJAN_OSM_RELATION_ID}`,
      method: "Overpass relation-to-area spatial filter",
      independentlyVerified: false
    },
    queryScope: "Candidates spatially filtered inside the OSM East Azerbaijan province relation area; admin levels 4-10 and place county/city/town/district/suburb/village; discovery only",
    totals: {
      osmElements: candidates.length,
      namedCandidates: candidates.filter(item => item.name).length,
      provinceCandidates: namedCount("province"),
      countyCandidates: namedCount("county"),
      subcountyCandidates: namedCount("subcounty"),
      cityCandidates: namedCount("city"),
      ruralDistrictCandidates: namedCount("rural_district"),
      villageCandidates: namedCount("village"),
      neighborhoodCandidates: namedCount("neighborhood"),
      otherCandidates: namedCount("other"),
      unnamedAdministrativeElements: candidates.filter(item => !item.name).length,
      numberedNeighborhoodCandidates: numberedDistricts.length,
      distinctDistrictNumbers: numbers.length,
      completeMunicipalDistrictNumberCoverage: missingDistrictNumbers.length === 0,
      candidatesWithAnyGeometry: candidates.filter(item => item.geometryNodes > 0).length,
      candidatesWithOuterRelationMembers: candidates.filter(item => item.outerMemberCount > 0).length
    },
    foundDistrictNumbers: numbers,
    missingDistrictNumbers,
    candidates,
    reviewRequired: true,
    importPerformed: false,
    note: "محدودهٔ جست‌وجو از رابطهٔ استانی OSM گرفته شده و خودش نیز باید مستقل بررسی شود. این گزارش فقط نامزدها را کشف می‌کند؛ نام، سطح اداری و هندسه قبل از هرگونه ورود به جهان باید با منابع معتبر تطبیق داده شوند."
  };
}

export async function fetchOverpassAudit({ endpoint, endpoints = OVERPASS_ENDPOINTS, fetchImpl = fetch } = {}) {
  const targets = endpoint ? [endpoint] : endpoints;
  let lastError = null;
  for (const target of targets) {
    try {
      const response = await fetchImpl(target, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
          "user-agent": "Suraya-World-Geography-Audit/1.3 (read-only)"
        },
        body: new URLSearchParams({ data: buildOverpassQuery() }),
        signal: AbortSignal.timeout(45000)
      });
      if (!response.ok) {
        const detail = typeof response.text === "function" ? (await response.text()).slice(0, 400) : "";
        throw new Error(`HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
      }
      return auditOverpassPayload(await response.json());
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`همهٔ سرورهای Overpass ناموفق بودند: ${lastError?.message || "خطای نامشخص"}`);
}

async function main() {
  const report = await fetchOverpassAudit();
  const output = process.argv[2] || "east-azerbaijan-osm-geography-audit.json";
  await writeFile(output, JSON.stringify(report, null, 2) + "\n", "utf8");
  process.stdout.write(JSON.stringify({
    output,
    totals: report.totals,
    foundDistrictNumbers: report.foundDistrictNumbers,
    missingDistrictNumbers: report.missingDistrictNumbers,
    importPerformed: false
  }, null, 2) + "\n");
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch(error => {
    process.stderr.write(`OSM geography audit failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
