-- Suraya 0.37.0: non-financial readiness for skill credentials and future real-world projects.
-- This migration does NOT create wallets, payments, contracts, cash-out, tokens or paid tasks.

CREATE TABLE IF NOT EXISTS world_skill_credentials (
  credential_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  source_claim_id UUID NOT NULL UNIQUE REFERENCES world_game_activity_claims(claim_id) ON DELETE RESTRICT,
  skill_key VARCHAR(100) NOT NULL CHECK (skill_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
  career_path VARCHAR(80) NOT NULL CHECK (career_path ~ '^[a-z0-9][a-z0-9._-]{1,79}$'),
  proficiency_level SMALLINT NOT NULL CHECK (proficiency_level BETWEEN 1 AND 5),
  issuer VARCHAR(40) NOT NULL CHECK (issuer='shahpar-central-ai'),
  policy_version VARCHAR(80) NOT NULL,
  evidence_hash CHAR(64) NOT NULL CHECK (evidence_hash ~ '^[a-f0-9]{64}$'),
  credential_status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (credential_status='active'),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_skill_credentials_citizen_idx
  ON world_skill_credentials(citizen_id,issued_at DESC);
CREATE INDEX IF NOT EXISTS world_skill_credentials_skill_idx
  ON world_skill_credentials(skill_key,proficiency_level);

CREATE TABLE IF NOT EXISTS world_skill_credential_revocations (
  revocation_id BIGSERIAL PRIMARY KEY,
  credential_id UUID NOT NULL UNIQUE REFERENCES world_skill_credentials(credential_id) ON DELETE RESTRICT,
  actor_type VARCHAR(12) NOT NULL CHECK (actor_type IN ('owner','shahpar','system')),
  reason VARCHAR(500) NOT NULL CHECK (char_length(reason) BETWEEN 8 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS world_opportunity_catalog (
  opportunity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_reference VARCHAR(100),
  title VARCHAR(140) NOT NULL CHECK (char_length(title) BETWEEN 4 AND 140),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 20 AND 3000),
  required_skills JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(required_skills)='array'),
  learning_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(learning_outcomes)='array'),
  opportunity_type VARCHAR(24) NOT NULL CHECK (opportunity_type IN ('community','research','accessibility','environment','digital-service','business-pilot')),
  status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','ready','paused','closed')),
  eligibility_policy VARCHAR(24) NOT NULL DEFAULT 'adult-verification-required'
    CHECK (eligibility_policy='adult-verification-required'),
  public_listing BOOLEAN NOT NULL DEFAULT FALSE,
  real_money_enabled BOOLEAN NOT NULL DEFAULT FALSE CHECK (real_money_enabled=FALSE),
  payment_provider_configured BOOLEAN NOT NULL DEFAULT FALSE CHECK (payment_provider_configured=FALSE),
  contract_workflow_enabled BOOLEAN NOT NULL DEFAULT FALSE CHECK (contract_workflow_enabled=FALSE),
  legal_review_status VARCHAR(16) NOT NULL DEFAULT 'not-reviewed'
    CHECK (legal_review_status IN ('not-reviewed','in-review','approved','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (status<>'ready' OR (legal_review_status='approved' AND public_listing=TRUE))
);
CREATE INDEX IF NOT EXISTS world_opportunity_catalog_status_idx
  ON world_opportunity_catalog(status,created_at DESC);

CREATE TABLE IF NOT EXISTS world_opportunity_interests (
  interest_id BIGSERIAL PRIMARY KEY,
  opportunity_id UUID NOT NULL REFERENCES world_opportunity_catalog(opportunity_id) ON DELETE RESTRICT,
  citizen_id BIGINT NOT NULL REFERENCES world_citizens(citizen_id) ON DELETE RESTRICT,
  consent_version VARCHAR(40) NOT NULL,
  interest_status VARCHAR(10) NOT NULL DEFAULT 'interest'
    CHECK (interest_status IN ('interest','withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(opportunity_id,citizen_id)
);

CREATE TABLE IF NOT EXISTS world_economic_readiness_events (
  event_id BIGSERIAL PRIMARY KEY,
  event_type VARCHAR(60) NOT NULL,
  actor_type VARCHAR(16) NOT NULL CHECK (actor_type IN ('owner','shahpar','system')),
  actor_ref VARCHAR(100),
  subject_ref VARCHAR(120),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload)='object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS world_economic_readiness_events_created_idx
  ON world_economic_readiness_events(created_at DESC);

CREATE OR REPLACE FUNCTION prevent_world_economic_event_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'world economic readiness events are append-only';
END;
$$;
DROP TRIGGER IF EXISTS world_economic_readiness_events_immutable ON world_economic_readiness_events;
CREATE TRIGGER world_economic_readiness_events_immutable
BEFORE UPDATE OR DELETE ON world_economic_readiness_events
FOR EACH ROW EXECUTE FUNCTION prevent_world_economic_event_mutation();

INSERT INTO world_owner_rules(rule_key,title,description,current_version)
VALUES
 ('world.learning','قوانین یادگیری و مهارت','یادگیری نامحسوس، مأموریت‌های جذاب، خروجی قابل سنجش و پاداش غیرمالی شفاف.',0),
 ('world.credentials','قوانین گواهی مهارت','ثبت حداقلی گواهی‌های مهارتی مبتنی بر مأموریت تأییدشدهٔ شاهپر؛ بدون ادعای مدرک رسمی.',0),
 ('world.opportunities','قوانین فرصت‌ها و پروژه‌ها','تعریف فرصت‌های اجتماعی و پروژه‌های آزمایشی؛ دسترسی عمومی و اجرای پروژه فقط پس از بررسی مالک.',0),
 ('world.privacy','قوانین حریم خصوصی و ایمنی','رضایت آگاهانه، کمینه‌سازی داده، کنترل کاربر، حفاظت از خردسالان و محدودیت تعاملات.',0),
 ('world.economic-bridge','قوانین اتصال به اقتصاد واقعی','اتصال مالی و پرداخت واقعی در این مرحله غیرفعال است و فقط پس از بررسی حقوقی، امنیتی، مالی و عملیاتی مستقل قابل بازنگری است.',0)
ON CONFLICT(rule_key) DO NOTHING;

WITH seeds(rule_key,definition,reason) AS (
 VALUES
 ('world.learning','{"schemaVersion":1,"delivery":"embedded-in-gameplay","schoolLikeLessons":false,"missionFeedback":"clear-and-constructive","rewards":{"transparent":true,"nonFinancial":true,"randomizedPaidLoot":false,"compulsiveRetention":false},"offlineLifeSkills":true,"phase":"foundation"}'::jsonb,'Set engaging, embedded learning with transparent non-financial rewards and no manipulative retention.'),
 ('world.credentials','{"schemaVersion":1,"issuer":"shahpar-central-ai","source":"approved-mission-evidence","portableClaim":"not-enabled","officialAccreditation":false,"personalEvidenceStorage":"minimized","revocation":"append-only-reasoned-event","phase":"foundation"}'::jsonb,'Establish verifiable in-world skill records without claiming official accreditation or enabling external credential portability.'),
 ('world.opportunities','{"schemaVersion":1,"catalog":"owner-curated","publicListing":false,"participation":"expression-of-interest-only","adultVerificationRequired":true,"contractsEnabled":false,"paymentsEnabled":false,"externalWorkAssignment":false,"phase":"preparation"}'::jsonb,'Prepare a gated opportunity catalogue while keeping assignments, contracts and payments disabled.'),
 ('world.privacy','{"schemaVersion":1,"analytics":"consent-based","dataMinimization":true,"publicProfiles":"opt-in","childSocialFeatures":"guardian-gated","openChatForMinors":false,"preciseLocationCollection":false,"userWithdrawal":true,"phase":"foundation"}'::jsonb,'Set privacy-by-default, child safety and user control as mandatory design requirements.'),
 ('world.economic-bridge','{"schemaVersion":1,"gameXpFinancialValue":false,"virtualAssetsCashout":false,"realMoneyEnabled":false,"paymentsEnabled":false,"tokenIssuanceEnabled":false,"externalWalletsEnabled":false,"autonomousPaymentsEnabled":false,"contractsEnabled":false,"activationRequires":["legal-review","security-review","accounting-and-tax-review","age-and-consent-controls","independent-payment-provider","fraud-and-dispute-process","owner-publication"],"phase":"preparation"}'::jsonb,'Keep real-money flows disabled until independent legal, security, accounting, age-safety and operational gates are satisfied.')
)
INSERT INTO world_owner_rule_versions(rule_key,version,definition,change_reason,actor_type)
SELECT rule_key,1,definition,reason,'owner' FROM seeds
ON CONFLICT(rule_key,version) DO NOTHING;

UPDATE world_owner_rules r SET current_version=1,updated_at=NOW()
WHERE r.current_version=0 AND r.rule_key IN (
 'world.learning','world.credentials','world.opportunities','world.privacy','world.economic-bridge'
) AND EXISTS (SELECT 1 FROM world_owner_rule_versions v WHERE v.rule_key=r.rule_key AND v.version=1);

INSERT INTO world_economic_readiness_events(event_type,actor_type,subject_ref,payload)
VALUES ('foundation.initialized','system','suraya-0.37.0',
 '{"financialActivation":false,"skillCredentials":true,"opportunityCatalog":"owner-only-draft","participantFlow":"interest-only","payments":false,"tokenIssuance":false}'::jsonb);

INSERT INTO world_schema_migrations(version)
VALUES ('034_real_value_readiness_foundation')
ON CONFLICT(version) DO NOTHING;
