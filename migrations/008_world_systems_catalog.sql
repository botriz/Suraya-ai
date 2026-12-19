-- Suraya World Core 0.8.0: public catalog of city-system domains.
-- Catalog entries describe planned integration areas; they are not claims of live infrastructure or sensor connectivity.

CREATE TABLE IF NOT EXISTS world_systems (
  system_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  display_name VARCHAR(140) NOT NULL,
  domain VARCHAR(60) NOT NULL,
  summary TEXT NOT NULL,
  maturity_status VARCHAR(24) NOT NULL DEFAULT 'planned'
    CHECK (maturity_status IN ('planned','prototype','operational','paused')),
  data_status VARCHAR(24) NOT NULL DEFAULT 'not-connected'
    CHECK (data_status IN ('not-connected','static-reference','live')),
  permission_mode VARCHAR(24) NOT NULL DEFAULT 'read-only'
    CHECK (permission_mode IN ('read-only','proposal-only','controlled-write')),
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS world_systems_public_order_idx
  ON world_systems(is_public, sort_order, slug);

INSERT INTO world_systems(slug, display_name, domain, summary, maturity_status, data_status, permission_mode, is_public, sort_order, metadata)
VALUES
 ('mobility','حمل‌ونقل و جابه‌جایی','transport','معماری مسیرها، حمل‌ونقل عمومی، پیاده‌راه‌ها و دسترس‌پذیری؛ دادهٔ مسیر و ناوگان هنوز متصل نیست.', 'planned','not-connected','read-only',TRUE,10,'{"liveData":false,"requiresVerifiedGeometry":true}'),
 ('water','آب و زیرساخت آبی','water','مدل مفهومی شبکهٔ آب، منابع، مصرف و مدیریت ریسک؛ هیچ دادهٔ عملیاتی یا حسگری متصل نیست.','planned','not-connected','read-only',TRUE,20,'{"liveData":false,"safetyCritical":true}'),
 ('energy','انرژی و برق','energy','چارچوب داده برای تولید، توزیع، مصرف و تاب‌آوری انرژی؛ فاقد اتصال به شبکهٔ واقعی.','planned','not-connected','read-only',TRUE,30,'{"liveData":false,"safetyCritical":true}'),
 ('environment','محیط‌زیست و اقلیم','environment','پایش توصیفی آب‌وهوا، کیفیت هوا، پوشش سبز و شاخص‌های محیطی؛ سنجش زنده فعال نیست.','planned','static-reference','read-only',TRUE,40,'{"liveData":false,"sensorIntegration":false}'),
 ('waste','پسماند و پاکیزگی شهری','waste','مدل برنامه‌ریزی جمع‌آوری، بازیافت و مدیریت پسماند؛ دادهٔ ناوگان و عملیات موجود نیست.','planned','not-connected','read-only',TRUE,50,'{"liveData":false}'),
 ('health','سلامت و خدمات درمانی','health','ساختار مرجع برای خدمات سلامت و دسترسی مکانی؛ هیچ دادهٔ شخصی یا پروندهٔ پزشکی ذخیره نمی‌شود.','planned','not-connected','read-only',TRUE,60,'{"liveData":false,"personalDataEnabled":false}'),
 ('education','آموزش و پژوهش','education','نقشهٔ مفهومی مراکز آموزشی، ظرفیت یادگیری و زیرساخت پژوهش؛ فهرست مراکز هنوز اعتبارسنجی نشده است.','planned','not-connected','read-only',TRUE,70,'{"liveData":false}'),
 ('culture','فرهنگ و میراث','culture','ثبت میراث، رویدادهای فرهنگی و فضاهای عمومی؛ داده‌های موجود صرفاً رکوردهای مرجع محدود هستند.','planned','static-reference','read-only',TRUE,80,'{"liveData":false}'),
 ('economy','اقتصاد و کسب‌وکار','economy','چارچوب تحلیل فعالیت اقتصادی، بازارهای محلی و فرصت‌های کسب‌وکار؛ دادهٔ تجاری زنده متصل نیست.','planned','not-connected','read-only',TRUE,90,'{"liveData":false}'),
 ('public-safety','ایمنی و مدیریت بحران','safety','مدل آمادگی و اطلاع‌رسانی بحران؛ هیچ سامانهٔ هشدار یا مداخلهٔ واقعی متصل نیست.','planned','not-connected','read-only',TRUE,100,'{"liveData":false,"safetyCritical":true}'),
 ('communications','ارتباطات و اتصال','communications','معماری پوشش ارتباطی و دسترس‌پذیری دیجیتال؛ فاقد دادهٔ اپراتوری و شبکهٔ زنده.','planned','not-connected','read-only',TRUE,110,'{"liveData":false}'),
 ('governance','حکمرانی و خدمات عمومی','governance','چارچوب خدمات عمومی، شاخص‌های عملکرد و شفافیت؛ بدون اتصال به سامانه‌های دولتی یا اجرای خودکار.','planned','not-connected','read-only',TRUE,120,'{"liveData":false,"autonomousExecution":false}')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.systems.catalog.published', 1, 'public', 'system',
 'world.systems.catalog.v0.8.0',
 '{"worldVersion":"0.8.0","systemCount":12,"maturityStatus":"planned","liveData":false}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('008_world_systems_catalog')
ON CONFLICT (version) DO NOTHING;
