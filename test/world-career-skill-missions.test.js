import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration=await readFile(new URL("../migrations/029_career_skill_learning_missions.sql",import.meta.url),"utf8");
const catalog=await readFile(new URL("../world/career-pathways.js",import.meta.url),"utf8");

test("all 24 career skills have dedicated Shahpar-reviewed learning missions",()=>{
 const rows=[...migration.matchAll(/\('career-[a-z0-9-]+'/g)];
 assert.equal(rows.length,24);
 assert.match(migration,/verification_mode,sort_order,metadata/);
 assert.equal((migration.match(/'shahpar-ai'/g)||[]).length,24);
});

test("skill identifiers and mission slugs are linked in the career catalog",()=>{
 for(const id of ["systems-thinking","public-safety","resource-planning","urban-operations","math-foundations","technical-drawing","materials-and-structures","site-safety","energy-basics","electrical-safety","renewable-systems","industrial-maintenance","soil-and-water","plant-science","animal-welfare","farm-operations","digital-literacy","computational-thinking","programming-basics","ai-and-robotics","financial-literacy","customer-needs","operations-and-quality","business-planning"]){
  assert.ok(catalog.includes('"'+id+'"'));
 }
 assert.match(catalog,/activitySlug/);
});
