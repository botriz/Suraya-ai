import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const html=await readFile(new URL("../public/world/owner.html",import.meta.url),"utf8");
const js=await readFile(new URL("../public/world/owner.js",import.meta.url),"utf8");
const server=await readFile(new URL("../server.js",import.meta.url),"utf8");
const operator=await readFile(new URL("../routes/operator-api.js",import.meta.url),"utf8");

test("owner profile is mobile-first and exposes the major world administration domains",()=>{
 for(const token of ['id="authPanel"','id="workspace"','/world/owner-rules.html','/world/play.html','/world/tabriz-3d.html','/world/game.html','/world/profile.html','/world/businesses.html','/world/sensory-nature.html','id="citizenId"','id="contributionId"','id="orderId"','data-load="audit"','data-load="gameClaims"','data-load="reputationPolicy"','/world/participation-admin.html','/world/explorer.html','/world/observatory.html','data-world-load="worldStatus"','data-world-load="gameGovernance"','data-world-load="snapshot"'])assert.ok(html.includes(token),token);
 assert.match(html,/@media\(max-width:760px\)/);
 assert.match(html,/پروفایل مالک ثریا/);
});

test("owner profile keeps the secret in page memory and uses protected APIs",()=>{
 assert.match(js,/X-Suraya-Owner-Token/);
 assert.match(js,/Authorization:\s*"Bearer "\+ownerToken/);
 assert.match(js,/pagehide/);
 assert.doesNotMatch(js,/localStorage|sessionStorage|document\.cookie/);
 assert.match(server,/getOwnerToken: \(\) => process\.env\.SURAYA_OWNER_TOKEN/);
 assert.match(operator,/getOwnerToken = \(\) => process\.env\.SURAYA_OWNER_TOKEN/);
 assert.match(js,/\/world\/citizens\//);
 assert.match(js,/\/world\/contributions\//);
 assert.match(js,/\/orders\//);
 assert.match(js,/confirm\(/);
 assert.match(js,/const worldReports=/);
 assert.match(js,/\/api\/world\/v1/);
 assert.match(js,/readOnly:true/);
 for(const report of ["regions","entities","systems","scenarios","agents","sources","gameActivities","gameResidents","gameIndustry","gameBusinesses","geography","environment","metrics","events"])assert.ok(js.includes(report),report);
});

test("owner profile JavaScript syntax is valid",()=>{
 const result=spawnSync(process.execPath,["--check","--input-type=module"],{input:js,encoding:"utf8"});
 assert.equal(result.status,0,result.stderr||result.stdout);
});
