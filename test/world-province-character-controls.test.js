import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

const page = await readFile(new URL("../public/world/province.html", import.meta.url), "utf8");
const api = await readFile(new URL("../world/world-api.js", import.meta.url), "utf8");
const manifest = await readFile(new URL("../public/world/manifest.json", import.meta.url), "utf8");

test("province character model has human facial anatomy and articulated limbs", () => {
  assert.match(page,/function avatar\(/);
  assert.match(page,/new THREE\.CapsuleGeometry/);
  assert.match(page,/const shoulders=\[\],elbows=\[\],hips=\[\],knees=\[\]/);
  assert.match(page,/sphere\(head,.235/);
  assert.match(page,/const nose=/);
  assert.match(page,/const mouth=/);
  assert.match(page,/const eyes=\[\]/);
  assert.match(page,/function animateAvatar/);
  for (const pose of ["sit","lie","sleep","wave","climb","cheer"]) assert.match(page,new RegExp('pose==="'+pose+'"'));
});

test("province streetscape includes detailed facades, street furniture and local architectural motifs", () => {
  assert.match(page,/function makeBuilding/);
  assert.match(page,/windowGlass/);
  assert.match(page,/بازار محلی/);
  assert.match(page,/new THREE\.SphereGeometry\(5,24,16/);
  assert.match(page,/Street furniture/);
  assert.match(page,/stairZones\.push/);
  assert.match(page,/نمایش کامل/);
});

test("player can configure keyboard bindings, touch layout, camera and immersive mode", () => {
  assert.match(page,/surayaControlsV2/);
  assert.match(page,/function openControlSettings/);
  assert.match(page,/function enableLayoutEditing/);
  assert.match(page,/controlsConfig\.positions/);
  assert.match(page,/controlsConfig\.sensitivity/);
  assert.match(page,/controlsConfig\.joystickSide/);
  assert.match(page,/requestFullscreen/);
  assert.match(page,/data-pose="sleep"/);
  assert.match(page,/data-pose="climb"/);
});

test("player life hub connects to missions, private homestead and reviewed character progression", () => {
  assert.match(page,/function openLifeHub/);
  assert.match(page,/\/game\/activities/);
  assert.match(page,/\/game\/homestead/);
  assert.match(page,/\/game\/homestead\/place/);
  assert.match(page,/\/game\/activities\/claim/);
  assert.match(page,/\/game\/character/);
  assert.match(page,/در انتظار بازبینی انسانی/);
  assert.match(page,/پرداخت بانکی و کیف پول مالی هنوز فعال نشده است/);
});

test("game clock uses real Tehran time and paid currency is not advertised as active", () => {
  assert.match(page,/timeZone:"Asia\/Tehran"/);
  assert.match(api,/worldVersion: "0\.25\.0"/);
  assert.match(api,/humanProportionedAvatarRig: true/);
  assert.match(api,/customizableTouchAndKeyboardControls: true/);
  assert.match(manifest,/"version": "0\.25\.0"/);
  assert.match(manifest,/"realPayments": false/);
});

test("province inline module parses as valid JavaScript", () => {
  const match = page.match(/<script type="module">([\\s\\S]*?)<\\/script>/);
  assert.ok(match, "province module script exists");
  const source = match[1].replace(/^import\\s+.*?;\\s*$/gm, "");
  assert.doesNotThrow(() => new Script(source, { filename: "province.html#module" }));
});
