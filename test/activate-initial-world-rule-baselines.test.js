import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server=await readFile(new URL("../server.js",import.meta.url),"utf8");
const migration=await readFile(new URL("../migrations/032_activate_initial_world_rule_baselines.sql",import.meta.url),"utf8");

test("startup applies the activation repair after seeding initial rules",()=>{
 const seed=server.indexOf("await pool.query(initialWorldRuleBaselines)");
 const activate=server.indexOf("await pool.query(activateInitialWorldRuleBaselines)");
 assert.ok(seed>0&&activate>seed);
 assert.match(server,/032_activate_initial_world_rule_baselines\.sql/);
});

test("activation repair promotes all six version-one baseline domains",()=>{
 assert.match(migration,/SET current_version=1/);
 for(const key of ["world.progression","world.careers","world.businesses","world.city-services","world.economy","world.safety"])assert.ok(migration.includes("'"+key+"'"));
 assert.match(migration,/v\.version=1/);
 assert.match(migration,/032_activate_initial_world_rule_baselines/);
});
