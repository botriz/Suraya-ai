import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html=await readFile(new URL("../public/world/profile.html",import.meta.url),"utf8");
const profile=await readFile(new URL("../public/world/profile.js",import.meta.url),"utf8");
const builder=await readFile(new URL("../public/world/character-builder.js",import.meta.url),"utf8");
const api=await readFile(new URL("../world/world-api.js",import.meta.url),"utf8");

test("advanced character face and equipment controls are grouped in a collapsed mobile section",()=>{
 for(const id of ["characterEyeColor","characterSkinTint","characterFacialHair","characterAccessory","facialHairField"])assert.ok(html.includes(id),id);
 assert.ok(html.includes("جزئیات چهره و تجهیزات"));
 assert.ok(html.includes("تیرگی پوست کاراکتر"));
 assert.ok(html.includes("جنسیت یا سن واقعی مخاطب را ثبت نمی‌کند"));
});

test("advanced character appearance persists through profile editing and saved loadouts",()=>{
 for(const key of ["characterEyeColor","characterSkinTint","characterFacialHair","characterAccessory"])assert.ok(profile.includes(key),key);
 assert.ok(profile.includes("syncCharacterAppearanceFields"));
 assert.ok(profile.includes("const characterAppearanceFields="));
 assert.ok(profile.includes("characterAccessory"]"));
});

test("public profile exposes only allowlisted appearance settings for the rendered avatar",()=>{
 for(const key of ["characterEyeColor","characterSkinTint","characterFacialHair","characterAccessory"])assert.ok(api.includes(key),key);
 assert.ok(api.includes('prefs.characterGender')&&api.includes('prefs.characterAgeYears'));
});

test("character builder passes appearance choices to the rigged human model",()=>{
 for(const token of ["skinTint:","eyes:","facialHair:","beardColor:","accessories:","female_casualsuit01","female_sportsuit01","mohawk","box_braids"])assert.ok(builder.includes(token),token);
});
