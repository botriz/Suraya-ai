-- Suraya World Core 0.9.0: source provenance, access and licensing register.
-- A source record is not proof that its underlying dataset has been downloaded or approved for reuse.

CREATE TABLE IF NOT EXISTS world_data_sources (
  source_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  display_name VARCHAR(180) NOT NULL,
  source_type VARCHAR(60) NOT NULL,
  source_url TEXT NOT NULL,
  license_name VARCHAR(180) NOT NULL DEFAULT 'نامشخص',
  license_url TEXT,
  attribution_text TEXT NOT NULL DEFAULT '',
  access_status VARCHAR(32) NOT NULL DEFAULT 'access-unverified'
    CHECK (access_status IN ('public','service-only','access-unverified','restricted','research-reference')),
  verification_status VARCHAR(32) NOT NULL DEFAULT 'pending-review'
    CHECK (verification_status IN ('verified','secondary-reported','research-reference','pending-review')),
  license_status VARCHAR(24) NOT NULL DEFAULT 'not-reviewed'
    CHECK (license_status IN ('reviewed','inherited','not-reviewed','unknown')),
  geometry_import_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  description TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS world_data_sources_public_order_idx
  ON world_data_sources(is_public, sort_order, slug);

INSERT INTO world_data_sources(
  slug, display_name, source_type, source_url, license_name, license_url,
  attribution_text, access_status, verification_status, license_status,
  geometry_import_allowed, is_public, sort_order, description, metadata
)
VALUES
 (
  'openstreetmap','OpenStreetMap و مشارکت‌کنندگان','open-map-data',
  'https://www.openstreetmap.org/copyright','Open Database License (ODbL) 1.0',
  'https://opendatacommons.org/licenses/odbl/1-0/',
  '© مشارکت‌کنندگان OpenStreetMap',
  'public','verified','reviewed',FALSE,TRUE,10,
  'منبع نقشهٔ پایهٔ کاوشگر و داده‌های جغرافیایی مشارکتی؛ هنگام استفاده باید انتساب و شرایط ODbL رعایت شود.',
  '{"usedFor":"public-basemap","tileLayerEnabled":true,"geometryImported":false}'
 ),
 (
  'overpass-api','Overpass API','query-service',
  'https://wiki.openstreetmap.org/wiki/Overpass_API','دادهٔ بازیابی‌شده تابع مجوز منبع اصلی است؛ دادهٔ OSM تحت ODbL 1.0',
  'https://opendatacommons.org/licenses/odbl/1-0/',
  '© مشارکت‌کنندگان OpenStreetMap',
  'service-only','verified','inherited',TRUE,TRUE,20,
  'رابط پرس‌وجوی انتخابی برای بازیابی اشیای OpenStreetMap؛ سرویس پرس‌وجو به‌تنهایی مجوز مستقل برای داده ایجاد نمی‌کند.',
  '{"purpose":"candidate-boundary-retrieval","queryEndpoint":"https://overpass-api.de/api/interpreter","rateLimitsApply":true}'
 ),
 (
  'tabriz-municipal-gis','سامانه GIS شهرداری تبریز','municipal-gis',
  'https://shahryarnews.ir/news/111755','نامشخص؛ نیازمند تأیید مالک داده',
  NULL,'انتساب و اجازهٔ استفاده باید از مالک داده دریافت شود.',
  'access-unverified','secondary-reported','unknown',FALSE,TRUE,30,
  'گزارش عمومی از سامانه جامع شهرسازی و لایه‌های مکانی شهرداری؛ دسترسی عمومی به فایل‌های خام و شرایط بازاستفاده در این پروژه تأیید نشده است.',
  '{"evidenceType":"municipal-news-report","publicDatasetDownloaded":false,"reusePermissionConfirmed":false}'
 ),
 (
  'tabriz-geospatial-study','پژوهش داده‌های مکانی تبریز','academic-reference',
  'https://pmc.ncbi.nlm.nih.gov/articles/PMC7762557/','نامشخص برای استخراج مجدد داده‌های پایه',
  NULL,'به مقالهٔ پژوهشی اصلی ارجاع داده شود؛ مجوز هر لایه باید جداگانه بررسی شود.',
  'research-reference','research-reference','not-reviewed',FALSE,TRUE,40,
  'مقالهٔ پژوهشی، استفاده از برخی داده‌های شهرداری تبریز و داده‌های OpenStreetMap را گزارش می‌کند؛ فایل خام این داده‌ها از مقاله استخراج یا وارد نشده است.',
  '{"evidenceType":"peer-reviewed-study","rawDatasetDownloaded":false,"reusePermissionConfirmed":false}'
 ),
 (
  'mapcarta-tabriz-reference','Mapcarta · مرجع مکانی تبریز','place-reference',
  'https://mapcarta.com/Tabriz','نامشخص؛ نیازمند بازبینی شرایط استفاده',
  NULL,'ارجاع به منبع اصلی لازم است؛ مجوز واردکردن هندسه از این صفحه تأیید نشده است.',
  'access-unverified','pending-review','unknown',FALSE,TRUE,50,
  'مرجع ثانویه برای یکی از نقاط تقریبی شهر؛ برای مرزبندی و ورود هندسهٔ GIS منبع تأییدشده محسوب نمی‌شود.',
  '{"usedFor":"approximate-city-reference-point","geometryImportAllowed":false}'
 )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.data-sources.registry.published', 1, 'public', 'system',
 'world.data-sources.registry.v0.9.0',
 '{"worldVersion":"0.9.0","sourceCount":5,"unverifiedSourcesRemainUnapproved":true}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('009_world_data_sources_registry')
ON CONFLICT (version) DO NOTHING;
