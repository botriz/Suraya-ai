import "dotenv/config";
import pg from "pg";
import { readFile } from "node:fs/promises";

const { Pool } = pg;
const TABRIZ_BOUNDS = { west: 46.15, south: 37.95, east: 46.48, north: 38.18 };
const MAX_POSITIONS = 100000;

export function isSourceImportApproved(source) {
  return Boolean(source &&
    source.geometry_import_allowed === true &&
    source.verification_status === "verified" &&
    ["reviewed", "inherited"].includes(source.license_status));
}

export function isSourceUrlAllowed(source, candidateUrl) {
  try {
    const candidate = new URL(candidateUrl);
    if (candidate.protocol !== "https:") return false;
    const allowedUrls = [source?.source_url, source?.metadata?.queryEndpoint].filter(Boolean);
    return allowedUrls.some(value => {
      const allowed = new URL(value);
      return allowed.protocol === "https:" &&
        candidate.origin === allowed.origin &&
        candidate.pathname === allowed.pathname;
    });
  } catch {
    return false;
  }
}

function fail(message) {
  throw new Error(message);
}

function inspectRing(ring, label, stats) {
  if (!Array.isArray(ring) || ring.length < 4) fail(`${label}: حلقه باید حداقل چهار مختصات داشته باشد.`);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!Array.isArray(first) || !Array.isArray(last) || first[0] !== last[0] || first[1] !== last[1]) {
    fail(`${label}: حلقه بسته نیست.`);
  }
  for (const point of ring) {
    if (!Array.isArray(point) || point.length < 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
      fail(`${label}: مختصات نامعتبر است.`);
    }
    const [lon, lat] = point;
    if (lon < TABRIZ_BOUNDS.west || lon > TABRIZ_BOUNDS.east || lat < TABRIZ_BOUNDS.south || lat > TABRIZ_BOUNDS.north) {
      fail(`${label}: مختصات خارج از محدودهٔ کنترل تبریز است.`);
    }
    stats.positions += 1;
    if (stats.positions > MAX_POSITIONS) fail("هندسه بیش از سقف ۱۰۰ هزار مختصات دارد.");
  }
}

export function validateFeatureCollection(input) {
  if (!input || input.type !== "FeatureCollection" || !Array.isArray(input.features) || input.features.length === 0) {
    fail("ورودی باید یک GeoJSON FeatureCollection غیرخالی باشد.");
  }
  const seen = new Set();
  const stats = { features: 0, positions: 0, types: { district: 0, neighborhood: 0 } };
  for (const feature of input.features) {
    if (!feature || feature.type !== "Feature" || !feature.properties || !feature.geometry) fail("هر رکورد باید Feature کامل باشد.");
    const slug = feature.properties.slug;
    const entityType = feature.properties.entity_type;
    if (typeof slug !== "string" || !/^[a-z0-9-]{3,120}$/.test(slug)) fail("هر Feature باید properties.slug معتبر داشته باشد.");
    if (seen.has(slug)) fail(`شناسهٔ تکراری در فایل: ${slug}`);
    seen.add(slug);
    if (!["district", "neighborhood"].includes(entityType)) fail(`نوع موجودیت مجاز نیست: ${slug}`);
    if (!["Polygon", "MultiPolygon"].includes(feature.geometry.type)) fail(`فقط Polygon و MultiPolygon مجازند: ${slug}`);
    const polygons = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    if (!Array.isArray(polygons) || polygons.length === 0) fail(`مختصات هندسه خالی است: ${slug}`);
    for (const [polygonIndex, polygon] of polygons.entries()) {
      if (!Array.isArray(polygon) || polygon.length === 0) fail(`چندضلعی بدون حلقه است: ${slug}`);
      for (const [ringIndex, ring] of polygon.entries()) inspectRing(ring, `${slug}/polygon-${polygonIndex}/ring-${ringIndex}`, stats);
    }
    stats.features += 1;
    stats.types[entityType] += 1;
  }
  return { ...stats, slugs: [...seen] };
}

export async function importGeoJSON({ filePath, sourceName, sourceUrl, sourceSlug, apply = false, databaseUrl = process.env.DATABASE_URL }) {
  if ((!sourceName && !sourceSlug) || !sourceUrl || !/^https:\/\//.test(sourceUrl)) fail("شناسه یا نام منبع و نشانی HTTPS منبع الزامی است.");
  const input = JSON.parse(await readFile(filePath, "utf8"));
  const validation = validateFeatureCollection(input);
  if (!apply) return { mode: "dry-run", validation, message: "اعتبارسنجی موفق بود؛ برای ثبت، گزینهٔ --apply لازم است." };
  if (!databaseUrl) fail("DATABASE_URL تنظیم نشده است.");
  if (!sourceSlug || !/^[a-z0-9-]{2,100}$/.test(sourceSlug)) fail("برای ثبت واقعی هندسه، شناسهٔ منبع تأییدشده الزامی است.");
  const pool = new Pool({ connectionString: databaseUrl, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false } });
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    const sourceResult = await client.query(
      "SELECT display_name, source_url, metadata, geometry_import_allowed, verification_status, license_status FROM world_data_sources WHERE slug=$1 AND is_public=TRUE LIMIT 1",
      [sourceSlug]
    );
    if (!sourceResult.rowCount || !isSourceImportApproved(sourceResult.rows[0]) || !isSourceUrlAllowed(sourceResult.rows[0], sourceUrl)) {
      fail("این منبع برای ورود هندسه تأیید نشده یا وضعیت مجوز آن کامل نیست.");
    }
    const approvedSourceName = sourceResult.rows[0].display_name;
    await client.query("BEGIN");
    transactionStarted = true;
    const updated = [];
    for (const feature of input.features) {
      const { slug, entity_type: entityType } = feature.properties;
      const current = await client.query(
        "SELECT entity_id, entity_type, lifecycle_status FROM world_entities WHERE slug=$1 FOR UPDATE",
        [slug]
      );
      if (current.rowCount !== 1) fail(`موجودیت ثبت‌شده پیدا نشد: ${slug}`);
      if (current.rows[0].entity_type !== entityType || current.rows[0].lifecycle_status !== "published") {
        fail(`نوع یا وضعیت انتشار با موجودیت ثبت‌شده تطبیق ندارد: ${slug}`);
      }
      await client.query(
        `UPDATE world_entities
         SET geometry=$1::jsonb,
             metadata=COALESCE(metadata,'{}'::jsonb) || $2::jsonb,
             updated_at=NOW()
         WHERE entity_id=$3`,
        [JSON.stringify(feature.geometry), JSON.stringify({
          geometryStatus: "source-imported-review-required",
          geometrySourceSlug: sourceSlug,
          geometrySourceName: approvedSourceName,
          geometrySourceUrl: sourceUrl,
          geometryImportedAt: new Date().toISOString(),
          geometryCrs: "OGC:CRS84",
          geometryReview: "not-independently-verified"
        }), current.rows[0].entity_id]
      );
      updated.push(slug);
    }
    await client.query("COMMIT");
    return { mode: "applied", validation, updated };
  } catch (error) {
    if (transactionStarted) await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const filePath = value("--file");
  if (!filePath) fail("استفاده: node scripts/import-world-geojson.js --file FILE --source-url HTTPS_URL [--source-name NAME] [--source-slug SLUG] [--apply]");
  const result = await importGeoJSON({
    filePath,
    sourceName: value("--source-name"),
    sourceUrl: value("--source-url"),
    sourceSlug: value("--source-slug"),
    apply: args.includes("--apply")
  });
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((error) => {
    process.stderr.write(`GeoJSON import failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
