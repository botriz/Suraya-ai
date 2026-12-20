-- Suraya World Core 0.26.0: persistent real-time workshop crafting and virtual business foundations.
-- Craft durations use database wall-clock time at a 1:1 real-time rate.
-- No paid acceleration, coin purchase, monetary balance or real-world revenue is created here.

CREATE TABLE IF NOT EXISTS world_game_tool_catalog (
  slug VARCHAR(60) PRIMARY KEY,
  display_name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(40) NOT NULL,
  unlock_level INTEGER NOT NULL DEFAULT 1 CHECK (unlock_level BETWEEN 1 AND 100),
  craft_duration_seconds INTEGER NOT NULL CHECK (craft_duration_seconds BETWEEN 60 AND 2592000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO world_game_tool_catalog
  (slug,display_name,description,category,unlock_level,craft_duration_seconds,sort_order,metadata)
VALUES
 ('basic-toolkit','جعبه ابزار پایه','ابزارهای دستی اولیه برای یادگیری تعمیر و ساخت‌وساز در محیط مجازی.','tools',1,1800,10,'{"kind":"starter-tool","virtualOnly":true}'),
 ('delivery-bicycle','دوچرخه باربری','وسیله حمل سبک برای تمرین برنامه‌ریزی تحویل و جابه‌جایی شهری.','mobility',2,7200,20,'{"kind":"mobility-tool","virtualOnly":true}'),
 ('digital-camera','دوربین دیجیتال','ابزار ثبت و مستندسازی پروژه‌ها و فعالیت‌های شهری.','media',3,14400,30,'{"kind":"creative-tool","virtualOnly":true}'),
 ('workbench','میز کارگاه','زیرساخت اولیه برای ساخت محصولات و مدیریت سفارش‌های شبیه‌سازی‌شده.','industry',4,28800,40,'{"kind":"business-tool","virtualOnly":true}'),
 ('delivery-cart','چرخ‌دستی باربری','ابزار لجستیکی برای مدیریت بار و تحویل در محیط شهر.','logistics',5,43200,50,'{"kind":"logistics-tool","virtualOnly":true}'),
 ('retail-kiosk','غرفه فروش محلی','سازه پایه برای ایجاد کسب‌وکار مجازی و تمرین مدیریت فروشگاه.','business',7,86400,60,'{"kind":"business-foundation","virtualOnly":true}'),
 ('small-production-machine','دستگاه تولید کوچک','ماشین نمادین برای تمرین برنامه‌ریزی ظرفیت و چرخه تولید.','industry',9,172800,70,'{"kind":"production-tool","virtualOnly":true}')
ON CONFLICT(slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS world_game_crafting_jobs (
  job_id UUID PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  tool_slug VARCHAR(60) NOT NULL REFERENCES world_game_tool_catalog(slug) ON DELETE RESTRICT,
  status VARCHAR(16) NOT NULL DEFAULT 'crafting'
    CHECK (status IN ('crafting','completed','cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completes_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (completes_at > started_at),
  CHECK ((status='completed')=(completed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS world_game_crafting_citizen_idx
  ON world_game_crafting_jobs(citizen_id,created_at DESC);
CREATE INDEX IF NOT EXISTS world_game_crafting_due_idx
  ON world_game_crafting_jobs(status,completes_at);
CREATE UNIQUE INDEX IF NOT EXISTS world_game_one_active_craft_per_tool_idx
  ON world_game_crafting_jobs(citizen_id,tool_slug)
  WHERE status='crafting';

CREATE TABLE IF NOT EXISTS world_game_inventory (
  inventory_id BIGSERIAL PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  tool_slug VARCHAR(60) NOT NULL REFERENCES world_game_tool_catalog(slug) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 1000),
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_job_id UUID REFERENCES world_game_crafting_jobs(job_id) ON DELETE SET NULL,
  UNIQUE(citizen_id,tool_slug)
);

CREATE TABLE IF NOT EXISTS world_game_businesses (
  business_id UUID PRIMARY KEY,
  citizen_id BIGINT NOT NULL UNIQUE REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  business_name VARCHAR(80) NOT NULL,
  business_type VARCHAR(32) NOT NULL
    CHECK (business_type IN ('retail','workshop','delivery','creative','production')),
  status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{"virtualOnly":true,"financialValue":false,"realWorldRevenue":false}'::jsonb
);

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES (
 'world.game.workshop.real-time-crafting.published',1,'public','system',
 'world.game.workshop.real-time-crafting.v0.26.0',
 '{"worldVersion":"0.26.0","realTimeCrafting":true,"clockRate":"1-to-1-wall-clock","toolCatalog":7,"persistentInventory":true,"virtualBusinesses":true,"realPayments":false,"paidTimeAcceleration":false,"financialValue":false}'::jsonb
)
ON CONFLICT(idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('022_real_time_workshop_tools_business')
ON CONFLICT(version) DO NOTHING;
