import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ownerApi=await readFile(new URL("../routes/owner-rules-api.js",import.meta.url),"utf8");
const ownerAuth=await readFile(new URL("../utils/owner-auth.js",import.meta.url),"utf8");
const worldApi=await readFile(new URL("../world/world-api.js",import.meta.url),"utf8");
const server=await readFile(new URL("../server.js",import.meta.url),"utf8");
const migration=await readFile(new URL("../migrations/030_owner_governed_world_rules.sql",import.meta.url),"utf8");
const ownerHtml=await readFile(new URL("../public/world/owner-rules.html",import.meta.url),"utf8");
const ownerJs=await readFile(new URL("../public/world/owner-rules.js",import.meta.url),"utf8");

test("owner rules API uses a separate owner secret and constant-time comparison",()=>{
 assert.match(server,/createOwnerRulesRouter/);
 assert.match(server,/SURAYA_OWNER_TOKEN/);
 assert.match(ownerApi,/x-suraya-owner-token/);
 assert.match(ownerApi,/verifyOwnerToken/);
 assert.match(ownerAuth,/timingSafeEqual/);
 assert.match(ownerApi,/router\.use\(authorizeOwner\)/);
 assert.doesNotMatch(ownerApi,/SURAYA_OPERATOR_TOKEN/);
});

test("rule edits are draft-only until explicit owner publication",()=>{
 assert.match(ownerApi,/router\.put\("\/rules\/:key\/draft"/);
 assert.match(ownerApi,/router\.post\("\/rules\/:key\/publish"/);
 assert.match(ownerApi,/publishRequired:\s*true/);
 assert.match(ownerApi,/draft_definition=NULL,draft_reason=NULL/);
 assert.match(ownerApi,/BEGIN/);
 assert.match(ownerApi,/FOR UPDATE/);
});

test("published versions are immutable and append-only",()=>{
 assert.match(migration,/world_owner_rule_versions/);
 assert.match(migration,/BEFORE UPDATE OR DELETE/);
 assert.match(migration,/Published owner rule versions are immutable/);
 assert.match(migration,/PRIMARY KEY \(rule_key, version\)/);
});

test("public clients can read only published versions, never private drafts",()=>{
 const start=worldApi.indexOf('router.get("/rules/active"');
 const end=worldApi.indexOf('router.get("/game/activities"',start);
 assert.ok(start>0&&end>start);
 const route=worldApi.slice(start,end);
 assert.match(route,/JOIN world_owner_rule_versions/);
 assert.match(route,/r\.current_version>0/);
 assert.doesNotMatch(route,/draft_definition/);
 assert.match(route,/publishedVersionsImmutable:true/);
});

test("unsafe financial and token activation flags remain blocked",()=>{
 assert.match(ownerApi,/realMoneyEnabled/);
 assert.match(ownerApi,/cashoutEnabled/);
 assert.match(ownerApi,/tokenIssuanceEnabled/);
 assert.match(ownerApi,/realPropertyTransferEnabled/);
});

test("owner rules screen requires a secret and keeps it out of persistent browser storage",()=>{
 assert.match(ownerHtml,/id="ownerKey" type="password"/);
 assert.match(ownerHtml,/owner-rules\.js/);
 assert.match(ownerJs,/X-Suraya-Owner-Token/);
 assert.doesNotMatch(ownerJs,/localStorage|sessionStorage|document\.cookie/);
 assert.match(ownerJs,/pagehide/);
});

test("owner screen separates draft save from explicit publish and displays history",()=>{
 assert.match(ownerHtml,/id="saveDraft"/);
 assert.match(ownerHtml,/id="publish"/);
 assert.match(ownerHtml,/id="history"/);
 assert.match(ownerJs,/\/draft/);
 assert.match(ownerJs,/\/publish/);
 assert.match(ownerJs,/\/history/);
 assert.match(ownerJs,/confirm\(/);
});
