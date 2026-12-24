-- Initial owner-published baseline rules. Each future change creates a new immutable version.
WITH seeds(rule_key,definition,reason) AS (
 VALUES
 ('world.progression',
  '{"schemaVersion":1,"xp":{"awardAuthority":"shahpar-approved-mission","financialValue":false,"transferable":false},"skills":{"sequentialUnlock":true,"completionAuthority":"shahpar-approved-mission"},"antiAbuse":{"rejectDuplicateEvidence":true,"rejectPersonalData":true},"phase":"foundation"}'::jsonb,
  'Establish fair, evidence-based and non-financial citizen progression for the foundation phase.'),
 ('world.careers',
  '{"schemaVersion":1,"careerPaths":["city-systems","engineering","energy","agriculture","digital-tech","trade-services"],"requireSkillPrerequisites":true,"requireTrainingBeforeBusiness":true,"virtualOnly":true,"phase":"foundation"}'::jsonb,
  'Establish six initial learning paths and require verified skills before simulated professional activity.'),
 ('world.businesses',
  '{"schemaVersion":1,"virtualOnly":true,"realWorldTrading":false,"prerequisites":["citizen-level","verified-career-skills","suitable-virtual-land","standardized-building","required-equipment","workforce-plan"],"launchRequiresAllPrerequisites":true,"phase":"preparation"}'::jsonb,
  'Define the staged prerequisites for simulated businesses without representing them as real-world companies or property.'),
 ('world.city-services',
  '{"schemaVersion":1,"services":["water","electricity","gas","telecommunications","waste-management","public-transport"],"billingMode":"simulation-only","realPaymentsEnabled":false,"availability":"staged","phase":"foundation"}'::jsonb,
  'Define the initial municipal service domains while keeping charges and utility delivery entirely simulated.'),
 ('world.economy',
  '{"schemaVersion":1,"gameXp":{"transferable":false,"cashout":false},"walletLedger":"non-financial-game-records-only","realMoneyEnabled":false,"cashoutEnabled":false,"tokenIssuanceEnabled":false,"externalWalletsEnabled":false,"autonomousPaymentsEnabled":false,"realPropertyTransferEnabled":false,"phase":"simulation-only"}'::jsonb,
  'Separate game progression and simulated inventory from all real-money, tradable-token and property systems.'),
 ('world.safety',
  '{"schemaVersion":1,"privacy":{"analyticsConsentRequired":true,"dataMinimization":true,"userOptOut":true},"evidence":{"personalDataForbidden":true,"duplicateClaimsRejected":true},"governance":{"ownerPublishesRules":true,"publishedVersionsImmutable":true,"appealChannelRequired":true},"phase":"foundation"}'::jsonb,
  'Set baseline privacy, anti-abuse, transparent governance and fair appeal safeguards.')
),
inserted AS (
 INSERT INTO world_owner_rule_versions(rule_key,version,definition,change_reason,actor_type)
 SELECT s.rule_key,1,s.definition,s.reason,'owner'
 FROM seeds s
 JOIN world_owner_rules r ON r.rule_key=s.rule_key AND r.current_version=0
 ON CONFLICT(rule_key,version) DO NOTHING
 RETURNING rule_key
)
UPDATE world_owner_rules r
SET current_version=1,updated_at=NOW()
WHERE r.current_version=0
  AND EXISTS (SELECT 1 FROM world_owner_rule_versions v WHERE v.rule_key=r.rule_key AND v.version=1)
  AND r.rule_key IN (SELECT rule_key FROM seeds);

INSERT INTO world_schema_migrations(version)
VALUES ('031_initial_world_rule_baselines')
ON CONFLICT(version) DO NOTHING;
