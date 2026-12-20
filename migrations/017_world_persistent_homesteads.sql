-- Suraya World Core 0.20.0: persistent personal homesteads and virtual building ownership.
-- Game-only records: no monetary value, transfer, marketplace, cash-out or real-world property rights.
CREATE TABLE IF NOT EXISTS world_game_building_catalog (
  asset_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(60) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(32) NOT NULL CHECK (category IN ('home','garden','utility','culture','decoration')),
  unlock_level INTEGER NOT NULL DEFAULT 1 CHECK (unlock_level BETWEEN 1 AND 100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO world_game_building_catalog(slug,display_name,description,category,unlock_level,sort_order,metadata)
VALUES
 ('starter-home','خانه آغازین','خانه کوچک برای شروع زندگی در جهان ثریا.','home',1,10,'{"virtualOnly":true,"transferable":false,"model":"starter-home"}'),
 ('tabrizi-courtyard','حیاط تبریزی','حیاطی الهام‌گرفته از معماری خانه‌های تاریخی تبریز.','culture',1,20,'{"virtualOnly":true,"transferable":false,"model":"courtyard"}'),
 ('green-garden','باغچه سبز','فضای سبز شخصی برای زیباسازی محله مجازی.','garden',1,30,'{"virtualOnly":true,"transferable":false,"model":"green-garden"}'),
 ('water-fountain','آبنمای کوچک','عنصر تزئینی برای فضای باز خانه.','decoration',2,40,'{"virtualOnly":true,"transferable":false,"model":"fountain"}'),
 ('workshop','کارگاه سازنده','فضای نمادین برای نقش‌آفرینی و ساخت‌وساز آینده.','utility',3,50,'{"virtualOnly":true,"transferable":false,"model":"workshop"}'),
 ('culture-pavilion','خانه فرهنگ','پاویون کوچک برای رویدادهای فرهنگی مجازی.','culture',5,60,'{"virtualOnly":true,"transferable":false,"model":"culture-pavilion"}')
ON CONFLICT(slug) DO NOTHING;
CREATE TABLE IF NOT EXISTS world_game_homestead_buildings (
  building_id BIGSERIAL PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  asset_slug VARCHAR(60) NOT NULL REFERENCES world_game_building_catalog(slug) ON DELETE RESTRICT,
  slot_no SMALLINT NOT NULL CHECK (slot_no BETWEEN 1 AND 5),
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(citizen_id,slot_no),
  UNIQUE(citizen_id,asset_slug)
);
CREATE INDEX IF NOT EXISTS world_game_homestead_owner_idx ON world_game_homestead_buildings(citizen_id,slot_no);
INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.game.personal-homesteads.enabled',1,'public','system','world.game.personal-homesteads.v0.20.0',
 '{"worldVersion":"0.20.0","persistentWorldBuilding":true,"personalHomesteads":true,"slotLimit":5,"catalogItems":6,"financialValue":false,"transferability":false,"realPropertyRights":false}'::jsonb)
ON CONFLICT(idempotency_key) DO NOTHING;
INSERT INTO world_schema_migrations(version) VALUES ('017_world_persistent_homesteads') ON CONFLICT(version) DO NOTHING;
