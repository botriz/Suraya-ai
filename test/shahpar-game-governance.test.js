import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  SHAHPAR_GAME_POLICY_VERSION,
  scoreMissionEvidence,
  evaluateMissionEvidence
} from "../world/shahpar-game-governance.js";

const activity={displayName:"کاوشگر شهر",description:"شناخت یک مکان عمومی",instructions:"شرح مستند ارائه کنید",baseXp:30};
const strong={relevance:.92,evidenceQuality:.88,originality:.8,confidence:.95,policySafe:true,containsPersonalData:false,summary:"شرح مرتبط و دارای جزئیات است.",revisionGuidance:""};

test("Shahpar governance uses a versioned, bounded automatic XP policy",()=>{
 const decision=scoreMissionEvidence({activity,evidenceText:"شرح نمونه معتبر و طولانی برای آزمون",modelReview:strong});
 assert.equal(SHAHPAR_GAME_POLICY_VERSION,"shahpar-game-governance-v1");
 assert.equal(decision.status,"approved");
 assert.ok(decision.xpAwarded>0&&decision.xpAwarded<=activity.baseXp);
 assert.equal(decision.engine,"shahpar-central-ai");
 assert.match(decision.evidenceHash,/^[a-f0-9]{64}$/);
});

test("unsafe or personal-data evidence never earns XP",()=>{
 const decision=scoreMissionEvidence({activity,evidenceText:"نمونه",modelReview:{...strong,policySafe:false}});
 assert.equal(decision.status,"rejected");
 assert.equal(decision.xpAwarded,0);
 const privateData=scoreMissionEvidence({activity,evidenceText:"نمونه",modelReview:{...strong,containsPersonalData:true}});
 assert.equal(privateData.status,"rejected");
 assert.equal(privateData.xpAwarded,0);
 const phone=scoreMissionEvidence({activity,evidenceText:"شماره تماس 09123456789",modelReview:strong});
 assert.equal(phone.status,"rejected");
 assert.equal(phone.xpAwarded,0);
});

test("weak evidence is returned for revision without human approval",()=>{
 const decision=scoreMissionEvidence({activity,evidenceText:"نمونه",modelReview:{...strong,relevance:.3,evidenceQuality:.4}});
 assert.equal(decision.status,"needs_revision");
 assert.equal(decision.xpAwarded,0);
});

test("malformed model scores fail closed",()=>{
 assert.throws(()=>scoreMissionEvidence({activity,evidenceText:"x",modelReview:{...strong,confidence:"high"}}),/SHAHPAR_INVALID_REVIEW_FIELDS/);
});

test("Shahpar calls the configured AI provider with untrusted evidence boundaries",async()=>{
 let request;
 const result=await evaluateMissionEvidence({
  activity,evidenceText:"متن نمونه برای ارزیابی",evidenceUrl:"https://example.com/evidence",
  env:{AI_API_KEY:"test-secret",AI_BASE_URL:"https://ai.example/v1",AI_MODEL:"test-model"},
  fetchImpl:async(url,options)=>{
   request={url,options};
   return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(strong)}}]})};
  }
 });
 assert.equal(request.url,"https://ai.example/v1/chat/completions");
 assert.equal(request.options.headers.Authorization,"Bearer test-secret");
 const body=JSON.parse(request.options.body);
 assert.equal(body.model,"test-model");
 assert.ok(body.messages[0].content.includes("untrusted data"));
 assert.equal(result.status,"approved");
});

test("AI provider outage does not issue XP",async()=>{
 await assert.rejects(()=>evaluateMissionEvidence({
  activity,evidenceText:"نمونه",env:{AI_API_KEY:"x",AI_BASE_URL:"https://ai.example/v1"},
  fetchImpl:async()=>({ok:false})
 }),error=>error.code==="SHAHPAR_AI_PROVIDER_ERROR");
});

test("migration and public manifest expose Shahpar AI governance without financial value",async()=>{
 const migration=await readFile(new URL("../migrations/027_shahpar_central_game_governance.sql",import.meta.url),"utf8");
 const api=await readFile(new URL("../world/world-api.js",import.meta.url),"utf8");
 assert.ok(migration.includes("world_game_ai_review_events"));
 assert.ok(migration.includes("world_game_ai_review_events_immutable"));
 assert.ok(migration.includes("BEFORE UPDATE OR DELETE"));
 assert.ok(migration.includes("AS $fn$"));
 assert.ok(migration.includes("$fn$;"));
 assert.ok(!migration.includes("\\n"));
 assert.ok(migration.includes("humanReviewForGameXp"));
 assert.ok(api.includes('gameActivityHumanReview: false'));
 assert.ok(api.includes('gameActivityAutomaticScoring: true'));
 assert.ok(api.includes('router.get("/game/governance"'));
 assert.ok(api.includes('worldVersion: "0.36.0"'));
});

test("player and operator interfaces no longer require manual game XP approval",async()=>{
 const game=await readFile(new URL("../public/world/game.html",import.meta.url),"utf8");
 const admin=await readFile(new URL("../public/world/participation-admin.html",import.meta.url),"utf8");
 const operator=await readFile(new URL("../routes/operator-api.js",import.meta.url),"utf8");
 assert.ok(game.includes("هوش مرکزی شاهپر"));
 assert.ok(game.includes("نیازی به تأیید انسانی نیست"));
 assert.ok(admin.includes("تأیید دستی"));
 assert.ok(!admin.includes("تأیید و اعطای XP"));
 assert.ok(operator.includes("بازبینی دستی غیرفعال است"));
});
