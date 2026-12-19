-- Suraya Digital World v0.2: public atlas, entity catalogue and simulation clock.
-- Additive, idempotent and safe to run on every startup.

CREATE TABLE IF NOT EXISTS world_entities (
  entity_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(120) UNIQUE NOT NULL,
  display_name VARCHAR(180) NOT NULL,
  entity_type VARCHAR(40) NOT NULL
    CHECK (entity_type IN ('city_hub','landmark','nature','water','district','portal','habitat','building')),
  region_id UUID REFERENCES world_regions(region_id),
  summary TEXT NOT NULL DEFAULT '',
  position JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (lifecycle_status IN ('draft','review','published','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_entities_region_idx ON world_entities(region_id, lifecycle_status);
CREATE INDEX IF NOT EXISTS world_entities_type_idx ON world_entities(entity_type, lifecycle_status);

CREATE TABLE IF NOT EXISTS world_simulation_state (
  clock_id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (clock_id = 1),
  world_anchor_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  real_anchor_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  speed NUMERIC(8,3) NOT NULL DEFAULT 1 CHECK (speed >= 0 AND speed <= 1000),
  paused BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO world_simulation_state(clock_id, world_anchor_at, real_anchor_at, speed, paused)
VALUES (1, NOW(), NOW(), 1, FALSE)
ON CONFLICT (clock_id) DO NOTHING;

INSERT INTO world_regions(slug, display_name, region_type, metadata, lifecycle_status)
VALUES
 ('iran','ایران','country','{"locale":"fa-IR","worldRole":"geographic-root"}'::jsonb,'published'),
 ('east-azerbaijan','آذربایجان شرقی','province','{"locale":"fa-IR"}'::jsonb,'published'),
 ('tabriz','تبریز','city','{"locale":"azb-Arab","romanized":"Tabriz","worldRole":"first-city"}'::jsonb,'published'),
 ('urmia-lake','دریاچه ارومیه','natural_area','{"locale":"fa-IR","kind":"salt-lake"}'::jsonb,'published')
ON CONFLICT (slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 region_type=EXCLUDED.region_type,
 metadata=world_regions.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

UPDATE world_regions child
SET parent_region_id=parent.region_id, updated_at=NOW()
FROM world_regions parent
WHERE (child.slug='east-azerbaijan' AND parent.slug='iran')
   OR (child.slug='tabriz' AND parent.slug='east-azerbaijan')
   OR (child.slug='urmia-lake' AND parent.slug='east-azerbaijan');

INSERT INTO world_entities(slug, display_name, entity_type, region_id, summary, metadata, lifecycle_status)
SELECT seed.slug, seed.display_name, seed.entity_type, region.region_id,
       seed.summary, seed.metadata::jsonb, 'published'
FROM (VALUES
 ('tabriz-city-core','هستهٔ شهر تبریز','city_hub','tabriz',
  'نخستین هستهٔ شهری جهان ثریا؛ نقطه شروع توسعهٔ محله‌ها، خدمات عمومی و فضاهای فرهنگی.',
  '{"phase":"foundation","mapAccuracy":"schematic","interactive":true}'),
 ('tabriz-grand-bazaar','بازار تاریخی تبریز','landmark','tabriz',
  'نماد میراث شهری و تجارت تاریخی تبریز؛ در جهان دیجیتال به‌عنوان فضای فرهنگی و بازارچهٔ تجربه تعریف می‌شود.',
  '{"category":"heritage","realWorldReference":true,"worldFunction":"culture-and-commerce"}'),
 ('tabriz-blue-mosque','مسجد کبود','landmark','tabriz',
  'بنای تاریخی شناخته‌شدهٔ تبریز؛ نقطهٔ میراث معماری در اطلس فرهنگی.',
  '{"category":"heritage","realWorldReference":true,"worldFunction":"heritage"}'),
 ('el-goli-park','ائل‌گلی','nature','tabriz',
  'فضای سبز و گردشگری شناخته‌شدهٔ تبریز؛ نمونهٔ لایهٔ طبیعت و فضای عمومی.',
  '{"category":"urban-nature","realWorldReference":true,"worldFunction":"public-green-space"}'),
 ('eynali-highlands','ارتفاعات عینالی','nature','tabriz',
  'چشم‌انداز کوهستانی شمال تبریز؛ مبنای توسعهٔ لایهٔ ناهمواری و طبیعت.',
  '{"category":"mountain-landscape","realWorldReference":true,"worldFunction":"terrain"}'),
 ('urmia-water-system','سامانهٔ آبی دریاچه ارومیه','water','urmia-lake',
  'لایهٔ طبیعی مستقل برای نمایش پیوند آب، اقلیم و زیست‌بوم منطقه؛ دادهٔ زندهٔ محیطی هنوز متصل نیست.',
  '{"category":"lake","realWorldReference":true,"liveMeasurements":false}'),
 ('suraya-nature-gateway','دروازهٔ طبیعت ثریا','portal','tabriz',
  'درگاه اکتشاف زیست‌بوم‌ها، آب، کوهستان و پوشش گیاهی در نسخه‌های آینده.',
  '{"worldNative":true,"unlocks":["nature","water","terrain"]}'),
 ('suraya-civic-hub','مرکز مدنی ثریا','building','tabriz',
  'ساختمان مجازی خدمات عمومی جهان؛ فعلاً فقط نقطهٔ برنامه‌ریزی‌شده و بدون عملیات شهروندی.',
  '{"worldNative":true,"servicesEnabled":false}')
) AS seed(slug,display_name,entity_type,region_slug,summary,metadata)
JOIN world_regions region ON region.slug=seed.region_slug
ON CONFLICT (slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,
 entity_type=EXCLUDED.entity_type,
 region_id=EXCLUDED.region_id,
 summary=EXCLUDED.summary,
 metadata=world_entities.metadata || EXCLUDED.metadata,
 lifecycle_status='published',
 updated_at=NOW();

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES
 ('world.region.published',1,'public','system','world-v02-region-tabriz',
  '{"region":"tabriz","name":"تبریز","stage":"foundation"}'::jsonb),
 ('world.atlas.seeded',1,'public','system','world-v02-atlas-seeded',
  '{"version":"0.2.0","entityCount":8,"sourceMode":"curated-static-baseline"}'::jsonb)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_environment_layers(region_id, layer_type, dataset_version, data, source_reference, review_status)
SELECT region.region_id, seed.layer_type, 'curated-0.2.0', seed.data::jsonb,
       'Suraya curated baseline; descriptive only, not a live sensor feed', 'published'
FROM (VALUES
 ('tabriz','terrain','{"description":"لایهٔ پایهٔ ناهمواری و جایگاه شهری تبریز؛ نقشهٔ ارتفاعی دقیق هنوز وارد نشده است.","dataMode":"descriptive","live":false}'),
 ('tabriz','ecology','{"description":"چارچوب توصیفی فضای سبز شهری و زیست‌بوم پیرامونی؛ دادهٔ پوشش گیاهی و تنوع زیستی هنوز نیازمند منبع معتبر است.","dataMode":"descriptive","live":false}'),
 ('urmia-lake','water','{"description":"لایهٔ توصیفی دریاچه ارومیه؛ سطح آب، شوری و کیفیت آب به منبع پایش زنده متصل نیست.","dataMode":"descriptive","live":false}'),
 ('tabriz','climate','{"description":"جایگاه اقلیمی منطقه برای توسعهٔ آینده؛ پیش‌بینی و اندازه‌گیری زنده ارائه نمی‌شود.","dataMode":"descriptive","live":false}')
) AS seed(region_slug,layer_type,data)
JOIN world_regions region ON region.slug=seed.region_slug
WHERE NOT EXISTS (
 SELECT 1 FROM world_environment_layers existing
 WHERE existing.region_id=region.region_id
   AND existing.layer_type=seed.layer_type
   AND existing.dataset_version='curated-0.2.0'
);

INSERT INTO world_schema_migrations(version)
VALUES ('002_world_expansion')
ON CONFLICT (version) DO NOTHING;
