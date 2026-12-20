-- Suraya World Core 0.28.0: cryptographic useful-work and material provenance foundation.
CREATE TABLE IF NOT EXISTS world_material_definitions (
  material_code VARCHAR(40) PRIMARY KEY,
  display_name VARCHAR(80) NOT NULL,
  material_family VARCHAR(60) NOT NULL,
  specification JSONB NOT NULL CHECK (jsonb_typeof(specification)='object'),
  specification_hash CHAR(64) NOT NULL CHECK (specification_hash ~ '^[a-f0-9]{64}$'),
  algorithm_version VARCHAR(80) NOT NULL,
  lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active','deprecated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS world_resource_sites (
  site_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_code VARCHAR(40) NOT NULL REFERENCES world_material_definitions(material_code),
  region_slug VARCHAR(120),
  site_kind VARCHAR(40) NOT NULL CHECK (site_kind IN ('deposit','synthetic-lab','recycling-center')),
  initial_units NUMERIC(20,4) NOT NULL CHECK (initial_units > 0),
  remaining_units NUMERIC(20,4) NOT NULL CHECK (remaining_units >= 0 AND remaining_units <= initial_units),
  quality_grade NUMERIC(6,3) NOT NULL CHECK (quality_grade BETWEEN 0 AND 100),
  discovery_status VARCHAR(20) NOT NULL DEFAULT 'hidden' CHECK (discovery_status IN ('hidden','discovered','depleted','suspended')),
  provenance JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_resource_sites_region_idx ON world_resource_sites(region_slug, resource_code);

CREATE TABLE IF NOT EXISTS world_useful_work_receipts (
  receipt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  public_receipt_id VARCHAR(100) NOT NULL UNIQUE,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  work_type VARCHAR(30) NOT NULL CHECK (work_type IN ('survey','extraction','refining','manufacturing','research')),
  subject_ref VARCHAR(120),
  quantity NUMERIC(20,4) NOT NULL CHECK (quantity > 0),
  quality_score SMALLINT NOT NULL CHECK (quality_score BETWEEN 1 AND 5),
  evidence_hash CHAR(64) NOT NULL CHECK (evidence_hash ~ '^[a-f0-9]{64}$'),
  proposed_units NUMERIC(20,2) NOT NULL CHECK (proposed_units >= 0),
  verified_units NUMERIC(20,2) CHECK (verified_units IS NULL OR verified_units >= 0),
  review_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','verified','rejected')),
  previous_hash CHAR(64) NOT NULL CHECK (previous_hash ~ '^[a-f0-9]{64}$'),
  receipt_hash CHAR(64) NOT NULL UNIQUE CHECK (receipt_hash ~ '^[a-f0-9]{64}$'),
  idempotency_key VARCHAR(120) NOT NULL UNIQUE,
  reviewer_ref VARCHAR(100),
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  CHECK ((review_status='verified' AND verified_units IS NOT NULL AND reviewer_ref IS NOT NULL) OR review_status<>'verified')
);
CREATE INDEX IF NOT EXISTS world_useful_work_pending_idx ON world_useful_work_receipts(created_at) WHERE review_status='pending';
CREATE INDEX IF NOT EXISTS world_useful_work_citizen_idx ON world_useful_work_receipts(citizen_id, created_at DESC);

CREATE TABLE IF NOT EXISTS world_useful_work_chain (
  chain_id SMALLINT PRIMARY KEY CHECK (chain_id=1),
  last_receipt_hash CHAR(64) NOT NULL CHECK (last_receipt_hash ~ '^[a-f0-9]{64}$'),
  sequence_number BIGINT NOT NULL DEFAULT 0 CHECK (sequence_number >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO world_useful_work_chain(chain_id,last_receipt_hash,sequence_number)
VALUES (1, repeat('0',64), 0) ON CONFLICT (chain_id) DO NOTHING;

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.economy.useful-work-protocol.enabled',1,'public','system','world.economy.useful-work.v1',
 '{"worldVersion":"0.28.0","protocol":"suraya-proof-of-useful-work-v1","automaticIssuance":false,"financialValue":false}'::jsonb)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('024_world_useful_work_resource_protocol')
ON CONFLICT (version) DO NOTHING;
