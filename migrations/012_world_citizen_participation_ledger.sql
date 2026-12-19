-- Suraya World Core 0.12.0: privacy-minimizing citizen participation and verified contribution ledger.
-- This is NOT a financial ledger, identity verification service, or public self-registration system.

CREATE TABLE IF NOT EXISTS world_citizens (
  citizen_id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL UNIQUE,
  public_alias VARCHAR(40) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  account_status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active','suspended')),
  identity_model VARCHAR(24) NOT NULL DEFAULT 'operator-created-pseudonym'
    CHECK (identity_model IN ('operator-created-pseudonym','self-controlled-key','verified-credential')),
  public_profile BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS world_citizens_public_alias_ci_idx
  ON world_citizens (LOWER(public_alias));
CREATE INDEX IF NOT EXISTS world_citizens_status_idx
  ON world_citizens (account_status, public_profile);

CREATE TABLE IF NOT EXISTS world_contributions (
  contribution_id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL UNIQUE,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  contribution_type VARCHAR(40) NOT NULL
    CHECK (contribution_type IN ('mapping','heritage','environment','accessibility','translation','research','community-care','software','education','other')),
  title VARCHAR(140) NOT NULL,
  summary TEXT NOT NULL,
  evidence_url TEXT,
  source_slug VARCHAR(100),
  review_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending','verified','rejected','needs_revision')),
  reputation_points INTEGER NOT NULL DEFAULT 0
    CHECK (reputation_points BETWEEN 0 AND 1000),
  public_visibility BOOLEAN NOT NULL DEFAULT FALSE,
  reviewer_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (review_status='verified' OR reputation_points=0),
  CHECK (evidence_url IS NULL OR evidence_url ~ '^https://')
);

CREATE INDEX IF NOT EXISTS world_contributions_public_feed_idx
  ON world_contributions (review_status, public_visibility, created_at DESC);
CREATE INDEX IF NOT EXISTS world_contributions_citizen_idx
  ON world_contributions (citizen_id, created_at DESC);
CREATE INDEX IF NOT EXISTS world_contributions_type_idx
  ON world_contributions (contribution_type, review_status);

CREATE TABLE IF NOT EXISTS world_participation_chain (
  chain_id SMALLINT PRIMARY KEY CHECK (chain_id=1),
  last_event_id BIGINT,
  last_event_hash CHAR(64) NOT NULL DEFAULT REPEAT('0',64),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO world_participation_chain(chain_id)
VALUES (1)
ON CONFLICT (chain_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS world_participation_events (
  event_id BIGSERIAL PRIMARY KEY,
  event_type VARCHAR(60) NOT NULL,
  actor_type VARCHAR(24) NOT NULL DEFAULT 'operator',
  actor_ref VARCHAR(100),
  citizen_id BIGINT REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  contribution_id BIGINT REFERENCES world_contributions(contribution_id) ON DELETE RESTRICT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  canonical_payload TEXT NOT NULL,
  previous_hash CHAR(64) NOT NULL,
  event_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_participation_events_time_idx
  ON world_participation_events(created_at DESC);

CREATE OR REPLACE FUNCTION prevent_world_participation_event_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'world participation events are append-only';
END;
$$;

DROP TRIGGER IF EXISTS world_participation_events_no_update ON world_participation_events;
CREATE TRIGGER world_participation_events_no_update
BEFORE UPDATE OR DELETE ON world_participation_events
FOR EACH ROW EXECUTE FUNCTION prevent_world_participation_event_mutation();

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.participation.ledger.published', 1, 'public', 'system',
 'world.participation.ledger.v0.12.0',
 '{"worldVersion":"0.12.0","identityModel":"operator-created-pseudonym","financialValue":false,"publicSelfRegistration":false,"appendOnlyAudit":true}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('012_world_citizen_participation_ledger')
ON CONFLICT (version) DO NOTHING;
