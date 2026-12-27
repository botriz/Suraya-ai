-- Suraya World Core 0.14.0: self-service cryptographic identity revocation.
ALTER TABLE world_citizens ADD COLUMN IF NOT EXISTS identity_revoked_at TIMESTAMPTZ;

ALTER TABLE world_identity_challenges
  DROP CONSTRAINT IF EXISTS world_identity_challenges_purpose_check;
ALTER TABLE world_identity_challenges
  ADD CONSTRAINT world_identity_challenges_purpose_check
  CHECK (purpose IN ('register','contribution','profile','resolve','revoke','game-profile','game-activity','game-presence','game-session','contact-bind'));

INSERT INTO world_events(event_type, schema_version, visibility, actor_type, idempotency_key, payload)
VALUES (
 'world.identity.revocation.enabled', 1, 'public', 'system',
 'world.identity.revocation.v0.14.0',
 '{"worldVersion":"0.14.0","selfServiceRevocation":true,"revocationRequiresEd25519Proof":true,"reactivationByCitizen":false}'::jsonb
)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('014_world_identity_revocation')
ON CONFLICT (version) DO NOTHING;
