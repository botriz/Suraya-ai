-- Suraya World Core 0.19.0: pseudonymous online presence and proximity chat.
CREATE TABLE IF NOT EXISTS world_game_sessions (
  session_id UUID PRIMARY KEY,
  citizen_id BIGINT NOT NULL UNIQUE REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  session_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_sessions_active_idx
  ON world_game_sessions(expires_at) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS world_game_presence (
  citizen_id BIGINT PRIMARY KEY REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES world_game_sessions(session_id) ON DELETE CASCADE,
  position_x NUMERIC(7,2) NOT NULL CHECK (position_x BETWEEN -120 AND 120),
  position_z NUMERIC(7,2) NOT NULL CHECK (position_z BETWEEN -120 AND 120),
  heading NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (heading BETWEEN -6.284 AND 6.284),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_presence_seen_idx
  ON world_game_presence(last_seen_at DESC);

CREATE TABLE IF NOT EXISTS world_game_chat (
  message_id BIGSERIAL PRIMARY KEY,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  body VARCHAR(280) NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 280),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_chat_created_idx
  ON world_game_chat(created_at DESC);

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.game.online-city.enabled',1,'public','system','world.game.online-city.v0.19.0',
 '{"worldVersion":"0.19.0","onlinePlayerPresence":true,"proximityChat":true,"sessionTokensHashed":true,"realTimeTransport":"http-polling","financialValue":false}'::jsonb)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('016_world_game_online_presence_chat')
ON CONFLICT (version) DO NOTHING;
