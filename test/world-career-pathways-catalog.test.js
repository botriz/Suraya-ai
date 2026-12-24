import test from "node:test";
import assert from "node:assert/strict";
import { CAREER_PATHWAY_VERSION, listCareerPathways, previousCareerSkillActivity } from "../world/career-pathways.js";

test("career catalog exposes six structured paths with four ordered skills each",()=>{
 const value=listCareerPathways();
 assert.equal(value.version,CAREER_PATHWAY_VERSION);
 assert.equal(value.paths.length,6);
 for(const path of value.paths){
  assert.ok(path.id&&path.title&&path.summary);
  assert.equal(path.skills.length,4);
  assert.deepEqual(path.skills.map(skill=>skill.order),[1,2,3,4]);
 }
});

test("skill availability is level and XP gated without marking skills completed",()=>{
 const value=listCareerPathways({level:2,totalXp:100,interests:["engineering"]});
 const path=value.paths.find(item=>item.id==="engineering");
 assert.equal(path.selected,true);
 assert.deepEqual(path.skills.map(skill=>skill.status),["available","available","locked","locked"]);
 assert.ok(path.skills.every(skill=>skill.completed===false));
});

test("unselected paths remain unselected and higher level unlocks higher tier learning",()=>{
 const value=listCareerPathways({level:6,totalXp:1000,interests:["digital-tech"],completedActivitySlugs:["career-digital-literacy","career-digital-computational-thinking","career-digital-programming"]});
 const digital=value.paths.find(path=>path.id==="digital-tech");
 const trade=value.paths.find(path=>path.id==="trade-services");
 assert.equal(digital.selected,true);
 assert.equal(trade.selected,false);
 assert.deepEqual(digital.skills.map(skill=>skill.status),["completed","completed","completed","available"]);
});

test("invalid or absent progression safely defaults to first level",()=>{
 const value=listCareerPathways({level:0,totalXp:-5,interests:"engineering"});
 assert.equal(value.paths.every(path=>!path.selected),true);
 assert.equal(value.paths[0].skills[0].status,"available");
 assert.equal(value.paths[0].skills[1].status,"locked");
});

test("later skills require the previous skill to be Shahpar-approved",()=>{ const value=listCareerPathways({level:6,totalXp:1000,interests:["engineering"]}); const path=value.paths.find(item=>item.id==="engineering"); assert.deepEqual(path.skills.map(skill=>skill.status),["available","locked","locked","locked"]); const afterFirst=listCareerPathways({level:6,totalXp:1000,interests:["engineering"],completedActivitySlugs:["career-engineering-math"]}); assert.deepEqual(afterFirst.paths.find(item=>item.id==="engineering").skills.map(skill=>skill.status),["completed","available","locked","locked"]); });

test("server prerequisite resolver maps each later skill to the immediately preceding mission",()=>{ assert.equal(previousCareerSkillActivity("career-engineering-drawing"),"career-engineering-math"); assert.equal(previousCareerSkillActivity("career-engineering-materials"),"career-engineering-drawing"); assert.equal(previousCareerSkillActivity("career-engineering-math"),null); assert.equal(previousCareerSkillActivity("unknown-mission"),null); });
