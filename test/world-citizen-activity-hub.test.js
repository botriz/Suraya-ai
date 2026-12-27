import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page=await readFile(new URL("../public/world/activities.html",import.meta.url),"utf8");
const lobby=await readFile(new URL("../public/world/lobby.html",import.meta.url),"utf8");
const game=await readFile(new URL("../public/world/game.html",import.meta.url),"utf8");

test("citizen activity hub exposes categorized life paths and existing destinations",()=>{
 for(const token of ['data-filter="all"','data-filter="learn"','data-filter="city"','data-filter="work"','data-filter="explore"','data-filter="social"','/world/lab.html','/world/province.html','/world/businesses.html','/world/explorer.html','/world/visitors.html','/world/sensory-nature.html','/world/creators.html','/world/play.html','/world/profile.html','/world/profile.html#career'])assert.ok(page.includes(token),token);
 assert.match(page,/cards\.forEach\(card=>card\.hidden=/);\n assert.match(page,/aria-pressed/);
 assert.match(page,/@media\(max-width:520px\)/);
});

test("lobby and mission center link to the categorized activity hub",()=>{
 assert.ok(lobby.includes('href="/world/activities.html"'));
 assert.ok(game.includes('href="/world/activities.html"'));
});
