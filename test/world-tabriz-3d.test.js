import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page=await readFile(new URL("../public/world/tabriz-3d.html",import.meta.url),"utf8");
const portal=await readFile(new URL("../public/world/index.html",import.meta.url),"utf8");
const game=await readFile(new URL("../public/world/play.html",import.meta.url),"utf8");
test("3D Tabriz view builds geometry from bounded OSM features",()=>{
 for(const token of ["overpass-api.de/api/interpreter","BBOX={south:38.055,north:38.093,west:46.268,east:46.328}","way[\"building\"]","way[\"highway\"]","ExtrudeGeometry","© مشارکت‌کنندگان OpenStreetMap"]) assert.ok(page.includes(token),token);
});
test("3D map distinguishes tagged and estimated building heights",()=>{
 assert.ok(page.includes('tags["building:levels"]'));
 assert.ok(page.includes("ارتفاع بدون برچسب، تخمینی است"));
});
test("3D city view is reachable from the world portal and playable city",()=>{
 assert.ok(portal.includes("tabriz-3d.html"));
 assert.ok(game.includes("tabriz-3d.html"));
});

test("3D Tabriz supports mobile joystick and third-person walking",()=>{
 for(const token of ['id="movePad"','id="moveStick"','function updateExplorer(dt)','new THREE.CapsuleGeometry(.34,.62','KeyW','ArrowUp','camera.lookAt(target)']) assert.ok(page.includes(token),token);
});

test("3D Tabriz exposes mapped heritage points and existing mission catalog",()=>{
 for(const token of ['grand-bazaar','blue-mosque','/api/world/v1/game/activities','function updateNearbyLandmark()','id="interactBtn"','suraya-tabriz-discoveries-v1','تأیید انسانی لازم است']) assert.ok(page.includes(token),token);
});
