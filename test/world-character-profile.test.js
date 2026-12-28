import test from "node:test";
import assert from "node:assert/strict";
import { validateCharacterProfile, characterProfileDefaults } from "../world/character-profile.js";

test("profile defaults are safe and private",()=>{
 const value=characterProfileDefaults("آوا");
 assert.equal(value.displayName,"آوا");
 assert.equal(value.profileVisibility,"private");
 assert.equal(value.companionStyle,"none");
});
test("profile accepts only allowlisted appearance and palette values",()=>{
 const value=validateCharacterProfile({displayName:"کاوشگر",avatarStyle:"engineer",outfitColor:"#315a57",profileVisibility:"public",preferences:{showAchievements:true,faceSeed:42}});
 assert.equal(value.avatarStyle,"engineer");
 assert.equal(value.profileVisibility,"public");
 assert.equal(value.preferences.faceSeed,42);
 assert.equal(value.preferences.showAchievements,true);
 assert.throws(()=>validateCharacterProfile({displayName:"x",avatarStyle:"unknown"}));
 assert.throws(()=>validateCharacterProfile({displayName:"x",outfitColor:"#ff00ff"}));
});
test("profile rejects HTML, oversized biography, and unknown keys",()=>{
 assert.throws(()=>validateCharacterProfile({displayName:"<script>"}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",biography:"x".repeat(281)}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",admin:true}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{tracking:true}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{faceSeed:-1}}));
});

test("profile validates scenario-ready showcase preferences",()=>{
 const value=validateCharacterProfile({displayName:"آوا",preferences:{
  profileMotto:"هر روز یک کشف تازه",featuredScenario:"cooperative",
  preferredTeamRole:"strategist",playstyle:"tactical"
 }});
 assert.equal(value.preferences.profileMotto,"هر روز یک کشف تازه");
 assert.equal(value.preferences.featuredScenario,"cooperative");
 assert.equal(value.preferences.preferredTeamRole,"strategist");
 assert.equal(value.preferences.playstyle,"tactical");
});
test("profile rejects unsafe or unknown showcase preferences",()=>{
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{profileMotto:"<script>alert(1)</script>"}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{profileMotto:"x".repeat(71)}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{featuredScenario:"money-prize"}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{preferredTeamRole:"admin"}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{playstyle:"unknown"}}));
});

test("character presentation preferences are bounded and independent of citizen identity",()=>{
 const value=validateCharacterProfile({displayName:"آوا",preferences:{characterGender:0,characterAgeYears:42}});
 assert.equal(value.preferences.characterGender,0);
 assert.equal(value.preferences.characterAgeYears,42);
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterGender:2}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterAgeYears:17}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterAgeYears:91}}));
});

test("profile validates allowlisted character face and equipment preferences",()=>{
 const value=validateCharacterProfile({displayName:"آوا",hairStyle:"box_braids",preferences:{
  characterEyeColor:"green",characterSkinTint:"#b98158",characterFacialHair:"goatee",characterAccessory:"helmet"
 }});
 assert.equal(value.hairStyle,"box_braids");
 assert.equal(value.preferences.characterEyeColor,"green");
 assert.equal(value.preferences.characterSkinTint,"#b98158");
 assert.equal(value.preferences.characterFacialHair,"goatee");
 assert.equal(value.preferences.characterAccessory,"helmet");
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterEyeColor:"ultraviolet"}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterSkinTint:"#123456"}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterFacialHair:"wizard_beard"}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterAccessory:"unknown_item"}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",hairStyle:"unknown_hair"}));
});

test("profile validates only the supported face morphology modifiers and bounds",()=>{
 const modifiers={"eyes/eye-scale":0.4,"nose/nose-scale-horiz":-0.2,"chin/chin-width":0.1,"chin/chin-prominent":0,"cheek/cheek-bones":-0.5,"mouth/mouth-scale-horiz":0.25};
 const value=validateCharacterProfile({displayName:"آوا",preferences:{characterFaceModifiers:modifiers}});
 assert.deepEqual(value.preferences.characterFaceModifiers,modifiers);
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterFaceModifiers:{"eyes/unknown":0.2}}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterFaceModifiers:{"eyes/eye-scale":1.5}}}));
 assert.throws(()=>validateCharacterProfile({displayName:"آوا",preferences:{characterFaceModifiers:{"eyes/eye-scale":"0.4"}}}));
});
