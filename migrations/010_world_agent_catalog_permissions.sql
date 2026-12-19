-- Suraya World Core 0.10.0: disabled intelligent-agent blueprints and explicit deny-by-default permissions.
-- This migration creates catalog records only. It does not start agents, call models, or grant execution access.

CREATE TABLE IF NOT EXISTS world_agent_profiles (
  agent_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  display_name VARCHAR(160) NOT NULL,
  agent_type VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  runtime_status VARCHAR(24) NOT NULL DEFAULT 'disabled'
    CHECK (runtime_status IN ('disabled','prototype','active','paused')),
  autonomy_level VARCHAR(16) NOT NULL DEFAULT 'observe'
    CHECK (autonomy_level IN ('observe','propose','execute')),
  data_scope VARCHAR(32) NOT NULL DEFAULT 'public-world'
    CHECK (data_scope IN ('public-world','approved-public-datasets','private-data')),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  approval_required BOOLEAN NOT NULL DEFAULT TRUE,
  max_actions_per_hour INTEGER NOT NULL DEFAULT 0 CHECK (max_actions_per_hour >= 0),
  daily_budget_usd NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (daily_budget_usd >= 0),
  model_profile VARCHAR(80) NOT NULL DEFAULT 'not-configured',
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS world_agent_permissions (
  permission_id BIGSERIAL PRIMARY KEY,
  agent_id BIGINT NOT NULL REFERENCES world_agent_profiles(agent_id) ON DELETE CASCADE,
  permission_key VARCHAR(100) NOT NULL,
  decision VARCHAR(8) NOT NULL CHECK (decision IN ('allow','deny')),
  scope VARCHAR(60) NOT NULL DEFAULT 'public-world',
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(agent_id, permission_key, scope)
);

CREATE INDEX IF NOT EXISTS world_agent_profiles_public_order_idx
  ON world_agent_profiles(is_public, sort_order, slug);
CREATE INDEX IF NOT EXISTS world_agent_permissions_agent_idx
  ON world_agent_permissions(agent_id, decision, permission_key);

INSERT INTO world_agent_profiles(
  slug, display_name, agent_type, description, runtime_status, autonomy_level,
  data_scope, enabled, approval_required, max_actions_per_hour, daily_budget_usd,
  model_profile, is_public, sort_order, metadata
)
VALUES
 (
  'world-observer','ناظر جهان','observer',
  'گردآوری و خلاصه‌سازی داده‌های عمومی منتشرشدهٔ جهان؛ بدون تغییر وضعیت یا اقدام بیرونی.',
  'disabled','observe','public-world',FALSE,TRUE,0,0,'not-configured',TRUE,10,
  '{"executionEnabled":false,"externalTools":false}'
 ),
 (
  'heritage-curator','راوی میراث و فرهنگ','heritage-curator',
  'سازمان‌دهی داده‌های عمومی میراث، تاریخ و رویدادهای فرهنگی با ارجاع به منابع.',
  'disabled','observe','approved-public-datasets',FALSE,TRUE,0,0,'not-configured',TRUE,20,
  '{"executionEnabled":false,"externalTools":false}'
 ),
 (
  'environment-analyst','تحلیل‌گر محیط‌زیست','environment-analyst',
  'تحلیل داده‌های توصیفی و منابع عمومی محیطی؛ بدون ادعای سنجش زنده یا کنترل زیرساخت.',
  'disabled','observe','approved-public-datasets',FALSE,TRUE,0,0,'not-configured',TRUE,30,
  '{"executionEnabled":false,"liveSensors":false}'
 ),
 (
  'urban-planning-advisor','مشاور برنامه‌ریزی شهری','planning-advisor',
  'تهیهٔ پیشنهادهای تحلیلی دربارهٔ حمل‌ونقل، خدمات و توسعهٔ شهری؛ هر پیشنهاد نیازمند بازبینی انسانی است.',
  'disabled','propose','public-world',FALSE,TRUE,0,0,'not-configured',TRUE,40,
  '{"executionEnabled":false,"proposalOnly":true}'
 )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO world_agent_permissions(agent_id, permission_key, decision, scope, reason)
SELECT agent.agent_id, permission.permission_key, permission.decision, permission.scope, permission.reason
FROM world_agent_profiles agent
CROSS JOIN (VALUES
 ('read:public-world','allow','public-world','خواندن داده‌های عمومی منتشرشده فقط'),
 ('write:world-state','deny','all','تغییر وضعیت جهان غیرفعال است'),
 ('execute:external-tools','deny','all','اجرای ابزار بیرونی غیرفعال است'),
 ('publish:content','deny','all','انتشار محتوا بدون مجوز مستقل ممنوع است'),
 ('delete:records','deny','all','حذف رکوردها برای عامل ممنوع است'),
 ('access:private-customer-data','deny','all','دسترسی به دادهٔ خصوصی مشتری ممنوع است'),
 ('spend:funds','deny','all','خرج‌کردن وجه یا ایجاد هزینه ممنوع است'),
 ('manage:wallets','deny','all','مدیریت کیف پول و دارایی ممنوع است'),
 ('change:permissions','deny','all','عامل حق تغییر مجوزهای خود را ندارد')
) AS permission(permission_key, decision, scope, reason)
WHERE agent.slug IN ('world-observer','heritage-curator','environment-analyst','urban-planning-advisor')
ON CONFLICT (agent_id, permission_key, scope) DO NOTHING;

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.agents.catalog.published', 1, 'public', 'system',
 'world.agents.catalog.v0.10.0',
 '{"worldVersion":"0.10.0","agentBlueprints":4,"runtimeEnabled":false,"defaultDecision":"deny"}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('010_world_agent_catalog_permissions')
ON CONFLICT (version) DO NOTHING;
