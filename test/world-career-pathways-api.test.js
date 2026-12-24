import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api=await readFile(new URL("../world/world-api.js",import.meta.url),"utf8");
const profileHtml=await readFile(new URL("../public/world/profile.html",import.meta.url),"utf8");
const profileJs=await readFile(new URL("../public/world/profile.js",import.meta.url),"utf8");

test("career pathway endpoint is authenticated and derives selection from private profile preferences",()=>{
 const start=api.indexOf('router.get("/game/career-pathways"');
 const end=api.indexOf('router.patch("/game/profile"',start);
 assert.ok(start>0&&end>start);
 const route=api.slice(start,end);
 assert.match(route,/resolveGameSession\(req\)/);
 assert.match(route,/profile\.profile_preferences/);
 assert.match(route,/listCareerPathways\(/);
 assert.match(route,/Cache-Control","no-store"/);
 assert.match(route,/financialValue:false/);
 assert.ok(route.includes("review_status='approved'"));
 assert.match(route,/completedActivitySlugs/);
});

test("skill mission claims require both level and XP and expose XP requirement in activity catalog",()=>{
 assert.match(api,/min_level,min_xp,verification_mode/);
 assert.ok(api.includes("total_xp)<Number(activity.rows[0].min_xp)"));
 assert.match(api,/previousCareerSkillActivity\(activitySlug\)/);
 assert.ok(api.includes("previousSkillActivity"));
 assert.ok(api.includes("review_status='approved'"));
});

test("profile renders the skill tree from the authenticated endpoint without HTML injection",()=>{
 assert.match(profileHtml,/id="careerSkillTree"/);
 assert.match(profileHtml,/id="careerTreeStatus"/);
 assert.match(profileJs,/get\("\/game\/career-pathways"\)/);
 assert.match(profileJs,/document\.createElement\("article"\)/);
 assert.match(profileJs,/title\.textContent=skill\.order/);
 assert.doesNotMatch(profileJs,/careerSkillTree\.innerHTML/);
});
