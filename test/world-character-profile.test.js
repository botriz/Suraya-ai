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
