-- World Core 0.36.0: Shahpar central AI governs virtual game progression.
ALTER TABLE world_game_activities DROP CONSTRAINT IF EXISTS world_game_activities_verification_mode_check;
ALTER TABLE world_game_activities ADD CONSTRAINT world_game_activities_verification_mode_check
  CHECK (verification_mode IN ('human-review','shahpar-ai'));
UPDATE world_game_activities SET verification_mode='shahpar-ai',updated_at=NOW() WHERE is_active=TRUE;

ALTER TABLE world_game_activity_claims
  ADD COLUMN IF NOT EXISTS review_engine VARCHAR(40),
  ADD COLUMN IF NOT EXISTS review_policy_version VARCHAR(80),
  ADD COLUMN IF NOT EXISTS review_confidence NUMERIC(4,3),
  ADD COLUMN IF NOT EXISTS review_score NUMERIC(4,3),
  ADD COLUMN IF NOT EXISTS review_reason TEXT,
  ADD COLUMN IF NOT EXISTS evidence_hash CHAR(64),
  ADD COLUMN IF NOT EXISTS review_model VARCHAR(100),\n  ADD COLUMN IF NOT EXISTS review_attempts INTEGER NOT NULL DEFAULT 0,\n  ADD COLUMN IF NOT EXISTS review_next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),\n  ADD COLUMN IF NOT EXISTS review_error_code VARCHAR(80);

DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='world_game_claim_review_confidence_range' AND conrelid='world_game_activity_claims'::regclass) THEN
    ALTER TABLE world_game_activity_claims ADD CONSTRAINT world_game_claim_review_confidence_range
      CHECK (review_confidence IS NULL OR review_confidence BETWEEN 0 AND 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='world_game_claim_review_score_range' AND conrelid='world_game_activity_claims'::regclass) THEN
    ALTER TABLE world_game_activity_claims ADD CONSTRAINT world_game_claim_review_score_range
      CHECK (review_score IS NULL OR review_score BETWEEN 0 AND 1);
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS world_game_ai_review_events (
  review_event_id BIGSERIAL PRIMARY KEY,
  claim_id UUID NOT NULL REFERENCES world_game_activity_claims(claim_id) ON DELETE RESTRICT,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  decision VARCHAR(20) NOT NULL CHECK (decision IN ('approved','rejected','needs_revision')),
  engine VARCHAR(40) NOT NULL,
  model VARCHAR(100),
  policy_version VARCHAR(80) NOT NULL,
  confidence NUMERIC(4,3) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  score NUMERIC(4,3) NOT NULL CHECK (score BETWEEN 0 AND 1),
  xp_awarded INTEGER NOT NULL CHECK (xp_awarded BETWEEN 0 AND 100),
  reason TEXT NOT NULL,
  evidence_hash CHAR(64) NOT NULL,
  signals JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_claim_evidence_hash_idx\n  ON world_game_activity_claims(citizen_id,evidence_hash) WHERE evidence_hash IS NOT NULL;\n\nCREATE INDEX IF NOT EXISTS world_game_ai_review_events_citizen_idx
  ON world_game_ai_review_events(citizen_id,created_at DESC);
CREATE INDEX IF NOT EXISTS world_game_ai_review_events_claim_idx
  ON world_game_ai_review_events(claim_id,created_at DESC);

CREATE OR REPLACE FUNCTION prevent_world_game_ai_review_event_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $
BEGIN
  RAISE EXCEPTION 'Shahpar AI review events are append-only';
END;
$;
DROP TRIGGER IF EXISTS world_game_ai_review_events_immutable ON world_game_ai_review_events;
CREATE TRIGGER world_game_ai_review_events_immutable
BEFORE UPDATE OR DELETE ON world_game_ai_review_events
FOR EACH ROW EXECUTE FUNCTION prevent_world_game_ai_review_event_mutation();

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.game.shahpar-central-ai-governance.enabled',1,'public','system',
 'world.game.shahpar-central-ai-governance.v0.36.0',
 '{"worldVersion":"0.36.0","engine":"shahpar-central-ai","automaticMissionScoring":true,"humanReviewForGameXp":false,"boundedXp":true,"nonFinancial":true,"transferability":false,"externalActions":false,"ownerControlLayer":"Shahpar"}'::jsonb)
ON CONFLICT(idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('027_shahpar_central_game_governance')
ON CONFLICT(version) DO NOTHING;
