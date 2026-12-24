-- Owner-governed, versioned rules registry. Published versions are immutable.
CREATE TABLE IF NOT EXISTS world_owner_rules (
  rule_key TEXT PRIMARY KEY CHECK (rule_key ~ '^[a-z][a-z0-9._-]{2,79}$'),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  current_version INTEGER NOT NULL DEFAULT 0 CHECK (current_version >= 0),
  draft_definition JSONB,
  draft_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((draft_definition IS NULL) = (draft_reason IS NULL))
);

CREATE TABLE IF NOT EXISTS world_owner_rule_versions (
  rule_key TEXT NOT NULL REFERENCES world_owner_rules(rule_key),
  version INTEGER NOT NULL CHECK (version > 0),
  definition JSONB NOT NULL CHECK (jsonb_typeof(definition) = 'object'),
  change_reason TEXT NOT NULL CHECK (char_length(change_reason) BETWEEN 8 AND 1000),
  actor_type TEXT NOT NULL CHECK (actor_type = 'owner'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (rule_key, version)
);

CREATE OR REPLACE FUNCTION prevent_owner_rule_version_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Published owner rule versions are immutable';
END;
$$;

DROP TRIGGER IF EXISTS world_owner_rule_versions_immutable ON world_owner_rule_versions;
CREATE TRIGGER world_owner_rule_versions_immutable
BEFORE UPDATE OR DELETE ON world_owner_rule_versions
FOR EACH ROW EXECUTE FUNCTION prevent_owner_rule_version_mutation();

INSERT INTO world_owner_rules (rule_key,title,description,current_version)
VALUES
 ('world.progression','قوانین پیشرفت شهروند','سطح، تجربه، بازشدن مهارت‌ها و مسیرهای آموزشی؛ تغییرات باید عادلانه و قابل توضیح باشند.',0),
 ('world.careers','قوانین مشاغل و حرفه‌ها','پیش‌نیاز مهارتی، سطح لازم، آموزش و صلاحیت فعالیت‌های شبیه‌سازی‌شده.',0),
 ('world.businesses','قوانین راه‌اندازی کسب‌وکار','زمین، ساختمان، تجهیزات، نیروی کار و مجوزهای صرفاً مجازی در مرحله فعلی.',0),
 ('world.city-services','قوانین خدمات شهری','تعریف خدمات شبیه‌سازی‌شده، دسترسی، ظرفیت و هزینه‌های غیرواقعی تا زمان تصویب سیاست مالی مستقل.',0),
 ('world.economy','قوانین اقتصاد و دارایی‌های مجازی','تفکیک امتیاز بازی از پول واقعی، دارایی قابل انتقال و هرگونه توکن مالی.',0),
 ('world.safety','قوانین ایمنی و رفتار شهروندی','حریم خصوصی، ایمنی، ضدتقلب، اعتراض و رسیدگی منصفانه.',0)
ON CONFLICT (rule_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('030_owner_governed_world_rules')
ON CONFLICT(version) DO NOTHING;
