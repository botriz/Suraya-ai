import test from "node:test";
import assert from "node:assert/strict";
import { createAraCharacterInput } from "../public/world/character-builder.js";

test("Ara character input uses the selected character presentation and adult age",()=>{
 const female=createAraCharacterInput({displayName:"آوا",avatarStyle:"traveler",outfitStyle:"urban",preferences:{characterGender:0,characterAgeYears:42}});
 assert.equal(female.params.gender,0);
 assert.equal(female.params.ageYears,42);
 assert.equal(female.params.name,"آوا");
 assert.equal(female.params.outfit,undefined);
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
