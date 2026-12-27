import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page=await readFile(new URL("../public/world/settings.html",import.meta.url),"utf8");
const lobby=await readFile(new URL("../public/world/lobby.html",import.meta.url),"utf8");
const game=await readFile(new URL("../public/world/play.html",import.meta.url),"utf8");

test("game settings center exposes independent display, controls, audio and accessibility sections",()=>{
 for(const token of ['id="display"','id="controls"','id="audio"','id="access"','data-setting="graphics"','data-setting="fps"','data-setting="camera"','data-setting="movement"','data-setting="leftHanded"','data-setting="ambient"','data-setting="music"','data-setting="reducedMotion"','data-setting="highContrast"','id="landscape"','id="reset"'])assert.ok(page.includes(token),token);
 assert.match(page,/localStorage\.setItem\(KEY/);
 assert.match(page,/requestFullscreen/);
 assert.match(page,/orientation\?\.lock\?\.\("landscape"\)/);
 assert.match(page,/@media\(max-width:720px\)/);
});

test("lobby settings drawer links to dedicated game settings page",()=>{
 assert.ok(lobby.includes('href="/world/settings.html"'));
 assert.ok(game.includes('href="/world/settings.html"'));
 assert.ok(game.includes('href="/world/activities.html"'));
});
