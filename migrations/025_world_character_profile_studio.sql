-- Suraya World Core 0.29.0: persistent citizen character appearance and profile preferences.
CREATE TABLE IF NOT EXISTS world_game_character_profiles (
  citizen_id BIGINT PRIMARY KEY REFERENCES world_citizens(citizen_id) ON DELETE CASCADE,
  display_name VARCHAR(80) NOT NULL,
  biography VARCHAR(280) NOT NULL DEFAULT '',
  avatar_style VARCHAR(32) NOT NULL DEFAULT 'traveler',
  body_style VARCHAR(32) NOT NULL DEFAULT 'athletic',
  hair_style VARCHAR(32) NOT NULL DEFAULT 'short',
  hair_color VARCHAR(16) NOT NULL DEFAULT '#d7dce7',
  outfit_style VARCHAR(32) NOT NULL DEFAULT 'explorer',
  outfit_color VARCHAR(16) NOT NULL DEFAULT '#172b43',
  accent_color VARCHAR(16) NOT NULL DEFAULT '#77e6d1',
  companion_style VARCHAR(32) NOT NULL DEFAULT 'none',
  banner_style VARCHAR(32) NOT NULL DEFAULT 'aurora',
  profile_visibility VARCHAR(16) NOT NULL DEFAULT 'private'
    CHECK (profile_visibility IN ('private','public')),
  profile_preferences JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(profile_preferences)='object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_game_character_profiles_visibility_idx
  ON world_game_character_profiles(profile_visibility, updated_at DESC);

INSERT INTO world_game_character_profiles(citizen_id,display_name)
SELECT citizen_id,character_name FROM world_game_characters
ON CONFLICT(citizen_id) DO NOTHING;

INSERT INTO world_events(event_type,schema_version,visibility,actor_type,idempotency_key,payload)
VALUES ('world.game.character-studio.enabled',1,'public','system','world.game.character-studio.v0.29.0',
 '{"worldVersion":"0.29.0","persistentAppearancePresets":true,"publicProfileOptIn":true,"financialValue":false}'::jsonb)
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO world_schema_migrations(version)
VALUES ('025_world_character_profile_studio')
ON CONFLICT (version) DO NOTHING;
