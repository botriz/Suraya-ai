import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html=await readFile(new URL("../public/world/profile.html",import.meta.url),"utf8");
const profile=await readFile(new URL("../public/world/profile.js",import.meta.url),"utf8");
const css=await readFile(new URL("../public/world/profile-navigation.css",import.meta.url),"utf8");
const builder=await readFile(new URL("../public/world/character-builder.js",import.meta.url),"utf8");
const api=await readFile(new URL("../world/world-api.js",import.meta.url),"utf8");

test("profile exposes six compact facial morphology controls",()=>{
 for(const id of ["faceEyeScale","faceNoseWidth","faceChinWidth","faceChinProminence","faceCheekBones","faceMouthWidth"])assert.ok(html.includes('id="'+id+'"'),id);
 assert.equal((html.match(/class="face-morph-control"/g)||[]).length,6);
 assert.ok(css.includes(".face-morph-grid"));
});

test("facial morphology values persist in profile preferences and local loadouts",()=>{
 for(const token of ["characterFaceModifiers","readCharacterFaceModifiers","setCharacterFaceModifiers","appearance.characterFaceModifiers","faceModifierMap"])assert.ok(profile.includes(token),token);
});

test("builder and public profile use the same bounded modifier allowlist",()=>{
 assert.ok(builder.includes("modifiers:prefs.characterFaceModifiers"));
 for(const key of ["eyes/eye-scale","nose/nose-scale-horiz","chin/chin-width","chin/chin-prominent","cheek/cheek-bones","mouth/mouth-scale-horiz"])assert.ok(api.includes(key),key);
 assert.ok(api.includes("sanitizeCharacterFaceModifiers"));
});
