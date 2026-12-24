-- Activate the six seeded version-one rules. Kept separate so this is safe
-- for databases that already recorded migration 031.
UPDATE world_owner_rules r
SET current_version=1,updated_at=NOW()
WHERE r.current_version=0
  AND EXISTS (
    SELECT 1 FROM world_owner_rule_versions v
    WHERE v.rule_key=r.rule_key AND v.version=1
  )
  AND r.rule_key IN (
    'world.progression','world.careers','world.businesses',
    'world.city-services','world.economy','world.safety'
  );

INSERT INTO world_schema_migrations(version)
VALUES ('032_activate_initial_world_rule_baselines')
ON CONFLICT(version) DO NOTHING;
