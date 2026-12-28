import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const html=await readFile(new URL("../public/world/profile.html",import.meta.url),"utf8");
const citizenHtml=await readFile(new URL("../public/world/citizen.html",import.meta.url),"utf8");
const js=await readFile(new URL("../public/world/profile.js",import.meta.url),"utf8");
const citizenJs=await readFile(new URL("../public/world/citizen.js",import.meta.url),"utf8");
const api=await readFile(new URL("../world/world-api.js",import.meta.url),"utf8");
const server=await readFile(new URL("../server.js",import.meta.url),"utf8");
const game=await readFile(new URL("../public/world/play.html",import.meta.url),"utf8");
const builder=await readFile(new URL("../public/world/character-builder.js",import.meta.url),"utf8");

test("profile studio is mobile-first and includes dedicated profile sections",()=>{
 for(const token of ['id="avatarStage"','data-tab="overview"','data-tab="character"','data-tab="achievements"','data-tab="career"','data-tab="collection"','data-tab="social"','data-tab="services"','data-tab="privacy"','/world/play.html','/world/businesses.html'])assert.ok(html.includes(token),token);
 assert.match(html,/@media\(max-width:560px\)/);
});
test("profile studio connects to authenticated profile endpoints and persists user-selected appearance",()=>{
 for(const token of ['/api/world/v1/game/profile','/game/session','/api/world/v1/identity/challenge','surayaGameSessionToken','showAchievements','analyticsConsent','personalizationConsent'])assert.ok(js.includes(token),token);
 assert.match(api,/router\.get\("\/game\/profile"/);
 assert.match(api,/router\.patch\("\/game\/profile"/);
 assert.match(api,/router\.get\("\/game\/profiles\/:publicId"/);
 assert.match(api,/preferences:\{faceSeed:Number\(prefs\.faceSeed\?\?1\),characterGender:/);
 assert.match(api,/characterAgeYears:/);
 assert.match(api,/characterEyeColor:/);
 assert.match(api,/characterSkinTint:/);
 assert.match(api,/characterFacialHair:/);
 assert.match(api,/characterAccessory:/);
 assert.match(api,/characterFaceModifiers:/);
 assert.match(html,/character-advanced/);
});
test("profile studio uses WebGL preview and valid JavaScript syntax",()=>{
 assert.match(js,/new THREE\.WebGLRenderer/);
 assert.match(js,/suraya-human\.glb/);
 assert.match(js,/new GLTFLoader\(\)/);
 assert.match(js,/createAraCharacter\(profile/);
 assert.match(builder,/hairTint/);
 assert.match(builder,/outfitTint/);
 assert.match(builder,/muscle:/);
 assert.match(builder,/The Adventurer/);
 assert.match(html,/id="newFaceButton"/);
 assert.match(builder,/newFace:/);
 assert.match(js,/cloneSkeleton\(humanModelTemplate\)/);
 assert.match(js,/careerMissions/);
 assert.match(js,/copyProfileLink/);
 const result=spawnSync(process.execPath,["--check","--input-type=module"],{input:js,encoding:"utf8"});
 assert.equal(result.status,0,result.stderr||result.stdout);
});
test("profile migration is registered at startup and version is exposed",()=>{
 assert.match(server,/025_world_character_profile_studio\.sql/);
 assert.match(api,/worldVersion: "0\.36\.0"/);
 assert.match(api,/characterProfileStudio: true/);
});

test("public citizen card renders only explicitly shared scenario showcase preferences",()=>{
 assert.match(api,/if\(prefs\.showActivity===true\)/);
 assert.match(api,/publicProfile\.showcase=/);
 assert.match(citizenHtml,/id="showcase"/);
 assert.match(citizenJs,/p\.showcase/);
 assert.match(citizenJs,/showcaseScenario/);
});
