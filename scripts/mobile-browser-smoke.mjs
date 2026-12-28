import { chromium, devices } from 'playwright';
import fs from 'node:fs/promises';

const browser = await chromium.launch({ headless: true });
try {
const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 844, height: 390 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(10000);
page.setDefaultNavigationTimeout(15000);
const errors = [];
const warnings = [];
async function saveScreenshot(page, path) {
  try {
    await page.screenshot({ path, fullPage: false, animations: 'disabled', timeout: 15000 });
  } catch (error) {
    // Screenshots are diagnostic artifacts, not the functional acceptance gate.
    warnings.push('Optional screenshot unavailable: ' + path + ' (' + error.message + ')');
  }
}
const expectHumanAssets = process.env.EXPECT_HUMAN_ASSETS === 'true';
page.on('pageerror', error => errors.push(error.message));
await page.route('**/world/assets/characters/**', route => route.fulfill({
  status: 404,
  contentType: 'text/plain',
  body: 'Character assets are validated separately; this smoke isolates mobile controls'
}));
await page.route(/https:\/\/overpass(?:-api\.de|\.kumi\.systems)\/api\/interpreter/, route => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ elements: [{
    type: 'way', id: 7001,
    tags: { highway: 'primary', name: 'خیابان امام' },
    geometry: [{ lat: 38.0739, lon: 46.2979 }, { lat: 38.0742, lon: 46.2982 }]
  }] })
}));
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
  if (/5\d\d/.test(detail) && /overpass(?:\.api)?|overpass\.kumi\.systems/.test(detail)) {
    warnings.push('Optional OpenStreetMap Overpass endpoint unavailable in smoke environment');
    return;
  }
  if (!expectHumanAssets && /404/.test(detail) && /\/world\/assets\/characters\/(suraya-human\.glb|manifest\.json|citizen-\d+\.glb)/.test(detail)) {
    warnings.push('Generated human GLB assets are not part of this pre-publication PR checkout');
    return;
  }
  errors.push(detail);
});
await page.goto('http://127.0.0.1:10000/world/play.html?mobile-smoke=1', { waitUntil: 'commit', timeout: 60000 });
await page.waitForSelector('#game canvas', { timeout: 30000 });
await page.waitForFunction(() => getComputedStyle(document.querySelector('#loading')).display === 'none', undefined, { timeout: 15000 });
const initError = await page.evaluate(() => window.__surayaGameRuntimeError || null);
if (initError) throw new Error('3D game initialization error: ' + initError);
const portraitGate = page.locator('#portraitGate');
if (await portraitGate.isVisible()) throw new Error('Landscape gameplay gate should be hidden in landscape viewport');
await page.setViewportSize({ width: 390, height: 844 });
if (!(await portraitGate.isVisible())) throw new Error('Portrait viewport must request landscape orientation');
await page.setViewportSize({ width: 844, height: 390 });
if (await portraitGate.isVisible()) throw new Error('Landscape viewport should restore gameplay controls');
const hasPublishedHumanAssets = await page.evaluate(async () => {
  const response = await fetch('/world/assets/characters/suraya-human.glb', { method: 'HEAD', cache: 'no-store' });
  return response.ok;
});
if (expectHumanAssets && !hasPublishedHumanAssets) throw new Error('Main branch expects generated human GLB assets but the hero model is missing');
if (hasPublishedHumanAssets) {
  try {
    await page.waitForFunction(() => window.__surayaGameRuntimeError || ['loaded', 'hero-loaded', 'fallback'].includes(window.__surayaHumanAssetStatus?.status), undefined, { timeout: 30000 });
  } catch {
    warnings.push('Human GLB loading continues in the background; interaction smoke is proceeding');
  }
  const runtimeError = await page.evaluate(() => window.__surayaGameRuntimeError || null);
  if (runtimeError) throw new Error('3D game runtime initialization error: ' + runtimeError);
  const characterStatus = await page.evaluate(() => window.__surayaHumanAssetStatus || null);
  if (!characterStatus || characterStatus.status === 'loading') {
    warnings.push('Human character assets are still loading; GLB structure is validated by the asset-generation workflow');
  } else if (characterStatus.status === 'fallback') {
    warnings.push('Player GLB fallback: ' + String(characterStatus.error || 'unknown loader error'));
  } else {
    if (characterStatus.status === 'loaded' && characterStatus.citizens < 4) throw new Error('Generated human citizen variants did not load');
    if (characterStatus.manifestVersion >= 3) {
      const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const has = (names, ...parts) => names.some(name => parts.every(part => normalize(name).includes(part)));
      const requiredSets = [
        ['hero', characterStatus.heroAnimations || [], [['jump', 'start'], ['jump', 'air'], ['jump', 'land'], ['sit', 'idle'], ['talk', 'gestures'], ['wave'], ['punch', 'combo'], ['kick', 'front'], ['kick', 'roundhouse'], ['slide', 'tackle'], ['vault', 'over'], ['roll', 'forward'], ['dodge', 'left'], ['dodge', 'right']]]
      ];
      if (characterStatus.status === 'loaded') requiredSets.push(['citizens', characterStatus.citizenAnimations || [], [['talk', 'gestures'], ['look', 'around'], ['wave'], ['sit', 'idle'], ['phone', 'call'], ['clap'], ['cheer']]]);
      for (const [label, names, required] of requiredSets) for (const parts of required) if (!has(names, ...parts)) throw new Error(`Generated ${label} is missing animation: ${parts.join('_')}`);
    }
  }
} else {
  await page.waitForFunction(() => ['fallback', 'loaded'].includes(window.__surayaHumanAssetStatus?.status), undefined, { timeout: 15000 });
}
await page.waitForTimeout(1000);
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
if (!(await page.locator('.mini').isVisible())) throw new Error('Live minimap must remain visible in clean landscape gameplay');
const dimensions = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }));
if (dimensions.scrollWidth > dimensions.width + 1) throw new Error('Horizontal overflow on mobile viewport');
await menu.tap();
await page.waitForTimeout(250);
const drawerOpened = await drawer.evaluate(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
if (!drawerOpened) throw new Error('World drawer did not open on touch');
await page.locator('#closeSheet').tap();
await page.locator('#cameraMode').tap();
await page.locator('#runToggle').tap();
await page.locator('#crouchToggle').tap();
await page.locator('#jump').tap();
await page.locator('#interact').tap();
if (await drawer.isVisible()) await page.locator('#closeSheet').tap();
if (!(await page.locator('#actionsMenu').isVisible())) throw new Error('Character action menu shortcut is not visible');
await page.locator('#actionsMenu').tap();
await page.waitForFunction(() => document.querySelector('#drawer')?.classList.contains('open'));
if ((await page.locator('#sheetTitle').innerText()) !== 'حرکات و ژست‌های کاراکتر') throw new Error('Character action drawer did not open');
const restAction = page.locator('[data-character-action="rest"]');
if (!(await restAction.isVisible())) throw new Error('Rest action is missing from the character action drawer');
if (!(await restAction.isDisabled())) throw new Error('Rest action must stay disabled when the loaded model has no verified rest clips');
await page.locator('#closeSheet').tap();
if (!(await page.locator('#mapBtn').isVisible())) throw new Error('Live map shortcut is not visible');
const joyBox = await joy.boundingBox();
const joyX = joyBox.x + joyBox.width / 2;
const joyY = joyBox.y + joyBox.height / 2;
await page.mouse.move(joyX, joyY);
await page.mouse.down();
await page.mouse.move(joyX + 28, joyY, { steps: 4 });
await page.mouse.up();
// Verify the owner command profile in a separate phone-sized page. The game may
// have requested fullscreen/orientation lock, so never resize that active game page.
const ownerPage = await context.newPage();
ownerPage.setDefaultTimeout(10000);
ownerPage.setDefaultNavigationTimeout(15000);
ownerPage.on('pageerror', error => errors.push('owner: ' + error.message));
ownerPage.on('console', message => {
  if (message.type() === 'error') errors.push('owner: ' + message.text());
});
await ownerPage.setViewportSize({ width: 390, height: 844 });
await ownerPage.goto('http://127.0.0.1:10000/world/owner.html?mobile-smoke=1', { waitUntil: 'domcontentloaded' });
await ownerPage.waitForSelector('#ownerKey', { timeout: 10000 });
if (!(await ownerPage.locator('#authPanel').isVisible())) throw new Error('Owner authentication panel is not visible');
if (!(await ownerPage.locator('#connect').isVisible())) throw new Error('Owner sign-in control is not visible');
await ownerPage.locator('#showRecovery').tap();
if (!(await ownerPage.locator('#ownerRecovery').isVisible())) throw new Error('Owner key recovery panel did not open on mobile');
if (!(await ownerPage.locator('#recoveryChannel').isVisible())) throw new Error('Owner recovery channel selector is not visible');
const ownerDimensions = await ownerPage.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }));
if (ownerDimensions.scrollWidth > ownerDimensions.width + 1) throw new Error('Horizontal overflow on owner mobile profile');
await saveScreenshot(ownerPage, 'artifacts/suraya-owner-login-mobile.png');
// Inspect the citizen command deck on a separate portrait-sized page without
// loading its optional 3D preview module or remote font dependencies.
const citizenPage = await context.newPage();
citizenPage.setDefaultTimeout(10000);
citizenPage.on('pageerror', error => errors.push('citizen: ' + error.message));
await citizenPage.route('**/world/profile.js*', route => route.abort());
await citizenPage.route('https://fonts.googleapis.com/**', route => route.abort());
await citizenPage.route('https://fonts.gstatic.com/**', route => route.abort());
await citizenPage.setViewportSize({ width: 390, height: 844 });
await citizenPage.goto('http://127.0.0.1:10000/world/profile.html?mobile-smoke=1', { waitUntil: 'domcontentloaded' });
await citizenPage.waitForSelector('.citizen-command', { timeout: 10000 });
if (!(await citizenPage.locator('#loginGate').isVisible())) throw new Error('Citizen profile secure entry gate is not visible');
if (!(await citizenPage.locator('.citizen-action.primary').isVisible())) throw new Error('Citizen world-entry action is not visible');
if (!(await citizenPage.locator('a[href="/world/activities.html"]').isVisible())) throw new Error('Citizen mission shortcut is not visible');
const citizenDimensions = await citizenPage.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }));
if (citizenDimensions.scrollWidth > citizenDimensions.width + 1) throw new Error('Horizontal overflow on citizen profile mobile layout');
await saveScreenshot(citizenPage, 'artifacts/suraya-citizen-command-mobile.png');
if (errors.length) throw new Error('Browser errors: ' + errors.join(' | '));
await fs.writeFile('artifacts/suraya-mobile-smoke.json', JSON.stringify({ ok: true, viewport: dimensions, canvas, touchControls: ['joystick', 'camera-look', 'drawer', 'camera-mode', 'run', 'crouch', 'jump', 'interact'], browserErrors: errors, environmentWarnings: warnings, ownerProfile: { unauthenticatedLoginVisible: true, recoveryPanelVisible: true, viewport: ownerDimensions }, citizenProfile: { secureEntryVisible: true, commandDeckVisible: true, viewport: citizenDimensions }, humanAssets: await page.evaluate(() => window.__surayaHumanAssetStatus || null) }, null, 2));
} finally {
  await browser.close();
}
