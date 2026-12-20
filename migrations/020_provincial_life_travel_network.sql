-- Suraya World Core 0.23.0: persistent provincial journeys, regional presence and county service residents.
-- The transit graph is an explicitly virtual hub network, not a road map or measured travel data.

ALTER TABLE world_game_presence
  ADD COLUMN IF NOT EXISTS region_slug VARCHAR(100) REFERENCES world_regions(slug) ON DELETE SET NULL;
UPDATE world_game_presence SET region_slug='tabriz' WHERE region_slug IS NULL;
ALTER TABLE world_game_presence ALTER COLUMN region_slug SET DEFAULT 'tabriz';
CREATE INDEX IF NOT EXISTS world_game_presence_region_seen_idx
  ON world_game_presence(region_slug,last_seen_at DESC);

ALTER TABLE world_game_chat
  ADD COLUMN IF NOT EXISTS region_slug VARCHAR(100) REFERENCES world_regions(slug) ON DELETE SET NULL;
UPDATE world_game_chat SET region_slug='tabriz' WHERE region_slug IS NULL;
ALTER TABLE world_game_chat ALTER COLUMN region_slug SET DEFAULT 'tabriz';
CREATE INDEX IF NOT EXISTS world_game_chat_region_created_idx
  ON world_game_chat(region_slug,created_at DESC);

ALTER TABLE world_city_residents
  ADD COLUMN IF NOT EXISTS capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS daily_schedule JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS world_game_travel_state (
  citizen_id BIGINT PRIMARY KEY REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  current_region_slug VARCHAR(100) NOT NULL REFERENCES world_regions(slug) ON DELETE RESTRICT,
  local_x NUMERIC(7,2) NOT NULL DEFAULT 0 CHECK(local_x BETWEEN -120 AND 120),
  local_z NUMERIC(7,2) NOT NULL DEFAULT 12 CHECK(local_z BETWEEN -120 AND 120),
  heading NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK(heading BETWEEN -6.284 AND 6.284),
  travel_count INTEGER NOT NULL DEFAULT 0 CHECK(travel_count>=0),
  last_travel_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_travel_region_idx ON world_game_travel_state(current_region_slug,updated_at DESC);

CREATE TABLE IF NOT EXISTS world_game_travel_routes (
  route_id BIGSERIAL PRIMARY KEY,
  origin_region_slug VARCHAR(100) NOT NULL REFERENCES world_regions(slug) ON DELETE CASCADE,
  destination_region_slug VARCHAR(100) NOT NULL REFERENCES world_regions(slug) ON DELETE CASCADE,
  route_mode VARCHAR(32) NOT NULL DEFAULT 'virtual-transit',
  route_type VARCHAR(40) NOT NULL DEFAULT 'virtual-hub-network',
  distance_km NUMERIC(9,2),
  estimated_minutes INTEGER,
  geometry JSONB,
  source_status VARCHAR(40) NOT NULL DEFAULT 'virtual-connection-only',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(origin_region_slug,destination_region_slug),
  CHECK(origin_region_slug<>destination_region_slug),
  CHECK(distance_km IS NULL OR distance_km>0),
  CHECK(estimated_minutes IS NULL OR estimated_minutes>0)
);
CREATE TABLE IF NOT EXISTS world_game_travel_events (
  travel_event_id BIGSERIAL PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  from_region_slug VARCHAR(100) NOT NULL REFERENCES world_regions(slug) ON DELETE RESTRICT,
  to_region_slug VARCHAR(100) NOT NULL REFERENCES world_regions(slug) ON DELETE RESTRICT,
  route_mode VARCHAR(32) NOT NULL DEFAULT 'virtual-transit',
  route_path JSONB NOT NULL DEFAULT '[]'::jsonb,
  route_type VARCHAR(40) NOT NULL DEFAULT 'virtual-hub-network',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK(from_region_slug<>to_region_slug)
);
CREATE INDEX IF NOT EXISTS world_game_travel_events_citizen_idx
  ON world_game_travel_events(citizen_id,created_at DESC);

-- The 23 published county-seat city nodes are connected through a virtual Tabriz hub.
-- No road geometry, real-world distance or travel time is inferred.
INSERT INTO world_game_travel_routes(origin_region_slug,destination_region_slug,metadata)
SELECT 'tabriz',city.slug,jsonb_build_object('network','east-azerbaijan-virtual-hub-v1','geospatialAccuracy','not-a-map','physicalRoadData',false)
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
WHERE province.slug='east-azerbaijan' AND city.region_type='city' AND city.slug<>'tabriz'
ON CONFLICT(origin_region_slug,destination_region_slug) DO NOTHING;
INSERT INTO world_game_travel_routes(origin_region_slug,destination_region_slug,metadata)
SELECT destination_region_slug,origin_region_slug,metadata
FROM world_game_travel_routes WHERE origin_region_slug='tabriz'
ON CONFLICT(origin_region_slug,destination_region_slug) DO NOTHING;

-- One virtual public-service hub in each county seat.
INSERT INTO world_city_facilities(slug,display_name,facility_type,region_slug,description,operating_state,metadata)
SELECT 'province-service-hub-'||city.slug,
       'مرکز خدمات مجازی · '||city.display_name,
       'municipal',city.slug,
       'مرکز شبیه‌سازی هماهنگی خدمات عمومی، نگهداری، اطلاعات محلی و درخواست‌های شهروندی.',
       'active',
       jsonb_build_object('simulationOnly',true,'virtualMunicipalServiceHub',true,'realAgency',false,
         'countySlug',county.slug,'provinceSlug',province.slug,'networkVersion','0.23.0')
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO UPDATE SET
 display_name=EXCLUDED.display_name,description=EXCLUDED.description,
 operating_state='active',metadata=world_city_facilities.metadata||EXCLUDED.metadata,updated_at=NOW();

-- Every county seat also gets a virtual factory and a logistics hub.
INSERT INTO world_city_facilities(slug,display_name,facility_type,region_slug,description,operating_state,metadata)
SELECT 'regional-factory-'||city.slug,'کارخانهٔ هوشمند شبیه‌سازی‌شده · '||city.display_name,
       'manufacturing',city.slug,'محیط تولید مجازی برای برنامه‌ریزی خطوط تولید، کنترل کیفیت و مدیریت چرخه ساخت.',
       'active',jsonb_build_object('simulationOnly',true,'virtualFactory',true,'realFacility',false,
         'countySlug',county.slug,'provinceSlug',province.slug,'productionData','synthetic-simulation-only')
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO UPDATE SET display_name=EXCLUDED.display_name,description=EXCLUDED.description,
 operating_state='active',metadata=world_city_facilities.metadata||EXCLUDED.metadata,updated_at=NOW();

INSERT INTO world_city_facilities(slug,display_name,facility_type,region_slug,description,operating_state,metadata)
SELECT 'regional-logistics-'||city.slug,'مرکز لجستیک مجازی · '||city.display_name,
       'logistics',city.slug,'مرکز شبیه‌سازی انبارداری، برنامه‌ریزی توزیع، گردش موجودی و هماهنگی زنجیره تأمین.',
       'active',jsonb_build_object('simulationOnly',true,'virtualLogisticsHub',true,'realFacility',false,
         'countySlug',county.slug,'provinceSlug',province.slug,'routesAreSimulated',true)
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO UPDATE SET display_name=EXCLUDED.display_name,description=EXCLUDED.description,
 operating_state='active',metadata=world_city_facilities.metadata||EXCLUDED.metadata,updated_at=NOW();

-- Two bounded virtual service residents for each county seat.
INSERT INTO world_city_residents(slug,display_name,resident_role,profession,home_region_slug,facility_id,
 behavior_profile,metadata,capabilities,daily_schedule)
SELECT 'county-coordinator-'||city.slug,
       city.display_name||' · هماهنگ‌کننده',
       'county-service-coordinator','هماهنگ‌کننده خدمات منطقه‌ای',city.slug,facility.facility_id,
       jsonb_build_object('decisionModel','bounded-rule-v2','workStyle','service-triage','shift','day',
         'autonomy','task-scoped','centralApprovalRequired',true),
       jsonb_build_object('virtualResident',true,'humanIdentity',false,'externalAccess',false,
         'simulationVersion','0.23.0','countySlug',county.slug),
       '["service-triage","request-routing","local-information","reporting"]'::jsonb,
       '{"day":{"start":"07:00","end":"15:00","timezone":"Asia/Tehran"},"rest":"15:00-07:00"}'::jsonb
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='province-service-hub-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_residents(slug,display_name,resident_role,profession,home_region_slug,facility_id,
 behavior_profile,metadata,capabilities,daily_schedule)
SELECT 'regional-maintainer-'||city.slug,
       city.display_name||' · کارشناس نگهداری',
       'regional-maintenance-agent','کارشناس نگهداری و محیط شهری',city.slug,facility.facility_id,
       jsonb_build_object('decisionModel','bounded-rule-v2','workStyle','maintenance-rounds','shift','day',
         'autonomy','task-scoped','centralApprovalRequired',true),
       jsonb_build_object('virtualResident',true,'humanIdentity',false,'externalAccess',false,
         'simulationVersion','0.23.0','countySlug',county.slug),
       '["asset-inspection","maintenance-planning","environment-check","safety-reporting"]'::jsonb,
       '{"day":{"start":"08:00","end":"16:00","timezone":"Asia/Tehran"},"rest":"16:00-08:00"}'::jsonb
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='province-service-hub-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;


-- Specialized virtual production and logistics staff, two roles per facility.
INSERT INTO world_city_residents(slug,display_name,resident_role,profession,home_region_slug,facility_id,behavior_profile,metadata,capabilities,daily_schedule)
SELECT 'factory-operator-'||city.slug,city.display_name||' · اپراتور تولید',
 'regional-production-operator','اپراتور خط تولید مجازی',city.slug,facility.facility_id,
 jsonb_build_object('decisionModel','bounded-rule-v2','workStyle','production-control','autonomy','task-scoped','centralApprovalRequired',true),
 jsonb_build_object('virtualResident',true,'humanIdentity',false,'externalAccess',false,'simulationVersion','0.23.0','countySlug',county.slug),
 '["production-planning","batch-simulation","material-flow","shift-reporting"]'::jsonb,
 '{"day":{"start":"07:00","end":"15:00","timezone":"Asia/Tehran"},"rest":"15:00-07:00"}'::jsonb
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-factory-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_residents(slug,display_name,resident_role,profession,home_region_slug,facility_id,behavior_profile,metadata,capabilities,daily_schedule)
SELECT 'factory-quality-'||city.slug,city.display_name||' · بازرس کیفیت',
 'regional-quality-controller','بازرس کنترل کیفیت مجازی',city.slug,facility.facility_id,
 jsonb_build_object('decisionModel','bounded-rule-v2','workStyle','quality-review','autonomy','task-scoped','centralApprovalRequired',true),
 jsonb_build_object('virtualResident',true,'humanIdentity',false,'externalAccess',false,'simulationVersion','0.23.0','countySlug',county.slug),
 '["quality-control","batch-review","defect-classification","quality-reporting"]'::jsonb,
 '{"day":{"start":"08:00","end":"16:00","timezone":"Asia/Tehran"},"rest":"16:00-08:00"}'::jsonb
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-factory-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_residents(slug,display_name,resident_role,profession,home_region_slug,facility_id,behavior_profile,metadata,capabilities,daily_schedule)
SELECT 'logistics-planner-'||city.slug,city.display_name||' · برنامه‌ریز لجستیک',
 'regional-logistics-planner','برنامه‌ریز زنجیره تأمین مجازی',city.slug,facility.facility_id,
 jsonb_build_object('decisionModel','bounded-rule-v2','workStyle','distribution-planning','autonomy','task-scoped','centralApprovalRequired',true),
 jsonb_build_object('virtualResident',true,'humanIdentity',false,'externalAccess',false,'simulationVersion','0.23.0','countySlug',county.slug),
 '["distribution-planning","route-simulation","dispatch-coordination","delivery-reporting"]'::jsonb,
 '{"day":{"start":"07:00","end":"15:00","timezone":"Asia/Tehran"},"rest":"15:00-07:00"}'::jsonb
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-logistics-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_residents(slug,display_name,resident_role,profession,home_region_slug,facility_id,behavior_profile,metadata,capabilities,daily_schedule)
SELECT 'warehouse-coordinator-'||city.slug,city.display_name||' · هماهنگ‌کننده انبار',
 'regional-warehouse-coordinator','هماهنگ‌کننده انبار مجازی',city.slug,facility.facility_id,
 jsonb_build_object('decisionModel','bounded-rule-v2','workStyle','inventory-control','autonomy','task-scoped','centralApprovalRequired',true),
 jsonb_build_object('virtualResident',true,'humanIdentity',false,'externalAccess',false,'simulationVersion','0.23.0','countySlug',county.slug),
 '["inventory-control","stock-audit","order-staging","warehouse-reporting"]'::jsonb,
 '{"day":{"start":"08:00","end":"16:00","timezone":"Asia/Tehran"},"rest":"16:00-08:00"}'::jsonb
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-logistics-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_work_orders(slug,facility_id,title,task_type,required_role,priority)
SELECT 'factory-production-cycle-'||city.slug,facility.facility_id,'برنامه‌ریزی چرخهٔ تولید مجازی · '||city.display_name,
 'production-planning','regional-production-operator',80
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-factory-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_work_orders(slug,facility_id,title,task_type,required_role,priority)
SELECT 'factory-quality-cycle-'||city.slug,facility.facility_id,'بازبینی کیفیت و گزارش تولید · '||city.display_name,
 'quality-control','regional-quality-controller',75
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-factory-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_work_orders(slug,facility_id,title,task_type,required_role,priority)
SELECT 'logistics-distribution-cycle-'||city.slug,facility.facility_id,'برنامه‌ریزی توزیع مجازی · '||city.display_name,
 'distribution-planning','regional-logistics-planner',75
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-logistics-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_work_orders(slug,facility_id,title,task_type,required_role,priority)
SELECT 'logistics-inventory-cycle-'||city.slug,facility.facility_id,'بازبینی موجودی و آماده‌سازی سفارش · '||city.display_name,
 'inventory-audit','regional-warehouse-coordinator',65
FROM world_regions city JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='regional-logistics-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_work_orders(slug,facility_id,title,task_type,required_role,priority)
SELECT 'county-service-review-'||city.slug,facility.facility_id,
       'بررسی و دسته‌بندی درخواست‌های مجازی · '||city.display_name,
       'service-triage','county-service-coordinator',70
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='province-service-hub-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_work_orders(slug,facility_id,title,task_type,required_role,priority)
SELECT 'county-maintenance-round-'||city.slug,facility.facility_id,
       'بازرسی دوره‌ای دارایی‌های مجازی · '||city.display_name,
       'maintenance-round','regional-maintenance-agent',60
FROM world_regions city
JOIN world_regions county ON county.region_id=city.parent_region_id
JOIN world_regions province ON province.region_id=county.parent_region_id
JOIN world_city_facilities facility ON facility.slug='province-service-hub-'||city.slug
WHERE province.slug='east-azerbaijan' AND city.region_type='city'
ON CONFLICT(slug) DO NOTHING;

INSERT INTO world_city_agent_events(event_type,payload)
SELECT 'world.province.virtual-service-network.enabled',
 jsonb_build_object('worldVersion','0.23.0','province','east-azerbaijan',
   'countySeatHubs',23,'virtualResidents',138,'virtualFactories',23,'virtualLogisticsHubs',23,'virtualTravelNetwork',true,
   'physicalRoadGeometry',false,'realMunicipalControl',false)
WHERE NOT EXISTS (SELECT 1 FROM world_city_agent_events WHERE event_type='world.province.virtual-service-network.enabled'
  AND payload->>'worldVersion'='0.23.0');

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES('world.province.life-network.enabled',1,'public','system','world.province.life-network.v0.23.0',
 '{"worldVersion":"0.23.0","countySeatHubs":23,"virtualResidents":138,"virtualFactories":23,"virtualLogisticsHubs":23,"virtualTravelNetwork":true,"physicalRoadGeometry":false,"realMunicipalControl":false}'::jsonb)
ON CONFLICT(idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES('020_provincial_life_travel_network')
ON CONFLICT(version) DO NOTHING;
