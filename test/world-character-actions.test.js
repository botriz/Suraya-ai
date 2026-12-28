import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const game=await readFile(new URL("../public/world/play.html",import.meta.url),"utf8");
const profile=await readFile(new URL("../public/world/profile.js",import.meta.url),"utf8");
const builder=await readFile(new URL("../public/world/character-builder.js",import.meta.url),"utf8");
const smoke=await readFile(new URL("../scripts/mobile-browser-smoke.mjs",import.meta.url),"utf8");
const credits=await readFile(new URL("../docs/CHARACTER-ASSET-CREDITS.md",import.meta.url),"utf8");
const publicCredits=await readFile(new URL("../public/world/credits.html",import.meta.url),"utf8");

test("live player requests real rest, sitting, climbing and emote clips",()=>{
 for(const clip of ["sit_down","sit_idle","stand_up","lie_down","sleep","get_up_from_back","climb_ladder_up","climb_ladder_down","ledge_hang","ledge_climb_up","wave","talk_gestures","cheer","laugh","clap","dance_groove","thumbs_up","bow"])assert.ok(game.includes('"'+clip+'"'),clip);
});

test("rest state chains lie down to sleep and get-up, while locking movement",()=>{
 for(const token of ['actions.lieDown','actions.sleep','actions.getUp','restMode==="lyingDown"','restMode="sleeping"','restMode==="waking"','isResting=false','const forward=isSitting||isResting?0:','const side=isSitting||isResting?0:','function startRest()','function wakeFromRest()'])assert.ok(game.includes(token),token);
});

test("mobile action drawer exposes rest and social emotes but fails closed without clips",()=>{
 for(const token of ['id="actionsMenu"','function openCharacterActions()','rest.dataset.characterAction="rest"','rest.disabled=isSitting||(isResting?!controller?.actions.getUp:!restAvailable)','button.disabled=isSitting||isResting||!controller?.actions[key]','حرکات و ژست‌های کاراکتر'])assert.ok(game.includes(token),token);
 for(const token of ["#actionsMenu","data-character-action=\"rest\"","restAction.isDisabled()"])assert.ok(smoke.includes(token),token);
});

test("profile studio previews rest and climbing animations from the loaded model",()=>{
 for(const token of ['["lieDown",/lie_down/i','["sleep",/sleep/i','["climbUp",/climb_ladder_up/i','["climbDown",/climb_ladder_down/i','["ledgeHang",/ledge_hang/i','["ledgeClimb",/ledge_climb_up/i','profileSleepAnimationName','avatarAnimationSelect','profileAnimationGroups','avatarAnimationPlay'])assert.ok(profile.includes(token),token);
});

test("character generator is pinned and third-party credits are documented",()=>{
 assert.match(builder,/ara3d@0\.34\.0\/\+esm/);
 assert.match(credits,/MakeHuman system assets/);
 assert.match(credits,/CMU Graphics Lab/);
 assert.match(credits,/MIT/);
});

test("character credits are publicly accessible from the in-game menu",()=>{
 assert.ok(game.includes('/world/credits.html'));
 for(const token of ["100STYLE Dataset — Ian Mason","CC BY 4.0","CMU Graphics Lab","The 100STYLE Dataset — Ian Mason"])assert.ok(publicCredits.includes(token),token);
 assert.match(publicCredits,/mocap\.cs\.cmu\.edu/);
});
