-- Suraya World Core 0.17.0: citizen character, city activities and reviewed game progression.
ALTER TABLE world_identity_challenges DROP CONSTRAINT IF EXISTS world_identity_challenges_purpose_check;
ALTER TABLE world_identity_challenges ADD CONSTRAINT world_identity_challenges_purpose_check
  CHECK (purpose IN ('register','contribution','profile','resolve','revoke','game-profile','game-activity','game-presence','game-session','contact-bind'));
-- XP, levels and perks are virtual gameplay attributes only. They are not money, tokens,
-- municipal entitlements, transferable assets or claims of real-world service access.

CREATE TABLE IF NOT EXISTS world_game_activities (
  activity_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  display_name VARCHAR(140) NOT NULL,
  domain VARCHAR(40) NOT NULL,
  system_slug VARCHAR(80),
  description TEXT NOT NULL,
  instructions TEXT NOT NULL,
  base_xp INTEGER NOT NULL CHECK (base_xp BETWEEN 1 AND 100),
  min_level INTEGER NOT NULL DEFAULT 1 CHECK (min_level BETWEEN 1 AND 100),
  verification_mode VARCHAR(24) NOT NULL DEFAULT 'human-review'
    CHECK (verification_mode IN ('human-review')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_activities_active_idx
  ON world_game_activities(is_active, sort_order);

INSERT INTO world_game_activities
  (slug,display_name,domain,system_slug,description,instructions,base_xp,sort_order,metadata)
VALUES
 ('city-explorer','کاوشگر شهر','exploration',NULL,'شناخت نقاط ثبت‌شده و ساختن تصویر دقیق‌تر از شهر.','یک مکان ثبت‌شده در کاوشگر را بررسی کنید و توضیح دهید چه اطلاعاتی برای شناخت بهتر آن کم است.',15,10,'{"kind":"discovery","virtualOnly":true}'),
 ('neighborhood-story','روایت محله','culture','culture','ثبت روایت، تاریخچه یا نیازهای یک محله با ذکر منبع در صورت امکان.','یک روایت مستند یا نیاز محلی را در مورد یکی از محله‌ها شرح دهید؛ اطلاعات شخصی دیگران را منتشر نکنید.',25,20,'{"kind":"research","virtualOnly":true}'),
 ('heritage-curation','نگهبان میراث','heritage','culture','کمک به تکمیل اطلاعات میراث فرهنگی و معرفی مسئولانه آن.','برای یک اثر فرهنگی توضیح دقیق، منبع عمومی و پیشنهاد تکمیل اطلاعات ارائه کنید.',30,30,'{"kind":"curation","virtualOnly":true}'),
 ('green-city','همیار محیط‌زیست','environment','environment','پیشنهاد قابل بررسی برای بهبود محیط‌زیست شهری.','یک مسئله محیط‌زیستی را با شواهد عمومی یا توضیح قابل بررسی معرفی کنید؛ ادعای اندازه‌گیری زنده نکنید.',30,40,'{"kind":"civic-research","virtualOnly":true}'),
 ('mobility-review','پژوهشگر جابه‌جایی','mobility','mobility','بررسی یک مسئله دسترسی یا جابه‌جایی شهری.','یک مسیر یا مسئله حمل‌ونقل را با تکیه بر داده عمومی بررسی و پیشنهاد غیرعملیاتی ارائه کنید.',30,50,'{"kind":"civic-research","virtualOnly":true}'),
 ('accessibility-review','همیار دسترس‌پذیری','accessibility','public-safety','شناسایی موانع دسترسی و پیشنهاد بهبود.','یک مانع دسترس‌پذیری را توصیف کنید؛ از ثبت تصویر یا اطلاعات افراد بدون رضایت خودداری کنید.',35,60,'{"kind":"accessibility","virtualOnly":true}'),
 ('scenario-lab','آزمایشگر شهر','simulation','governance','استفاده از آزمایشگاه سناریو برای فهم ارتباط سامانه‌های شهری.','یک پیش‌نمایش سناریو را اجرا کنید و محدودیت‌ها و نتیجه فرضی آن را توضیح دهید.',20,70,'{"kind":"simulation","virtualOnly":true}'),
 ('learning-civic-systems','دانش‌پژوه شهر','education','education','یادگیری ساختار سامانه‌های شهری و ارتباط آن‌ها.','دو سامانه شهری را معرفی کنید و توضیح دهید چگونه بر یکدیگر اثر می‌گذارند.',15,80,'{"kind":"learning","virtualOnly":true}'),
 ('community-care','همیار جامعه','community-care','community-care','پیشنهادهای ایمن و داوطلبانه برای حمایت اجتماعی.','یک پیشنهاد عمومی و غیرحساس برای بهبود همکاری اجتماعی ارائه کنید؛ اطلاعات افراد آسیب‌پذیر را درج نکنید.',30,90,'{"kind":"community","virtualOnly":true}'),
 ('world-translation','مترجم جهان','translation','communications','کمک به گسترش محتوای جهان به زبان‌های بیشتر.','یک متن عمومی از جهان را به فارسی، ترکی آذربایجانی یا انگلیسی ترجمه یا ویرایش کنید.',20,100,'{"kind":"translation","virtualOnly":true}')
ON CONFLICT (slug) DO NOTHING;

UPDATE world_game_activities SET system_slug='mobility' WHERE slug='accessibility-review';
UPDATE world_game_activities SET system_slug='governance' WHERE slug IN ('scenario-lab','community-care');
DO $migration$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='world_game_activity_system_fk' AND conrelid='world_game_activities'::regclass) THEN
    ALTER TABLE world_game_activities ADD CONSTRAINT world_game_activity_system_fk
      FOREIGN KEY(system_slug) REFERENCES world_systems(slug) ON DELETE SET NULL;
  END IF;
END $migration$;

CREATE TABLE IF NOT EXISTS world_game_characters (
  character_id BIGSERIAL PRIMARY KEY,
  citizen_id BIGINT NOT NULL UNIQUE REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  character_name VARCHAR(80) NOT NULL,
  archetype VARCHAR(32) NOT NULL DEFAULT 'citizen'
    CHECK (archetype IN ('citizen','explorer','builder','guardian','scholar','artisan')),
  city_role VARCHAR(40) NOT NULL DEFAULT 'resident'
    CHECK (city_role IN ('resident','explorer','contributor','specialist','mentor')),
  total_xp INTEGER NOT NULL DEFAULT 0 CHECK (total_xp BETWEEN 0 AND 100000000),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
  skill_points INTEGER NOT NULL DEFAULT 0 CHECK (skill_points BETWEEN 0 AND 1000000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_characters_level_idx
  ON world_game_characters(level DESC,total_xp DESC);

INSERT INTO world_game_characters(citizen_id,character_name)
SELECT citizen_id,display_name FROM world_citizens
ON CONFLICT (citizen_id) DO NOTHING;

CREATE OR REPLACE FUNCTION create_world_game_character_for_citizen()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO world_game_characters(citizen_id,character_name)
  VALUES (NEW.citizen_id,NEW.display_name)
  ON CONFLICT (citizen_id) DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS world_citizen_create_game_character ON world_citizens;
CREATE TRIGGER world_citizen_create_game_character
AFTER INSERT ON world_citizens
FOR EACH ROW EXECUTE FUNCTION create_world_game_character_for_citizen();

CREATE TABLE IF NOT EXISTS world_game_activity_claims (
  claim_id UUID PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  activity_slug VARCHAR(80) NOT NULL REFERENCES world_game_activities(slug) ON DELETE RESTRICT,
  attempt_no INTEGER NOT NULL CHECK (attempt_no BETWEEN 1 AND 100),
  evidence_text TEXT NOT NULL,
  evidence_url TEXT,
  review_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending','approved','rejected','needs_revision')),
  xp_awarded INTEGER NOT NULL DEFAULT 0 CHECK (xp_awarded BETWEEN 0 AND 100),
  reviewer_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(citizen_id,activity_slug,attempt_no),
  CHECK (evidence_url IS NULL OR evidence_url ~ '^https://'),
  CHECK (review_status='approved' OR xp_awarded=0)
);
CREATE UNIQUE INDEX IF NOT EXISTS world_game_one_open_claim_per_activity_idx
  ON world_game_activity_claims(citizen_id,activity_slug)
  WHERE review_status IN ('pending','needs_revision');
CREATE UNIQUE INDEX IF NOT EXISTS world_game_one_approval_per_activity_idx
  ON world_game_activity_claims(citizen_id,activity_slug)
  WHERE review_status='approved';
CREATE INDEX IF NOT EXISTS world_game_claim_review_idx
  ON world_game_activity_claims(review_status,created_at DESC);
CREATE INDEX IF NOT EXISTS world_game_claim_citizen_idx
  ON world_game_activity_claims(citizen_id,created_at DESC);

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.game.city-foundation.published',1,'public','system','world.game.city-foundation.v0.17.0',
 '{"worldVersion":"0.17.0","characters":true,"cityActivityCatalog":true,"humanReviewRequired":true,"financialValue":false,"transferability":false,"realMunicipalBenefits":false,"autonomousActions":false}'::jsonb)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('015_world_citizen_game_foundation')
ON CONFLICT (version) DO NOTHING;
