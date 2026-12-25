CREATE TABLE IF NOT EXISTS world_owner_credentials (
  singleton_id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (singleton_id=1),
  token_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS world_owner_recovery_challenges (
  challenge_id UUID PRIMARY KEY,
  channel VARCHAR(8) NOT NULL CHECK (channel IN ('email','phone')),
  destination_hash CHAR(64) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  verified_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  reset_ticket_hash CHAR(64),
  reset_expires_at TIMESTAMPTZ,
  reset_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_owner_recovery_recent_idx
  ON world_owner_recovery_challenges(channel,created_at DESC);
CREATE INDEX IF NOT EXISTS world_owner_recovery_expiry_idx
  ON world_owner_recovery_challenges(expires_at);

CREATE TABLE IF NOT EXISTS world_owner_security_events (
  event_id BIGSERIAL PRIMARY KEY,
  event_type VARCHAR(64) NOT NULL,
  channel VARCHAR(8),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_owner_security_events_created_idx
  ON world_owner_security_events(created_at DESC);

INSERT INTO world_schema_migrations(version)
VALUES ('033_owner_key_recovery')
ON CONFLICT (version) DO NOTHING;
