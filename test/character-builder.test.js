import test from "node:test";
import assert from "node:assert/strict";
import { createAraCharacterInput } from "../public/world/character-builder.js";

test("Ara character input uses the selected character presentation and adult age",()=>{
 const female=createAraCharacterInput({displayName:"آوا",avatarStyle:"traveler",outfitStyle:"urban",preferences:{characterGender:0,characterAgeYears:42}});
 assert.equal(female.params.gender,0);
 assert.equal(female.params.ageYears,42);
 assert.equal(female.params.name,"آوا");
 assert.equal(female.params.outfit,"female_casualsuit01");
 assert.equal(female.params.facialHair,"none");
 const male=createAraCharacterInput({displayName:"کاوشگر",avatarStyle:"engineer",outfitStyle:"urban",preferences:{characterGender:1,characterAgeYears:35}});
 assert.equal(male.params.gender,1);
 assert.equal(male.params.ageYears,35);
 assert.equal(male.params.outfit,"male_casualsuit01");
});

test("Ara character input safely defaults invalid legacy presentation values",()=>{
 const input=createAraCharacterInput({preferences:{characterGender:7,characterAgeYears:9}});
 assert.equal(input.params.gender,1);
 assert.equal(input.params.ageYears,25);
});

test("Ara character input applies facial, hair, eye and equipment selections",()=>{
 const input=createAraCharacterInput({displayName:"سازنده",hairStyle:"mohawk",hairColor:"#6c3e32",outfitStyle:"sport",preferences:{
  characterGender:1,characterAgeYears:38,characterEyeColor:"green",characterSkinTint:"#b98158",
  characterFacialHair:"short_beard",characterAccessory:"helmet"
 }});
 assert.equal(input.params.hair,"mohawk");
 assert.equal(input.params.eyes,"green");
 assert.equal(input.params.skinTint,"#b98158");
 assert.equal(input.params.facialHair,"short_beard");
 assert.equal(input.params.beardColor,"#6c3e32");
 assert.deepEqual(input.params.accessories,["helmet"]);
 assert.equal(input.params.outfit,"male_casualsuit04");
});

test("female character presentation suppresses facial hair while retaining compatible outfit",()=>{
 const input=createAraCharacterInput({outfitStyle:"sport",preferences:{characterGender:0,characterFacialHair:"full_beard",characterAccessory:"goggles"}});
 assert.equal(input.params.facialHair,"none");
 assert.equal(input.params.outfit,"female_sportsuit01");
 assert.deepEqual(input.params.accessories,["goggles"]);
});

test("Ara character builder applies bounded face modifiers",()=>{
 const modifiers={"eyes/eye-scale":0.4,"nose/nose-scale-horiz":-0.2,"chin/chin-width":0.1,"chin/chin-prominent":0,"cheek/cheek-bones":-0.5,"mouth/mouth-scale-horiz":0.25};
 const input=createAraCharacterInput({preferences:{characterFaceModifiers:modifiers}});
 assert.deepEqual(input.params.modifiers,modifiers);
});
