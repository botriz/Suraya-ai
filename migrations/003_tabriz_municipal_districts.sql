-- Suraya Digital World v0.3: Tabriz municipal districts.
-- Administrative numbering is grounded; boundaries and geographic coordinates are intentionally not fabricated.

INSERT INTO world_entities(
  slug, display_name, entity_type, region_id, summary, position, metadata, lifecycle_status
)
SELECT
  seed.slug, seed.display_name, 'district', region.region_id, seed.summary,
  '{}'::jsonb, seed.metadata::jsonb, 'published'
FROM (VALUES
 ('tabriz-municipal-district-01','منطقهٔ ۱ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۱ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":1,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-02','منطقهٔ ۲ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۲ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":2,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-03','منطقهٔ ۳ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۳ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":3,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-04','منطقهٔ ۴ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۴ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":4,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-05','منطقهٔ ۵ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۵ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":5,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-06','منطقهٔ ۶ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۶ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":6,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-07','منطقهٔ ۷ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۷ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":7,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-08','منطقهٔ ۸ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۸ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":8,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-09','منطقهٔ ۹ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۹ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":9,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}'),
 ('tabriz-municipal-district-10','منطقهٔ ۱۰ شهرداری تبریز','حوزهٔ اداری شهری شمارهٔ ۱۰ تبریز؛ در این نسخه فقط شناسه و طبقه‌بندی اداری ثبت شده و مرز مکانی دقیق وارد نشده است.','{"districtNumber":10,"administrativeLevel":"municipal-district","geometryStatus":"not-imported","mapAccuracy":"schematic","sourceReference":"https://www.sarkhat.com/fa/group/howszh/"}')
) AS seed(slug,display_name,summary,metadata)
JOIN world_regions region ON region.slug='tabriz'
ON CONFLICT (slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 summary=EXCLUDED.summary,
 metadata=world_entities.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.tabriz.municipal-districts.published', 1, 'public', 'system',
 'world-v03-tabriz-municipal-districts',
 '{"city":"tabriz","districtCount":10,"geometryStatus":"not-imported","mapAccuracy":"schematic"}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('003_tabriz_municipal_districts')
ON CONFLICT (version) DO NOTHING;
