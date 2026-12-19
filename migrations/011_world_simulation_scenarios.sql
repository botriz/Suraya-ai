-- Suraya World Core 0.11.0: simulation scenario templates.
-- These are design-time scenario definitions only. No runs, live feeds, or external effects are enabled.

CREATE TABLE IF NOT EXISTS world_scenarios (
  scenario_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  display_name VARCHAR(180) NOT NULL,
  domain VARCHAR(60) NOT NULL,
  scenario_type VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  simulation_status VARCHAR(24) NOT NULL DEFAULT 'design-only'
    CHECK (simulation_status IN ('design-only','ready','running','paused','completed')),
  data_requirement VARCHAR(32) NOT NULL DEFAULT 'curated-reference'
    CHECK (data_requirement IN ('curated-reference','approved-public-data','live-data')),
  requires_live_data BOOLEAN NOT NULL DEFAULT TRUE,
  requires_human_approval BOOLEAN NOT NULL DEFAULT TRUE,
  external_effects_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  model_profile VARCHAR(80) NOT NULL DEFAULT 'not-configured',
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS world_scenarios_public_order_idx
  ON world_scenarios(is_public, sort_order, slug);

INSERT INTO world_scenarios(
  slug, display_name, domain, scenario_type, description,
  simulation_status, data_requirement, requires_live_data,
  requires_human_approval, external_effects_enabled, model_profile,
  is_public, sort_order, metadata
)
VALUES
 (
  'urban-mobility-flow','جریان جابه‌جایی شهری','transport','mobility-flow',
  'چارچوب بررسی جریان رفت‌وآمد، دسترسی محله‌ها و سناریوهای حمل‌ونقل؛ دادهٔ ترافیک زنده متصل نیست.',
  'design-only','approved-public-data',TRUE,TRUE,FALSE,'not-configured',TRUE,10,
  '{"liveTraffic":false,"networkGeometryRequired":true,"outputType":"advisory"}'
 ),
 (
  'urban-heat-island','جزیرهٔ حرارتی شهری','environment','urban-climate',
  'مدل مفهومی بررسی گرمای شهری، پوشش سبز و سایه؛ دادهٔ دما و سنجش‌ازدور زنده متصل نیست.',
  'design-only','approved-public-data',TRUE,TRUE,FALSE,'not-configured',TRUE,20,
  '{"liveWeather":false,"sensorData":false,"outputType":"advisory"}'
 ),
 (
  'water-demand-stress','تنش تقاضای آب','water','resource-stress',
  'چارچوب تحلیل سناریوهای مصرف و تاب‌آوری آب؛ هیچ دادهٔ شبکه یا مصرف‌کنندهٔ واقعی متصل نیست.',
  'design-only','approved-public-data',TRUE,TRUE,FALSE,'not-configured',TRUE,30,
  '{"liveWaterNetwork":false,"criticalInfrastructureControl":false,"outputType":"advisory"}'
 ),
 (
  'energy-demand-balance','توازن تقاضای انرژی','energy','energy-balance',
  'سناریوی تحلیلی تقاضا و تاب‌آوری انرژی؛ فاقد دادهٔ شبکهٔ برق یا کنترل تجهیزات واقعی.',
  'design-only','approved-public-data',TRUE,TRUE,FALSE,'not-configured',TRUE,40,
  '{"liveGridData":false,"criticalInfrastructureControl":false,"outputType":"advisory"}'
 ),
 (
  'emergency-readiness','آمادگی مدیریت بحران','safety','preparedness',
  'تمرین رومیزی برای ارزیابی آمادگی، مسیرهای امداد و پوشش خدمات؛ هیچ هشدار یا اعزام واقعی انجام نمی‌شود.',
  'design-only','curated-reference',FALSE,TRUE,FALSE,'not-configured',TRUE,50,
  '{"dispatchEnabled":false,"publicAlertsEnabled":false,"outputType":"tabletop-exercise"}'
 ),
 (
  'heritage-visitor-flow','جریان بازدید میراث فرهنگی','culture','visitor-flow',
  'چارچوب بررسی ظرفیت بازدید و مسیرهای دسترسی به میراث؛ شمارشگر بازدیدکننده یا دادهٔ جمعیتی زنده متصل نیست.',
  'design-only','approved-public-data',TRUE,TRUE,FALSE,'not-configured',TRUE,60,
  '{"liveVisitorCounts":false,"personalTracking":false,"outputType":"advisory"}'
 )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.scenarios.catalog.published', 1, 'public', 'system',
 'world.scenarios.catalog.v0.11.0',
 '{"worldVersion":"0.11.0","scenarioTemplates":6,"runsEnabled":false,"externalEffects":false}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('011_world_simulation_scenarios')
ON CONFLICT (version) DO NOTHING;
