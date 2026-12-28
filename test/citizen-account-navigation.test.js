import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const html=await readFile(new URL("../public/world/profile.html",import.meta.url),"utf8");
const nav=await readFile(new URL("../public/world/profile-navigation.js",import.meta.url),"utf8");
const css=await readFile(new URL("../public/world/profile-navigation.css",import.meta.url),"utf8");
const profile=await readFile(new URL("../public/world/profile.js",import.meta.url),"utf8");
const owner=await readFile(new URL("../public/world/owner.js",import.meta.url),"utf8");

test("citizen account is a viewport-fitted app with a mobile drawer instead of a horizontal nav rail",()=>{
 for(const token of ['id="citizenNavToggle"','id="citizenSidebar"','id="citizenNavOverlay"','/world/profile-navigation.css','data-open-tab="character"','data-open-tab="pathways"','id="tab-privacy"'])assert.ok(html.includes(token)||nav.includes(token),token);
 assert.match(css,/height:100dvh/);
 assert.match(css,/.sidebar.open/);
 assert.match(css,/overflow-y:auto/);
 assert.match(nav,/event.key==="Escape"/);
 assert.match(nav,/aria-expanded/);
});

test("citizen character studio exposes only animations actually present in the loaded model",()=>{
 for(const token of ['id="avatarAnimationPanel"','id="avatarAnimationButtons"','id="avatarAnimationStatus"'])assert.ok(html.includes(token),token);
 for(const token of ["animations:[\"idle\",\"walk\",\"run\",\"jump_start\"","punch_combo","kick_roundhouse","slide_tackle","vault_over","renderProfileAnimationControls(hero.animations||[])","renderProfileAnimationControls(gltf.animations||[])","bindProfileAnimationReturn(hero.animations||[])","humanModelMixer.clipAction(clip)","setLoop(oneShot?THREE.LoopOnce:THREE.LoopRepeat","fadeIn(.16)","item.name===name"])assert.ok(profile.includes(token),token);
 assert.match(profile,/profileAnimationLabels/);
});

test("citizen navigation and profile animation scripts have valid module syntax",()=>{
 for(const source of [nav,profile]){
  const result=spawnSync(process.execPath,["--check","--input-type=module"],{input:source,encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
 }
});

test("owner console keeps separate dashboard pages and closes the mobile drawer accessibly",()=>{
 for(const token of ['data-page="dashboard"','data-page="operations"','data-page="settings"','data-page="governance"','aria-expanded','event.key==="Escape"'])assert.ok(owner.includes(token),token);
});
