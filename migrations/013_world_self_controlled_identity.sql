-- Suraya World Core 0.13.0: self-controlled Ed25519 pseudonymous identities.
-- The server stores public keys only. Private keys remain in the citizen's local browser vault.

ALTER TABLE world_citizens ADD COLUMN IF NOT EXISTS public_key TEXT;
ALTER TABLE world_citizens ADD COLUMN IF NOT EXISTS key_fingerprint CHAR(64);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='world_citizens_key_identity_consistency'
      AND conrelid='world_citizens'::regclass
  ) THEN
    ALTER TABLE world_citizens
      ADD CONSTRAINT world_citizens_key_identity_consistency
      CHECK (
        (identity_model='self-controlled-key' AND public_key IS NOT NULL AND key_fingerprint IS NOT NULL)
        OR
        (identity_model<>'self-controlled-key' AND public_key IS NULL AND key_fingerprint IS NULL)
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS world_citizens_key_fingerprint_idx
  ON world_citizens(key_fingerprint)
  WHERE key_fingerprint IS NOT NULL;

CREATE TABLE IF NOT EXISTS world_identity_challenges (
  challenge_id UUID PRIMARY KEY,
  key_fingerprint CHAR(64) NOT NULL,
  challenge_hash CHAR(64) NOT NULL,
  purpose VARCHAR(20) NOT NULL
    CHECK (purpose IN ('register','contribution','profile')),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_identity_challenges_expiry_idx
  ON world_identity_challenges(expires_at);
CREATE INDEX IF NOT EXISTS world_identity_challenges_fingerprint_idx
  ON world_identity_challenges(key_fingerprint, purpose, created_at DESC);

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.identity.self-controlled-keys.published', 1, 'public', 'system',
 'world.identity.self-controlled-keys.v0.13.0',
 '{"worldVersion":"0.13.0","algorithm":"Ed25519","privateKeyStorage":"local-encrypted-vault","publicSelfRegistration":true,"realWorldIdentityVerification":false}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('013_world_self_controlled_identity')
ON CONFLICT (version) DO NOTHING;
