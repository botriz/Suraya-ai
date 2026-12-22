import { chromium, devices } from 'playwright';
import fs from 'node:fs/promises';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
const page = await context.newPage();
const errors = [];
const warnings = [];
const expectHumanAssets = process.env.EXPECT_HUMAN_ASSETS === 'true';
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => {
  if (message.type() !== 'error') return;
  const detail = message.text() + (message.location()?.url ? ' @ ' + message.location().url : '');
  // The standalone CI server has no production database. The residents endpoint
  // intentionally returns 503 in that environment; the 3D client must still boot
  // and remain interactive when optional live data is unavailable.
  if (/503/.test(detail) && /\/api\/world\/v1\/game\/residents/.test(detail)) {
    warnings.push('Optional residents API unavailable in standalone smoke environment');
    return;
  }
  if (!expectHumanAssets && /404/.test(detail) && /\/world\/assets\/characters\/(suraya-human\.glb|manifest\.json|citizen-\d+\.glb)/.test(detail)) {
    warnings.push('Generated human GLB assets are not part of this pre-publication PR checkout');
    return;
  }
  if (/cdn\.jsdelivr\.net\/npm\/ara3d@|ara3dgen\.com/.test(detail)) {
    warnings.push('Optional Ara character generation CDN unavailable; profile keeps its local GLB/procedural fallback');
    return;
  }
  errors.push(detail);
});
await page.goto('http://127.0.0.1:10000/world/play.html?mobile-smoke=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('#game canvas', { timeout: 30000 });
const hasPublishedHumanAssets = await page.evaluate(async () => {
  const response = await fetch('/world/assets/characters/suraya-human.glb', { method: 'HEAD', cache: 'no-store' });
  return response.ok;
});
if (expectHumanAssets && !hasPublishedHumanAssets) throw new Error('Main branch expects generated human GLB assets but the hero model is missing');
if (hasPublishedHumanAssets) {
  await page.waitForFunction(() => window.__surayaHumanAssetStatus?.status === 'loaded', undefined, { timeout: 45000 });
  const characterStatus = await page.evaluate(() => window.__surayaHumanAssetStatus);
  if (characterStatus.citizens < 4) throw new Error('Generated human citizen variants did not load');
  if (characterStatus.manifestVersion >= 2) {
    const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const has = (names, ...parts) => names.some(name => parts.every(part => normalize(name).includes(part)));
    for (const [label, names, required] of [
      ['hero', characterStatus.heroAnimations || [], [['jump', 'start'], ['jump', 'air'], ['jump', 'land'], ['sit', 'idle'], ['talk', 'gestures'], ['wave']]],
      ['citizens', characterStatus.citizenAnimations || [], [['talk', 'gestures'], ['look', 'around'], ['wave'], ['sit', 'idle']]]
    ]) for (const parts of required) if (!has(names, ...parts)) throw new Error(`Generated ${label} is missing animation: ${parts.join('_')}`);
  }
} else {
  await page.waitForFunction(() => ['fallback', 'loaded'].includes(window.__surayaHumanAssetStatus?.status), undefined, { timeout: 15000 });
}
await page.waitForTimeout(5000);
// First visits intentionally show a privacy-consent dialog. Decline optional analytics
// so the smoke test exercises the actual touch controls without bypassing consent.
const consent = page.locator('#insightConsent');
if (await consent.isVisible()) await page.locator('#insightReject').tap();
await page.waitForFunction(() => getComputedStyle(document.querySelector('#insightConsent')).display === 'none');
const canvas = await page.locator('#game canvas').count();
const joy = page.locator('#joy');
const menu = page.locator('#menuBtn');
const drawer = page.locator('#drawer');
if (canvas !== 1) throw new Error('3D canvas did not mount');
if (!(await joy.isVisible())) throw new Error('Mobile movement joystick is not visible');
if (!(await page.locator('#lookPad').isVisible())) throw new Error('Camera touch zone is not visible');
if (!(await page.locator('#jump').isVisible())) throw new Error('Jump control is not visible');
const dimensions = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }));
if (dimensions.scrollWidth > dimensions.width + 1) throw new Error('Horizontal overflow on mobile viewport');
await page.screenshot({ path: 'artifacts/suraya-mobile-gameplay.png', fullPage: true });
await menu.tap();
await page.waitForTimeout(250);
const drawerOpened = await drawer.evaluate(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
await page.screenshot({ path: 'artifacts/suraya-mobile-menu.png', fullPage: true });
if (!drawerOpened) throw new Error('World drawer did not open on touch');
await page.locator('#closeSheet').tap();
await page.locator('#cameraMode').tap();
await page.locator('#runToggle').tap();
await page.locator('#crouchToggle').tap();
await page.locator('#jump').tap();
await page.locator('#interact').tap();
const joyBox = await joy.boundingBox();
const joyX = joyBox.x + joyBox.width / 2;
const joyY = joyBox.y + joyBox.height / 2;
await page.mouse.move(joyX, joyY);
await page.mouse.down();
await page.mouse.move(joyX + 28, joyY, { steps: 4 });
await page.mouse.up();
const gameplayHumanAssets = await page.evaluate(() => window.__surayaHumanAssetStatus || null);
await page.goto('http://127.0.0.1:10000/world/profile.html?mobile-smoke=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('#avatarStage', { timeout: 30000 });
await page.waitForSelector('#loginGate', { timeout: 30000 });
for (const tab of ['overview', 'character', 'achievements', 'career', 'collection', 'social', 'services', 'privacy']) {
  const button = page.locator(`.navitem[data-tab="${tab}"]`);
  if (!(await button.count())) throw new Error(`Profile tab missing: ${tab}`);
  await page.evaluate(tabName => document.querySelector(`.navitem[data-tab="${tabName}"]`).click(), tab);
  if (!(await page.locator(`#tab-${tab}`).evaluate(el => el.classList.contains('active')))) throw new Error(`Profile tab did not open: ${tab}`);
}
const profileDimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, height: innerHeight, scrollHeight: document.documentElement.scrollHeight }));
if (profileDimensions.scrollWidth > profileDimensions.width + 1) throw new Error('Horizontal overflow on mobile profile');
await page.screenshot({ path: 'artifacts/suraya-mobile-profile.png', fullPage: true });
const profileCharacter = await page.evaluate(() => window.__surayaProfileCharacterStatus || null);
const generatorProbe = await page.evaluate(async () => {
  let completed = false, buildPromise;
  try {
    const { createAraCharacter } = await import('/world/character-builder.js');
    buildPromise = createAraCharacter({ avatarStyle: 'traveler', outfitStyle: 'explorer', bodyStyle: 'athletic', hairStyle: 'short', hairColor: '#20242b', outfitColor: '#233b57', preferences: { faceSeed: 1 } }, { detail: 'low', animations: ['idle'] });
    buildPromise = buildPromise.then(character => { if (completed) character?.dispose?.(); return character; });
    const character = await Promise.race([buildPromise, new Promise((_, reject) => setTimeout(() => reject(new Error('character build timeout')), 45000))]);
    completed = true;
    const result = { status: character?.scene?.isObject3D ? 'generated' : 'invalid', meshes: (() => { let count = 0; character?.scene?.traverse(node => { if (node.isMesh) count++; }); return count; })(), animations: character?.animations?.length || 0 };
    character?.dispose?.();
    return result;
  } catch (error) {
    completed = true;
    buildPromise?.then(character => character?.dispose?.()).catch(() => {});
    return { status: 'fallback', reason: String(error?.message || error) };
  }
});
if (generatorProbe.status !== 'generated') warnings.push('Parametric avatar generator unavailable in CI browser; published GLB fallback remains enabled');
if (errors.length) throw new Error('Browser errors: ' + errors.join(' | '));
await fs.writeFile('artifacts/suraya-mobile-smoke.json', JSON.stringify({ ok: true, viewport: dimensions, profileViewport: profileDimensions, canvas, touchControls: ['joystick', 'camera-look', 'drawer', 'camera-mode', 'run', 'crouch', 'jump', 'interact'], profileTabs: ['overview', 'character', 'achievements', 'career', 'collection', 'social', 'services', 'privacy'], browserErrors: errors, environmentWarnings: warnings, humanAssets: gameplayHumanAssets, profileCharacter, generatorProbe }, null, 2));
await browser.close();
