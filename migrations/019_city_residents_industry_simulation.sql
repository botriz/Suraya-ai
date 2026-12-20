-- Suraya World Core 0.22.0: centrally governed simulated residents and city-industry operations.
-- All facilities, residents and work orders are virtual simulation entities; no real facility is controlled.

CREATE TABLE IF NOT EXISTS world_city_facilities (
  facility_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  display_name VARCHAR(160) NOT NULL,
  facility_type VARCHAR(40) NOT NULL CHECK (facility_type IN ('municipal','manufacturing','logistics','energy','environment','research')),
  region_slug VARCHAR(100) NOT NULL REFERENCES world_regions(slug) ON DELETE RESTRICT,
  description TEXT NOT NULL,
  operating_state VARCHAR(20) NOT NULL DEFAULT 'prototype' CHECK (operating_state IN ('prototype','active','paused')),
  simulation_only BOOLEAN NOT NULL DEFAULT TRUE CHECK (simulation_only=TRUE),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_city_facilities_region_idx ON world_city_facilities(region_slug,facility_type);

CREATE TABLE IF NOT EXISTS world_city_residents (
  resident_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL,
  resident_role VARCHAR(48) NOT NULL,
  profession VARCHAR(80) NOT NULL,
  home_region_slug VARCHAR(100) NOT NULL REFERENCES world_regions(slug) ON DELETE RESTRICT,
  facility_id BIGINT REFERENCES world_city_facilities(facility_id) ON DELETE SET NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','off-duty')),
  behavior_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_city_residents_region_idx ON world_city_residents(home_region_slug,status);
CREATE INDEX IF NOT EXISTS world_city_residents_facility_idx ON world_city_residents(facility_id,status);

CREATE TABLE IF NOT EXISTS world_city_work_orders (
  work_order_id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(120) NOT NULL UNIQUE,
  facility_id BIGINT NOT NULL REFERENCES world_city_facilities(facility_id) ON DELETE RESTRICT,
  title VARCHAR(180) NOT NULL,
  task_type VARCHAR(48) NOT NULL,
  required_role VARCHAR(48) NOT NULL,
  priority SMALLINT NOT NULL DEFAULT 50 CHECK (priority BETWEEN 1 AND 100),
  status VARCHAR(16) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','blocked','cancelled')),
  progress SMALLINT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  assigned_resident_id BIGINT REFERENCES world_city_residents(resident_id) ON DELETE SET NULL,
  simulation_only BOOLEAN NOT NULL DEFAULT TRUE CHECK (simulation_only=TRUE),
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CHECK ((status='completed' AND progress=100 AND completed_at IS NOT NULL) OR status<>'completed')
);
CREATE INDEX IF NOT EXISTS world_city_work_orders_dispatch_idx ON world_city_work_orders(status,priority DESC,created_at);
CREATE INDEX IF NOT EXISTS world_city_work_orders_resident_idx ON world_city_work_orders(assigned_resident_id,status);

CREATE TABLE IF NOT EXISTS world_city_simulation_control (
  control_id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (control_id=1),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  autonomy_mode VARCHAR(24) NOT NULL DEFAULT 'simulation-only' CHECK (autonomy_mode='simulation-only'),
  tick_interval_seconds SMALLINT NOT NULL DEFAULT 60 CHECK (tick_interval_seconds BETWEEN 30 AND 300),
  max_dispatch_per_tick SMALLINT NOT NULL DEFAULT 4 CHECK (max_dispatch_per_tick BETWEEN 1 AND 12),
  last_tick_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO world_city_simulation_control(control_id,enabled,autonomy_mode,tick_interval_seconds,max_dispatch_per_tick)
VALUES (1,TRUE,'simulation-only',60,4)
ON CONFLICT(control_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS world_city_agent_events (
  event_id BIGSERIAL PRIMARY KEY,
  resident_id BIGINT REFERENCES world_city_residents(resident_id) ON DELETE SET NULL,
  work_order_id BIGINT REFERENCES world_city_work_orders(work_order_id) ON DELETE SET NULL,
  event_type VARCHAR(48) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_city_agent_events_time_idx ON world_city_agent_events(occurred_at DESC);

INSERT INTO world_city_facilities(slug,display_name,facility_type,region_slug,description,operating_state,metadata)
VALUES
 ('tabriz-municipal-operations','مرکز عملیات خدمات شهری تبریز','municipal','tabriz','مرکز مجازی هماهنگی نگهداری، پاکیزگی، فضای سبز و درخواست‌های خدماتی در شبیه‌سازی شهر.','active','{"virtualPrototype":true,"realFacility":false,"departments":["maintenance","cleanliness","green-space","dispatch"]}'),
 ('tabriz-smart-manufacturing-lab','کارخانهٔ هوشمند آزمایشی تبریز','manufacturing','tabriz','محیط صنعتی مجازی برای مدل‌سازی خط تولید، کنترل کیفیت، برنامه‌ریزی و نگهداری تجهیزات.','active','{"virtualPrototype":true,"realFacility":false,"productionIsSimulated":true}'),
 ('tabriz-logistics-hub','مرکز لجستیک و جابه‌جایی تبریز','logistics','tabriz','گره مجازی برنامه‌ریزی انبار، تحویل، مسیرهای حمل‌ونقل و هماهنگی بار.','active','{"virtualPrototype":true,"realFacility":false,"routesAreSimulated":true}'),
 ('tabriz-energy-environment-lab','مرکز انرژی و محیط‌زیست تبریز','environment','tabriz','آزمایشگاه مجازی پایش سناریوهای انرژی، پسماند و محیط‌زیست؛ بدون اتصال به حسگر واقعی.','active','{"virtualPrototype":true,"realFacility":false,"liveSensors":false}')
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_residents(slug,display_name,resident_role,profession,home_region_slug,facility_id,behavior_profile,metadata)
SELECT seed.slug,seed.name,seed.role,seed.profession,'tabriz',facility.facility_id,
       jsonb_build_object('decisionModel','bounded-rule-v1','workStyle',seed.work_style,'shift',seed.shift),
       jsonb_build_object('virtualResident',true,'humanIdentity',false,'externalAccess',false,'simulationVersion','0.22.0')
FROM (VALUES
 ('resident-municipal-dispatcher','آرمان','municipal-dispatcher','هماهنگ‌کننده خدمات شهری','municipal','dispatcher','day'),
 ('resident-city-maintenance','رها','maintenance-technician','تکنسین نگهداری شهر','municipal','maintenance','day'),
 ('resident-green-services','نیما','green-space-specialist','متخصص فضای سبز','municipal','environment','day'),
 ('resident-factory-operator','سارا','manufacturing-operator','اپراتور تولید هوشمند','manufacturing','operator','day'),
 ('resident-quality-engineer','کیان','quality-engineer','مهندس کنترل کیفیت','manufacturing','quality','day'),
 ('resident-factory-maintainer','یلدا','industrial-maintenance','تکنسین نگهداری صنعتی','manufacturing','maintenance','night'),
 ('resident-logistics-planner','مانی','logistics-planner','برنامه‌ریز لجستیک','logistics','planner','day'),
 ('resident-warehouse-coordinator','آوا','warehouse-coordinator','هماهنگ‌کننده انبار','logistics','coordinator','night'),
 ('resident-energy-analyst','باران','energy-analyst','تحلیل‌گر انرژی','environment','analyst','day'),
 ('resident-waste-specialist','هومن','waste-management','متخصص مدیریت پسماند','environment','environment','day'),
 ('resident-safety-inspector','دریا','safety-inspector','بازرس ایمنی','municipal','safety','day'),
 ('resident-data-steward','سام','world-data-steward','مسئول کیفیت داده‌های جهان','municipal','research','day')
) AS seed(slug,name,role,profession,facility,work_style,shift)
JOIN world_city_facilities facility ON facility.slug=CASE seed.facility
 WHEN 'municipal' THEN 'tabriz-municipal-operations'
 WHEN 'manufacturing' THEN 'tabriz-smart-manufacturing-lab'
 WHEN 'logistics' THEN 'tabriz-logistics-hub'
 ELSE 'tabriz-energy-environment-lab' END
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_work_orders(slug,facility_id,title,task_type,required_role,priority)
SELECT seed.slug,facility.facility_id,seed.title,seed.task_type,seed.role,seed.priority
FROM (VALUES
 ('city-maintenance-cycle','tabriz-municipal-operations','بررسی و برنامه‌ریزی نگهداری معابر مجازی','maintenance','maintenance-technician',90),
 ('city-green-space-cycle','tabriz-municipal-operations','برنامه‌ریزی رسیدگی به فضای سبز شبیه‌سازی‌شده','green-space','green-space-specialist',70),
 ('city-service-dispatch','tabriz-municipal-operations','هماهنگی درخواست‌های نمونه خدمات شهری','dispatch','municipal-dispatcher',80),
 ('factory-production-plan','tabriz-smart-manufacturing-lab','تنظیم برنامهٔ تولید آزمایشی','production-planning','manufacturing-operator',90),
 ('factory-quality-check','tabriz-smart-manufacturing-lab','کنترل کیفیت خروجی شبیه‌سازی‌شده','quality-control','quality-engineer',85),
 ('factory-maintenance-plan','tabriz-smart-manufacturing-lab','بررسی نگهداری پیشگیرانهٔ تجهیزات مجازی','industrial-maintenance','industrial-maintenance',75),
 ('logistics-route-plan','tabriz-logistics-hub','برنامه‌ریزی مسیرهای حمل‌ونقل مجازی','route-planning','logistics-planner',80),
 ('logistics-inventory-review','tabriz-logistics-hub','بازبینی موجودی انبار آزمایشی','inventory','warehouse-coordinator',65),
 ('energy-efficiency-study','tabriz-energy-environment-lab','تحلیل سناریوی بهره‌وری انرژی','energy-analysis','energy-analyst',75),
 ('waste-flow-plan','tabriz-energy-environment-lab','طراحی چرخهٔ مدیریت پسماند مجازی','waste-planning','waste-management',70),
 ('city-safety-review','tabriz-municipal-operations','بازبینی ایمنی محیط شبیه‌سازی‌شده','safety-review','safety-inspector',85),
 ('world-data-audit','tabriz-municipal-operations','بازبینی کامل بودن داده‌های جهان تبریز','data-quality','world-data-steward',60)
) AS seed(slug,facility_slug,title,task_type,role,priority)
JOIN world_city_facilities facility ON facility.slug=seed.facility_slug
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_agent_events(event_type,payload)
SELECT 'resident.created',jsonb_build_object('resident',slug,'virtualResident',true)
FROM world_city_residents
WHERE slug LIKE 'resident-%'
AND NOT EXISTS (SELECT 1 FROM world_city_agent_events event WHERE event.event_type='resident.created' AND event.payload->>'resident'=world_city_residents.slug);

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.city.simulated-residents.enabled',1,'public','system','world.city.simulated-residents.v0.22.0',
 '{"worldVersion":"0.22.0","residentCount":12,"facilityCount":4,"seededWorkOrders":12,"runtimeMode":"bounded-rule-simulation","realWorldControl":false,"externalActions":false}'::jsonb)
ON CONFLICT(idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version) VALUES ('019_city_residents_industry_simulation')
ON CONFLICT(version) DO NOTHING;
