-- Suraya World Core 0.27.0: privacy-preserving, consent-based game insights.
CREATE TABLE IF NOT EXISTS world_game_insight_events (
  event_id BIGSERIAL PRIMARY KEY,
  visitor_id UUID NOT NULL,
  event_type VARCHAR(24) NOT NULL CHECK (event_type IN ('page_view','feature_open','feature_use','preference_set')),
  feature_slug VARCHAR(60) NOT NULL,
  value_slug VARCHAR(60),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_insight_events_created_idx
  ON world_game_insight_events(created_at);
CREATE INDEX IF NOT EXISTS world_game_insight_events_feature_idx
  ON world_game_insight_events(feature_slug,created_at);

CREATE TABLE IF NOT EXISTS world_game_feedback (
  feedback_id BIGSERIAL PRIMARY KEY,
  visitor_id UUID NOT NULL,
  category VARCHAR(32) NOT NULL CHECK (category IN ('idea','problem','character','mission','city','controls','other')),
  message VARCHAR(1200) NOT NULL CHECK (length(message) BETWEEN 8 AND 1200),
  page_slug VARCHAR(60) NOT NULL DEFAULT 'play',
  status VARCHAR(16) NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewing','planned','done','declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_feedback_status_idx
  ON world_game_feedback(status,created_at DESC);

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.game.insights.consent-based.published',1,'public','system',
 'world.game.insights.consent-based.v0.27.0',
 '{"worldVersion":"0.27.0","analyticsOptIn":true,"rawIpStored":false,"fingerprinting":false,"feedbackChannel":true,"financialValue":false}'::jsonb)
ON CONFLICT(idempotency_key) DO NOTHING;
INSERT INTO world_schema_migrations(version)
VALUES ('023_game_insights_consent')
ON CONFLICT(version) DO NOTHING;
