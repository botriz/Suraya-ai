import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server=await readFile(new URL("../server.js",import.meta.url),"utf8");
const migration=await readFile(new URL("../migrations/031_initial_world_rule_baselines.sql",import.meta.url),"utf8");

test("startup applies the initial rule baseline after the registry migration",()=>{
 const registry=server.indexOf("await pool.query(ownerGovernedRules)");
 const baseline=server.indexOf("await pool.query(initialWorldRuleBaselines)");
 assert.ok(registry>0&&baseline>registry);
 assert.match(server,/031_initial_world_rule_baselines\.sql/);
});

test("six baseline domains begin at version one and remain owner-published",()=>{
 for(const key of ["world.progression","world.careers","world.businesses","world.city-services","world.economy","world.safety"])assert.ok(migration.includes("'"+key+"'"));
 assert.match(migration,/SELECT s\.rule_key,1,s\.definition,s\.reason,'owner'/);
 assert.match(migration,/current_version=1/);
 assert.match(migration,/ON CONFLICT\(rule_key,version\) DO NOTHING/);
 assert.match(migration,/031_initial_world_rule_baselines/);
});

test("initial economy baseline disables real-money and token activation",()=>{
 assert.match(migration,/"realMoneyEnabled":false/);
 assert.match(migration,/"cashoutEnabled":false/);
 assert.match(migration,/"tokenIssuanceEnabled":false/);
 assert.match(migration,/"realPropertyTransferEnabled":false/);
});
