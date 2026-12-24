import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server=await readFile(new URL("../server.js",import.meta.url),"utf8");
const migration=await readFile(new URL("../migrations/030_owner_governed_world_rules.sql",import.meta.url),"utf8");

test("startup applies career and owner rule migrations after verified-contact foundation",()=>{
 const base=server.indexOf('await pool.query(verifiedContactAccounts)');
 const career=server.indexOf('await pool.query(careerSkillMissions)');
 const rules=server.indexOf('await pool.query(ownerGovernedRules)');
 assert.ok(base>0&&career>base&&rules>career);
 assert.match(server,/029_career_skill_learning_missions\.sql/);
 assert.match(server,/030_owner_governed_world_rules\.sql/);
});

test("owner rules migration records its applied version",()=>{
 assert.match(migration,/INSERT INTO world_schema_migrations\(version\)/);
 assert.match(migration,/030_owner_governed_world_rules/);
});
