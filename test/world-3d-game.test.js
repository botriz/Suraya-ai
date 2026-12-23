import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const html = await readFile(new URL("../public/world/play.html", import.meta.url), "utf8");

test("3D city page contains a real WebGL third-person scene", () => {
  assert.match(html, /three\.module\.js/);
  assert.match(html, /new THREE\.WebGLRenderer/);
  assert.match(html, /PerspectiveCamera/);
  assert.match(html, /function animate\(/);
  assert.match(html, /function building\(/);
  assert.match(html, /const player=new THREE\.Group/);
});

test("3D city page includes keyboard and mobile movement controls", () => {
  for (const token of ['id="joy"', 'id="interact"', 'id="jump"', 'keydown', 'pointermove', 'renderer.domElement']) {
    assert.ok(html.includes(token), `Missing control: ${token}`);
  }
});

test("3D city prototype has interactive locations and transparent non-financial collectibles", () => {
  for (const token of ["میدان مرکزی", "بازار بزرگ", "پارک ائل‌گلی", "کارگاه سازندگان", "رصدخانه شهر", "بدون ارزش مالی یا انتقال", "/world/identity.html", "/world/game.html", "ورود آنلاین", "گفت‌وگوی شهر", "/api/world/v1/game/presence", "/api/world/v1/game/chat"]) {
    assert.ok(html.includes(token), `Missing world feature: ${token}`);
  }
  assert.match(html, /نقشه یک محیط بازی الهام‌گرفته از تبریز/);
  assert.match(html, /بازیکنان با هویت دیجیتال/);
});

test("3D city inline module has valid JavaScript syntax", () => {
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, "Missing game module");
  const checked = spawnSync(process.execPath, ["--check", "--input-type=module"], { input: match[1], encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
});

test("3D city landmarks connect to the reviewed citizen mission system", () => {
  for (const token of [
    'id="questsBtn"',
    'function openMissions(',
    'function openMissionClaim(',
    '/api/world/v1/game/activities',
    '/api/world/v1/identity/challenge',
    '/api/world/v1/game/activities/claim',
    'purpose:"game-activity"',
    'city-explorer',
    'heritage-curation',
    'green-city',
    'neighborhood-story',
    'ارزیابی خودکار شاهپر',
    'برای ارزیابی خودکار شاهپر در صف قرار گرفت'
  ]) {
    assert.ok(html.includes(token), `Missing mission integration: ${token}`);
  }
});


test("3D city renders centrally simulated virtual residents and industry status", () => {
  for (const token of [
    'id="residentBtn"',
    'function loadCityResidents(',
    'function openResidents(',
    '/api/world/v1/game/residents',
    '/api/world/v1/game/industry',
    'شهروندان',
    'عامل‌های مجازی',
    'هیچ دستگاه، حساب، پول یا خدمت بیرونی'
  ]) {
    assert.ok(html.includes(token), `Missing resident simulation feature: ${token}`);
  }
});


test("3D city supports zoom, seated bench interaction, collision and unique citizens", () => {
  for (const token of [
    'id="zoomIn"', 'id="zoomOut"', 'cameraDistance',
    'pinchStart', 'renderer.domElement.addEventListener("wheel"',
    'const benchObjects=[]', 'function blocked(x,z)',
    'isSitting', 'روی نیمکت نشستی', 'از روی نیمکت بلند شدی.',
    'function citizenRig(seed,palette)', 'citizen-',
    'const group=citizenRig(seed)'
  ]) {
    assert.ok(html.includes(token), `Missing interaction feature: ${token}`);
  }
  assert.doesNotMatch(html, /badgeCtx\.fillText\(String\(resident\.display_name\)/);
  assert.doesNotMatch(html, /labelCtx\.fillText\(String\(p\.public_alias/);
});

test("3D city has an expanded multi-district environment and dimensional architecture", () => {
  for (const token of [
    'new THREE.Fog(0x9bbac6,290,690)',
    'new THREE.PlaneGeometry(560,560)',
    'for(let z=-240;z<240;z+=48)',
    'Outer boulevards and sidewalks',
    'Rooftop water tank / service equipment',
    'balconyZ',
    'MathUtils.clamp(player.position.x+dx,-255,255)',
    'const x=80+b.x*scale',
    'scale=.285'
  ]) {
    assert.ok(html.includes(token), `Missing city expansion feature: ${token}`);
  }
});

test("3D gameplay starts with a clear viewport and allows optional HUD overlays", () => {
  for (const token of [
    'id="hudToggle"',
    'document.body.classList.add("world-clean")',
    '.world-clean .hud,.world-clean .wallet',
    'classList.toggle("world-clean")',
    'aria-pressed'
  ]) {
    assert.ok(html.includes(token), `Missing clean HUD feature: ${token}`);
  }
});

test("3D city uses textured streets, detailed facade maps and visible road markings", () => {
  for (const token of [
    'function surfaceTexture(base,seed,kind)',
    'roadTexture=surfaceTexture',
    'walkTexture=surfaceTexture',
    'Fine masonry grain',
    'Floor bands and facade corner trim',
    'Lane separators and pedestrian crossings',
    'crosswalkMat',
    'repeat.set(5,5)'
  ]) assert.ok(html.includes(token), `Missing visual depth feature: ${token}`);
});

test("pedestrians navigate connected sidewalk loops with movement-based walking speed", () => {
  for (const token of [
    "function pedestrianRoute(seed)",
    "const loops=[",
    "route,routeIndex:1,pace:",
    "const target=n.route[n.routeIndex%n.route.length]",
    "n.mesh.position.x+=dx/distance*step",
    "n.routeIndex=(n.routeIndex+1)%n.route.length"
  ]) assert.ok(html.includes(token), `Missing pedestrian navigation feature: ${token}`);
});

test("player appearance is persistent and distinct; citizens have walking animation", () => {
  for (const token of [
    'suraya-avatar-style-seed',
    'const avatarSkin=',
    'const avatarCoat=',
    'const playerHairStyle=',
    'player.userData.avatarFingerprint',
    'g.userData.limbs={arms,legs,elbows,knees,head}',
    'joints.legs.forEach',
    'joints.arms.forEach', 'g.userData.motion={torso,hips}', 'n.walkPhase', 'const gait=Math.sin(n.walkPhase)', 'motion.torso.rotation.z', 'Math.atan2(dx,dz)'
  ]) assert.ok(html.includes(token), `Missing character identity feature: ${token}`);
});

test("clean gameplay hides all nonessential headings and uses compact controls", () => {
  for (const token of [
    '.world-clean .top .brand,.world-clean .top .profile',
    '.world-clean .top-actions .ui-btn:not(#hudToggle):not(#menuBtn)',
    'aria-label="نمایش اطلاعات"',
    'aria-label="منوی جهان"',
    'aria-label="ارسال پیشنهاد به ثریا"'
  ]) assert.ok(html.includes(token), `Missing clean mobile interface feature: ${token}`);
});

test("player avatar has a layered anatomical face instead of dot-only facial marks", () => {
  for (const token of [
    "faceWhite", "irisMat", "pupilMat", "noseBridge", "upperLip",
    "lowerLip", "const jaw=", "innerEar", "TorusGeometry(.046"
  ]) assert.ok(html.includes(token), `Missing anatomical face detail: ${token}`);
});

test("citizens use articulated anatomical body rigs with elbow and knee joints", () => {
  for (const token of [
    "Anatomical silhouette: shaped chest/waist",
    "const arms=[],legs=[],elbows=[],knees=[]",
    "const shoulderJoint=new THREE.Group()",
    "const elbow=new THREE.Group()",
    "const hip=new THREE.Group()",
    "const knee=new THREE.Group()",
    "g.userData.limbs={arms,legs,elbows,knees,head}",
    "joints.knees?.forEach",
    "joints.elbows?.forEach"
  ]) assert.ok(html.includes(token), `Missing articulated body feature: ${token}`);
});

test("citizens have individually seeded layered facial anatomy", () => {
  for (const token of ["eyeWhite", "const iris=", "const pupil=", "faceParts", "noseBridge", "const mouth=", "const jaw=", "g.userData.faceParts"]) {
    assert.ok(html.includes(token), `Missing citizen face feature: ${token}`);
  }
});

test("third-person character controls provide full mobile, keyboard, camera and gamepad input", () => {
  for (const token of [
    'id="lookPad"', 'id="runToggle"', 'id="crouchToggle"',
    'id="cameraMode"', 'id="cameraReset"', 'aria-label="دسته حرکت"',
    'function toggleRun()', 'function toggleCrouch()', 'function toggleCamera()',
    'function resetCamera()', 'function readGamepad()', 'navigator.getGamepads',
    'heldKeys.has("w")', 'heldKeys.has("shift")',
    'camera.position.lerp(safeCameraPosition', 'cameraOcclusionRaycaster', 'cameraOccluders.push(bodyMesh)', 'cameraHit.distance-.38', 'pinchStart',
    'THREE.MathUtils.clamp(pitch+dy*.006,-.12,1.05)',
    'const input=Math.hypot(forward,side)',
    'const crouched=controlState.crouched',
    'aria-pressed="false"'
  ]) assert.ok(html.includes(token), `Missing full character control: ${token}`);
  assert.match(html, /control-deck[\s\S]*?look-zone/);
  assert.match(html, /gamepadButtons=\[\]/);
});

test("3D city uses a lightweight atmospheric sky with horizon-matched fog", () => {
  for (const token of [
    "function createAtmosphericSky()",
    "c.width=1024;c.height=512",
    "THREE.EquirectangularReflectionMapping",
    "sky.addColorStop(0",
    "sky.addColorStop(1",
    "scene.background=createAtmosphericSky()",
    "scene.fog=new THREE.Fog(0xb9cbd0,290,690)"
  ]) assert.ok(html.includes(token), `Missing atmospheric rendering feature: ${token}`);
});

test("3D renderer adapts pixel density for mobile and desktop viewports", () => {
  for (const token of [
    'matchMedia("(max-width: 700px)")',
    'mobileViewport?1.15:1.5',
    'renderer.setPixelRatio(renderPixelRatio)'
  ]) assert.ok(html.includes(token), `Missing adaptive render quality setting: ${token}`);
});

test("citizens have subtle breathing and deterministic eye-blink animation", () => {
  for (const token of [
    "blinkPhase:rand(12)*4.7",
    "motion.chest.scale.y=.28*(1+breath*.018)",
    "const blinkClock=(t+(motion.blinkPhase||0))%4.7",
    "motion.faceParts.slice(eye*4,eye*4+3)",
    "parts[0].scale.y=.78*blink"
  ]) assert.ok(html.includes(token), `Missing citizen expression animation: ${token}`);
});

test("nearby citizens subtly orient their heads toward the player", () => {
  for (const token of [
    "const playerDx=player.position.x-n.mesh.position.x",
    "relativeLook=Math.atan2(Math.sin(",
    "attention=THREE.MathUtils.clamp(1-playerDistance/9,0,1)",
    "THREE.MathUtils.clamp(relativeLook,-.5,.5)*attention*.65"
  ]) assert.ok(html.includes(token), `Missing proximity-aware citizen attention: ${token}`);
});

test("players can open clearly labeled scripted conversations with nearby virtual citizens", () => {
  for (const token of [
    'showSheet("گفت‌وگو با شهروند مجازی","")',
    "npcs.map(n=>({n,distance:",
    "citizen.distance<=3.8",
    "این شهروند یک شخصیت شبیه‌سازی‌شده است",
    "برای رسیدن به میدان مرکزی از مسیر پیاده‌روهای اصلی برو"
  ]) assert.ok(html.includes(token), `Missing virtual citizen conversation behavior: ${token}`);
});

test("player and citizens use a generated rigged human GLB pipeline instead of relying on primitive-only avatars", async () => {
  for (const token of [
    'three/addons/loaders/GLTFLoader.js',
    'three/addons/utils/SkeletonUtils.js',
    'function collectHumanFaceMorphs(',
    'function updateHumanFaceAnimation(',
    'eyeBlinkLeft',
    'eyeBlinkRight',
    'function makeCharacterAnimationController(',
    'function fitHumanModel(',
    'function replaceCitizenVisual(',
    'loadHumanCharacterAssets();',
    'window.__surayaHumanAssetStatus={status:"loaded",manifestVersion:manifest.version',
    'heroProbe=await fetch(heroAssetUrl,{method:"HEAD",cache:"no-store"})',
    '/world/assets/characters/suraya-human.glb',
    '/world/assets/characters/manifest.json',
    'playerAnimationController.mixer.update(dt)',
    'n.animationController.mixer.update(dt)',
    'name.includes("jump_start")',
    'name.includes("sit_idle")',
    'name.includes("talk")&&name.includes("gestures")',
    'n.pauseRemaining=Math.max(0,n.pauseRemaining-dt)',
    'n.socialUntil=clock.elapsedTime+4',
    'playerJumpStarted=true',
    'desiredPlayerAction=playerJumpElapsed<.32?"jumpStart":"jumpAir"'
  ]) assert.ok(html.includes(token), `Missing realistic character pipeline feature: ${token}`);
  const config = JSON.parse(await readFile(new URL("../public/world/characters/suraya-player.json", import.meta.url), "utf8"));
  assert.equal(config.kind, "ara-character");
  assert.equal(config.preset, "The Adventurer");
  assert.equal(config.params.faceShapes, true);
  assert.equal(config.params.speechShapes, true);
  assert.equal(config.params.faceBones, true);
  const workflow = await readFile(new URL("../.github/workflows/generate-human-character-assets.yml", import.meta.url), "utf8");
  for (const token of ["ara3d@0.28.0", "--detail medium --carry backpack", "--detail low --animations idle,walk,run,talk_gestures,look_around,wave,sit_idle,phone_call,clap,cheer", "--animations idle,walk,run,jump_start,jump_air,jump_land,sit_idle,talk_gestures,wave,punch_combo,kick_front,kick_roundhouse,slide_tackle,standing_tackle,vault_over,roll_forward,dodge_left,dodge_right,block", "--random 100-103", "heroDetail: \"medium\"", "citizenDetail: \"low\"", "contents: write", "suraya-human.glb", "manifest.json", "inspectGlb(", "skins=", "jump_start", "talk_gestures", "look_around"]) {
    assert.ok(workflow.includes(token), `Missing reproducible human asset generation step: ${token}`);
  }
});

test("mobile browser smoke verifies generated human GLB assets when they are published", async () => {
  const smoke = await readFile(new URL("../scripts/mobile-browser-smoke.mjs", import.meta.url), "utf8");
  const workflow = await readFile(new URL("../.github/workflows/mobile-browser-smoke.yml", import.meta.url), "utf8");
  for (const token of [
    "hasPublishedHumanAssets",
    "EXPECT_HUMAN_ASSETS",
    "expectHumanAssets && !hasPublishedHumanAssets",
    "['loaded', 'hero-loaded', 'fallback'].includes(window.__surayaHumanAssetStatus?.status)",
    "characterStatus.citizens < 4",
    "characterStatus.manifestVersion >= 3",
    "characterStatus.citizenAnimations",
    "Generated ${label} is missing animation",
    "humanAssets: await page.evaluate",
    "Set expected human asset state",
    "EXPECT_HUMAN_ASSETS=false"
  ]) assert.ok((token.includes("EXPECT_HUMAN") || token.includes("Set expected")) ? workflow.includes(token) : smoke.includes(token), `Missing real character asset browser verification: ${token}`);
});

test("profile mobile smoke checks the player identity layout independently",async()=>{
 const smoke=await readFile(new URL("../scripts/profile-mobile-smoke.mjs",import.meta.url),"utf8");
 const workflow=await readFile(new URL("../.github/workflows/mobile-browser-smoke.yml",import.meta.url),"utf8");
 assert.match(smoke,/#avatarStage/);
 assert.match(smoke,/scrollWidth/);
 assert.match(smoke,/career/);
 assert.match(smoke,/collection/);
 assert.match(workflow,/node scripts\/profile-mobile-smoke\.mjs/);
});
test("published Suraya human character bundle contains real skinned GLB models and required animation clips", async () => {
  const root = new URL("../public/world/assets/characters/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"));
  assert.equal(manifest.generator, "Ara 3D Gen 0.28.0");
  assert.equal(manifest.version, 3, "main branch must publish the combat and parkour human animation bundle");
  assert.ok(Array.isArray(manifest.citizens) && manifest.citizens.length >= 4);
  const inspect = async (file, requiredClips) => {
    const data = await readFile(new URL(file, root));
    assert.equal(data.toString("ascii", 0, 4), "glTF", `${file} must be a GLB file`);
    assert.equal(data.readUInt32LE(4), 2, `${file} must use glTF 2.0`);
    const jsonLength = data.readUInt32LE(12);
    assert.equal(data.readUInt32LE(16), 0x4e4f534a);
    const gltf = JSON.parse(data.toString("utf8", 20, 20 + jsonLength));
    assert.ok(gltf.meshes?.length, `${file} must contain a mesh`);
    assert.ok(gltf.skins?.length, `${file} must contain a rigged skin`);
    const normalize = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const clips = (gltf.animations || []).map(animation => normalize(animation.name));
    for (const clip of requiredClips) {
      const parts = clip.split("_");
      assert.ok(clips.some(name => name.includes(clip) || parts.every(part => name.includes(part))), `${file} must include ${clip}`);
    }
  };
  const extended = manifest.version >= 3;
  await inspect(manifest.hero, extended ? ["idle", "walk", "run", "jump_start", "jump_air", "jump_land", "sit_idle", "talk_gestures", "wave", "punch_combo", "kick_front", "kick_roundhouse", "slide_tackle", "vault_over", "roll_forward", "dodge_left", "dodge_right", "block"] : ["idle", "walk", "run"]);
  for (const citizen of manifest.citizens) await inspect(citizen, extended ? ["idle", "walk", "run", "talk_gestures", "look_around", "wave", "sit_idle", "phone_call", "clap", "cheer"] : ["idle", "walk"]);
});

test("landscape-first game view, icon-only combat controls and editable mobile layout are present", () => {
  for (const token of [
    'id="portraitGate"', 'id="orientationToggle"', 'requestFullscreen', 'lock?.("landscape")',
    'data-layout-control="move"', 'data-layout-control="look"', 'data-layout-control="actions"',
    'suraya-control-layout-v1', 'id="layoutEditBtn"',
    'id="punch"', 'id="kick"', 'id="tackle"', 'id="vault"',
    'function performAction(name)', 'actionState.dash', 'actionState.vault',
    'title="مشت"', 'title="لگد"', 'title="تکل"', 'title="عبور آکروباتیک از مانع"'
  ]) assert.ok(html.includes(token), `Missing landscape/combat/control-layout feature: ${token}`);
  assert.match(html, /@media\(orientation:portrait\)[\s\S]*?\.portrait-gate/);
});

test("Tabriz OSM road network supplies named streets, street signs and live player map coordinates", () => {
  for (const token of [
    'function loadTabrizRoadNetwork()', 'https://overpass-api.de/api/interpreter',
    'way["highway"]', 'tabrizRoads.push({name,points,kind});',
    'function addStreetNameSign(name,x,z)', 'function tabrizWorldPoint(lat,lon)',
    'id="largeMini"', 'خیابان: ', 'موقعیت: ', 'drawMini();renderer.render(scene,camera)'
  ]) assert.ok(html.includes(token), `Missing OSM city navigation feature: ${token}`);
});

test("citizen profile provides multiple reusable appearance presets without cloning another game's UI", async () => {
  const page = await readFile(new URL("../public/world/profile.html", import.meta.url), "utf8");
  const script = await readFile(new URL("../public/world/profile.js", import.meta.url), "utf8");
  for (const token of ['data-tab="loadouts"', 'id="tab-loadouts"', 'id="loadoutSlots"', 'data-loadout-save="0"', 'data-loadout-apply="3"', 'PERSONAL STYLE ARCHIVE']) {
    assert.ok(page.includes(token), `Missing advanced profile feature: ${token}`);
  }
  for (const token of ['suraya-profile-loadouts-v1', 'function captureLoadout()', 'function applyLoadout(slot)', 'refreshLoadoutSlots()', 'profileDirty=true']) {
    assert.ok(script.includes(token), `Missing profile preset behavior: ${token}`);
  }
});

test("clean landscape gameplay keeps the live minimap visible and exposes a map shortcut", () => {
  assert.match(html, /\.world-clean \.mini\{display:block!important\}/);
  assert.match(html, /id="mapBtn" aria-label="نقشه زنده"/);
  assert.match(html, /\$\("mini"\)\.addEventListener\("click"/);
});

test("high-detail hero uses real punch, kick, tackle and parkour clips", () => {
  for (const token of [
    'name.includes("punch_combo")', 'name.includes("kick_front")',
    'name.includes("slide_tackle")', 'name.includes("vault_over")',
    'name.includes("roll_forward")', 'name.includes("dodge_left")',
    'name.includes("dodge_right")', 'playerAnimationController.actions[actionState.name]',
    'actionState.dashSpeed=2.33', 'actionState.dashSpeed=2.45'
  ]) assert.ok(html.includes(token), `Missing rigged action animation: ${token}`);
});

test("profile avatar quality is higher while retaining a mobile-safe detail tier", async () => {
  const script = await readFile(new URL("../public/world/profile.js", import.meta.url), "utf8");
  assert.ok(script.includes('detail:mobile?"medium":"high"'));
});

test("runtime player avatar uses medium mobile and high desktop detail with combat animation packs", () => {
  for (const token of [
    'detail:mobile?"medium":"high"',
    '"punch_combo"', '"kick_front"', '"kick_roundhouse"', '"slide_tackle"', '"vault_over"',
    '"roll_forward"', '"dodge_left"', '"dodge_right"', '"block"',
    'obstacleAhead=[.8,1.25,1.7,2.15].some'
  ]) assert.ok(html.includes(token), `Missing advanced avatar/action behavior: ${token}`);
});

test("human GLB generation balances player detail and mobile citizen performance", async () => {
  const workflow = await readFile(new URL("../.github/workflows/generate-human-character-assets.yml", import.meta.url), "utf8");
  assert.ok(workflow.includes("--detail medium --carry backpack"));
  assert.ok(workflow.includes("--detail low --animations idle,walk,run,talk_gestures"));
  assert.ok(workflow.includes('heroDetail: "medium", citizenDetail: "low"'));
  assert.ok(!html.includes("MeshoptDecoder"));
  assert.ok(html.includes("const loader=new GLTFLoader()"));
});

test("expanded live Tabriz map labels named roads and reports the nearest named street", () => {
  assert.ok(html.includes('g.strokeText(road.name,320+mid.x*s,320+mid.z*s)'));
  assert.ok(html.includes('if(road.name&&d<dist){dist=d;nearest=road.name}'));
});

test("OSM road rendering batches geometry and throttles minimap redraws for mobile performance", () => {
  assert.ok(html.includes('new THREE.LineSegments(geometry,new THREE.LineBasicMaterial'));
  assert.ok(html.includes('let lastMiniDraw=0;'));
  assert.ok(html.includes('if(now-lastMiniDraw<160)return;'));
});

test("clean mobile HUD keeps the map shortcut visible", () => {
  assert.ok(html.includes(':not(#mapBtn){display:none}'));
  assert.ok(html.includes('.world-clean .top-actions #mapBtn{display:block!important'));
});

test("each icon control has its own draggable layout key", () => {
  for (const id of ["cameraMode","cameraReset","runToggle","crouchToggle","jump","interact","zoomOut","zoomIn","punch","kick","tackle","vault"]) {
    assert.ok(html.includes('id="' + id + '" data-layout-control="button-' + id + '"'));
  }
});

test("player avatar becomes ready before background citizen variants finish loading", () => {
  assert.ok(html.includes('status:"hero-loaded",hero:!!(playerHumanVisual||playerAraCharacter),citizens:0'));
  assert.ok(html.includes('status:(playerHumanVisual||playerAraCharacter)?"hero-loaded":"fallback"'));
});

test("mobile control smoke stubs large GLB requests and uses deterministic OSM fixture data", async () => {
  const smoke = await readFile(new URL("../scripts/mobile-browser-smoke.mjs", import.meta.url), "utf8");
  const workflow = await readFile(new URL("../.github/workflows/mobile-browser-smoke.yml", import.meta.url), "utf8");
  assert.ok(smoke.includes("'**/world/assets/characters/**'"));
  assert.ok(smoke.includes("خیابان امام"));
  assert.ok(workflow.includes('echo "EXPECT_HUMAN_ASSETS=false"'));
});

test("clean gameplay does not hide the live map shortcut", () => {
  assert.ok(html.includes('.world-clean .top-actions .ui-btn:not(#hudToggle):not(#menuBtn):not(#mapBtn){display:none!important}'));
});
