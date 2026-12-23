-- Suraya account foundation v1: verified contact channels linked to pseudonymous citizen identities.
-- This does not replace the citizen's self-controlled Ed25519 key or make email/phone a legal identity.
ALTER TABLE world_identity_challenges DROP CONSTRAINT IF EXISTS world_identity_challenges_purpose_check;
ALTER TABLE world_identity_challenges ADD CONSTRAINT world_identity_challenges_purpose_check
  CHECK (purpose IN ('register','contribution','profile','resolve','revoke','game-profile','game-activity','game-presence','game-session','contact-bind'));

CREATE TABLE IF NOT EXISTS world_citizen_contacts (
  contact_id BIGSERIAL PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  contact_type VARCHAR(12) NOT NULL CHECK (contact_type IN ('email','phone')),
  contact_value VARCHAR(254) NOT NULL,
  normalized_value VARCHAR(254) NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(citizen_id,contact_type,normalized_value),
  UNIQUE(contact_type,normalized_value)
);
CREATE INDEX IF NOT EXISTS world_citizen_contacts_citizen_idx
  ON world_citizen_contacts(citizen_id,contact_type,verified_at DESC);

CREATE TABLE IF NOT EXISTS world_contact_verification_challenges (
  challenge_id UUID PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  contact_type VARCHAR(12) NOT NULL CHECK (contact_type IN ('email','phone')),
  contact_value VARCHAR(254) NOT NULL,
  normalized_value VARCHAR(254) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_contact_verification_pending_idx
  ON world_contact_verification_challenges(citizen_id,created_at DESC)
  WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS world_contact_verification_expiry_idx
  ON world_contact_verification_challenges(expires_at);

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.accounts.verified-contact-foundation.enabled',1,'public','system',
 'world.accounts.verified-contact-foundation.v1',
 '{"emailVerification":true,"phoneVerificationAdapter":true,"citizenKeyRemainsPrimary":true,"legalIdentityProof":false,"financialValue":false}'::jsonb)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('028_world_verified_contact_accounts')
ON CONFLICT (version) DO NOTHING;
