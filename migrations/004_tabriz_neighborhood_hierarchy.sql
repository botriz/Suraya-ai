-- Suraya Digital World v0.4: sourced neighborhood hierarchy for Tabriz district 1.
-- No street geometry, coordinates, district polygons, or navigation routes are inferred.

ALTER TABLE world_entities
  ADD COLUMN IF NOT EXISTS parent_entity_id BIGINT REFERENCES world_entities(entity_id) ON DELETE SET NULL;

ALTER TABLE world_entities
  DROP CONSTRAINT IF EXISTS world_entities_entity_type_check;

ALTER TABLE world_entities
  ADD CONSTRAINT world_entities_entity_type_check
  CHECK (entity_type IN ('city_hub','landmark','nature','water','district','neighborhood','portal','habitat','building'));

CREATE INDEX IF NOT EXISTS world_entities_parent_idx
  ON world_entities(parent_entity_id, lifecycle_status);

INSERT INTO world_entities(
  slug, display_name, entity_type, region_id, parent_entity_id,
  summary, position, metadata, lifecycle_status
)
SELECT
  seed.slug, seed.display_name, 'neighborhood', region.region_id, parent.entity_id,
  seed.summary, '{}'::jsonb,
  jsonb_build_object(
    'administrativeLevel','neighborhood',
    'parentDistrictSlug','tabriz-municipal-district-01',
    'geometryStatus','not-imported',
    'mapAccuracy','not-mapped',
    'sourceType','secondary-reference',
    'sourceReference','https://artikel.lmspedia.com/fa/منطقه_۱_شهرداری_تبریز'
  ),
  'published'
FROM (VALUES
 ('tabriz-neighborhood-idehloo','ایده‌لو','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-bilankuh','بیلانکوه','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-sanghi-bridge','پل سنگی','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-rah-namaei','راهنمایی','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-silab','سیلاب','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-salehabad','صالح‌آباد','در منبع با صورت‌های سیابان و سیاوان نیز ذکر شده است.'),
 ('tabriz-neighborhood-abbasi','عباسی','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-ghoshkhaneh','قوشخانه','در منبع با صورت سیلاب قوشخانه نیز ذکر شده است.'),
 ('tabriz-neighborhood-hesarak','کوی حصارک','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-golkar','کوی گلکار','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-vohdat','کوی وحدت','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-golpark','گلپارک','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-valiasr','ولیعصر','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.'),
 ('tabriz-neighborhood-yousefabad','یوسف‌آباد','محله‌ای که در فهرست محله‌های اصلی شرق تبریز و حوزهٔ منطقهٔ ۱ آمده است.')
) AS seed(slug,display_name,summary)
JOIN world_regions region ON region.slug='tabriz'
JOIN world_entities parent ON parent.slug='tabriz-municipal-district-01' AND parent.entity_type='district'
ON CONFLICT (slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 entity_type='neighborhood',
 region_id=EXCLUDED.region_id,
 parent_entity_id=EXCLUDED.parent_entity_id,
 summary=EXCLUDED.summary,
 metadata=world_entities.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.tabriz.district-01.neighborhoods.published', 1, 'public', 'system',
 'world-v04-tabriz-district-01-neighborhoods',
 '{"city":"tabriz","district":"tabriz-municipal-district-01","districtNumber":1,"neighborhoodCount":14,"geometryStatus":"not-imported","sourceType":"secondary-reference"}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('004_tabriz_neighborhood_hierarchy')
ON CONFLICT (version) DO NOTHING;
