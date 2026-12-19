import test from "node:test";
import assert from "node:assert/strict";
import { GAME_PROGRESSION_VERSION, levelForXp, perksForLevel, progressionFor } from "../world/game-progression.js";

test("game progression has a stable version and deterministic level thresholds",()=>{
 assert.equal(GAME_PROGRESSION_VERSION,"suraya-game-progression-v1");
 assert.equal(levelForXp(0),1); assert.equal(levelForXp(99),1);
 assert.equal(levelForXp(100),2); assert.equal(levelForXp(250),3);
 assert.equal(levelForXp(700),5); assert.equal(levelForXp(15700),20);
});
test("levels unlock only non-financial virtual perks",()=>{
 assert.deepEqual(perksForLevel(1).map(x=>x.slug),["city-entry"]);
 assert.ok(perksForLevel(10).some(x=>x.slug==="district-steward"));
 assert.ok(perksForLevel(10).every(x=>/افتخاری|مجازی|کاوشگر/.test(x.description)));
 assert.throws(()=>perksForLevel(0),TypeError);
});
test("progress summary returns current and next thresholds",()=>{
 const value=progressionFor(125);
 assert.equal(value.level,2); assert.equal(value.currentLevelXp,25);
 assert.equal(value.nextLevelAt,250); assert.equal(value.nextLevelXp,125);
 assert.equal(value.perks[1].slug,"local-guide-badge");
});
test("invalid XP is rejected",()=>{assert.throws(()=>levelForXp(-1),TypeError);assert.throws(()=>levelForXp(1.5),TypeError);});
