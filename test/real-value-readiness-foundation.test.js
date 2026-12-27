import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { careerSkillCredentialForActivity } from "../world/career-pathways.js";

const migration = await readFile(new URL("../migrations/034_real_value_readiness_foundation.sql", import.meta.url), "utf8");
const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
const ownerApi = await readFile(new URL("../routes/owner-rules-api.js", import.meta.url), "utf8");
const doc = await readFile(new URL("../docs/real-value-economy-readiness-fa.md", import.meta.url), "utf8");

test("migration 034 is applied after owner recovery migration", () => {
  const prior = server.indexOf('migrations", "033_owner_key_recovery.sql"');
  const next = server.indexOf('migrations", "034_real_value_readiness_foundation.sql"');
  assert.ok(prior > 0 && next > prior);
});

test("skill credentials are linked to Shahpar-approved claims and keep evidence minimized", () => {
  assert.match(migration, /source_claim_id UUID NOT NULL UNIQUE REFERENCES world_game_activity_claims/);
  assert.match(migration, /issuer VARCHAR\(40\) NOT NULL CHECK \(issuer='shahpar-central-ai'\)/);
  assert.match(migration, /evidence_hash CHAR\(64\) NOT NULL/);
  assert.doesNotMatch(migration, /evidence_text|raw_evidence|personal_data_payload/i);
});

test("future opportunities are draft-first, adult-gated, and never enable money or contracts", () => {
  assert.match(migration, /status VARCHAR\(12\) NOT NULL DEFAULT 'draft'/);
  assert.match(migration, /eligibility_policy VARCHAR\(24\) NOT NULL DEFAULT 'adult-verification-required'/);
  assert.match(migration, /real_money_enabled BOOLEAN NOT NULL DEFAULT FALSE CHECK \(real_money_enabled=FALSE\)/);
  assert.match(migration, /payment_provider_configured BOOLEAN NOT NULL DEFAULT FALSE CHECK \(payment_provider_configured=FALSE\)/);
  assert.match(migration, /contract_workflow_enabled BOOLEAN NOT NULL DEFAULT FALSE CHECK \(contract_workflow_enabled=FALSE\)/);
  assert.match(migration, /interest_status VARCHAR\(10\) NOT NULL DEFAULT 'interest'/);
});

test("owner policy registry contains learning, credentials, opportunities, privacy and economic bridge", () => {
  for (const key of ["world.learning", "world.credentials", "world.opportunities", "world.privacy", "world.economic-bridge"]) {
    assert.ok(migration.includes(key));
  }
  assert.match(ownerApi, /realMoneyEnabled/);
  assert.match(ownerApi, /cashoutEnabled/);
  assert.match(doc, /سه دفتر جدا و مستقل/);
  assert.match(doc, /اختیار مالک و تغییر قوانین/);
});

test("portrait mode shows a real landscape-orientation guide instead of an empty hidden gate", async () => {
  const play = await readFile(new URL("../public/world/play.html", import.meta.url), "utf8");
  assert.match(play, /id="portraitGate" role="status"/);
  assert.match(play, /برای تجربهٔ کامل، گوشی را افقی نگه دارید/);
  assert.doesNotMatch(play, /id="portraitGate" hidden/);
});

test("career pathway claims map to bounded non-accredited skill progress records", async () => {
  const career = await readFile(new URL("../world/career-pathways.js", import.meta.url), "utf8");
  const governance = await readFile(new URL("../world/shahpar-game-governance.js", import.meta.url), "utf8");
  assert.match(career, /careerSkillCredentialForActivity/);
  assert.match(governance, /INSERT INTO world_skill_credentials/);
  assert.match(governance, /pathwayStage/);
  assert.match(governance, /applied\.decision\.status/);
  assert.doesNotMatch(governance, /decision:outcome\.status/);
  assert.match(migration, /pathway_stage SMALLINT NOT NULL CHECK \(pathway_stage BETWEEN 1 AND 5\)/);
  assert.match(doc, /صلاحیت حرفه‌ای یا مدرک رسمی/);
});

test("game API returns the issued pathway record and the client labels it as non-accredited", async () => {
  const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
  const game = await readFile(new URL("../public/world/game.html", import.meta.url), "utf8");
  assert.match(api, /skillCredential:applied\.skillCredential/);
  assert.match(game, /result\.skillCredential/);
  assert.match(game, /مدرک رسمی یا مجوز حرفه‌ای نیست/);
});

test("only catalogued career-skill missions create pathway progress records", () => {
  assert.deepEqual(careerSkillCredentialForActivity("career-city-systems-thinking"), {
    skillKey: "systems-thinking", careerPath: "city-systems", pathwayStage: 1,
    pathwayVersion: "suraya-career-pathways-v1"
  });
  assert.deepEqual(careerSkillCredentialForActivity("career-trade-business-plan"), {
    skillKey: "business-planning", careerPath: "trade-services", pathwayStage: 4,
    pathwayVersion: "suraya-career-pathways-v1"
  });
  assert.equal(careerSkillCredentialForActivity("city-explorer"), null);
  assert.equal(careerSkillCredentialForActivity("unknown-mission"), null);
});

test("private profile credential history exposes no evidence hashes and labels records as non-financial", async () => {
  const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
  const profile = await readFile(new URL("../public/world/profile.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../public/world/profile.html", import.meta.url), "utf8");
  assert.match(api, /router\.get\("\/game\/skill-credentials"/);
  assert.match(api, /WHERE credential\.citizen_id=\$1/);
  assert.match(api, /officialAccreditation:false,financialValue:false,transferability:false/);
  assert.doesNotMatch(api.slice(api.indexOf('router.get("/game/skill-credentials"'),api.indexOf('router.patch("/game/profile"')), /evidence_hash/);
  assert.match(profile, /loadSkillCredentials/);
  assert.match(profile, /renderSkillCredentials/);
  assert.match(html, /id="skillCredentials"/);
  assert.match(html, /مدرک رسمی، مجوز اشتغال، درآمد یا دارایی قابل معامله نیستند/);
});

test("clean gameplay preserves the live map shortcut while hiding secondary top actions", async () => {
  const play = await readFile(new URL("../public/world/play.html", import.meta.url), "utf8");
  assert.match(play, /\.world-clean \.top-actions \.ui-btn:not\(#hudToggle\):not\(#menuBtn\):not\(#mapBtn\)\{display:none!important\}/);
  assert.match(play, /\.world-clean \.top-actions #mapBtn\{display:block!important/);
});

test("citizen profile exposes a focused command deck with real destinations and contextual next step", async () => {
  const html = await readFile(new URL("../public/world/profile.html", import.meta.url), "utf8");
  const js = await readFile(new URL("../public/world/profile.js", import.meta.url), "utf8");
  assert.match(html, /id="citizenNextStep"/);
  assert.match(html, /href="\/world\/play\.html"/);
  assert.match(html, /href="\/world\/activities\.html"/);
  assert.match(html, /data-open-tab="character"/);
  assert.match(html, /data-open-tab="pathways"/);
  assert.match(js, /pending_missions/);
  assert.match(js, /data-open-tab/);
});

test("owner dashboard shows live game counts and quick command routes", async () => {
  const html = await readFile(new URL("../public/world/owner.html", import.meta.url), "utf8");
  const js = await readFile(new URL("../public/world/owner.js", import.meta.url), "utf8");
  for (const id of ["gameActivities","gameCharacters","gamePending","gameApproved","virtualResidents","virtualXp","worldPulse"]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /href="\/world\/owner-rules\.html"/);
  assert.match(html, /href="\/world\/activities\.html"/);
  assert.match(js, /\/api\/world\/v1\/game\/status/);
  assert.match(js, /activeActivities/);
  assert.match(js, /pendingClaims/);
  assert.match(js, /game\/residents/);
  assert.match(js, /totalVirtualXp/);
  assert.match(js, /setInterval\(\(\)=>\{if\(ownerToken/);
});
