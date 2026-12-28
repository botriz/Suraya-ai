import { chromium, devices } from 'playwright';
import fs from 'node:fs/promises';

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:10000/world/profile.html?profile-mobile-smoke=1', { waitUntil: 'commit', timeout: 60000 });
  await page.waitForSelector('#avatarStage', { timeout: 30000 });
  await page.waitForSelector('#loginGate', { timeout: 30000 });
  const expectedTabs = ['overview', 'wallet', 'character', 'achievements', 'career', 'collection', 'social', 'services', 'privacy'];
  const missing = await page.evaluate(tabs => tabs.filter(tab =>
    !document.querySelector(`.navitem[data-tab="${tab}"]`) || !document.querySelector(`#tab-${tab}`)
  ), expectedTabs);
  if (missing.length) throw new Error('Missing profile sections: ' + missing.join(', '));
  const appearance = await page.evaluate(() => ({
    advanced: !!document.querySelector('.character-advanced'),
    advancedCollapsed: document.querySelector('.character-advanced')?.open === false,
    eyeColor: !!document.querySelector('#characterEyeColor'),
    skinTint: !!document.querySelector('#characterSkinTint'),
    facialHair: !!document.querySelector('#characterFacialHair'),
    accessory: !!document.querySelector('#characterAccessory'),
    hairOptions: document.querySelectorAll('#hairStyle option').length,
    faceMorphs: document.querySelectorAll('.face-morph-control input[type=range]').length
  }));
  if (!appearance.advanced || !appearance.advancedCollapsed || !appearance.eyeColor || !appearance.skinTint || !appearance.facialHair || !appearance.accessory || appearance.hairOptions < 12 || appearance.faceMorphs !== 6) {
    throw new Error('Advanced character appearance controls are missing or not compact: ' + JSON.stringify(appearance));
  }
  const layout = await page.evaluate(() => ({
    width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    stageWidth: document.querySelector('#avatarStage')?.getBoundingClientRect().width || 0,
    tabs: document.querySelectorAll('.navitem').length,
    sections: document.querySelectorAll('.section[id^="tab-"]').length
  }));
  if (layout.scrollWidth > layout.width + 1) throw new Error('Horizontal overflow in mobile profile');
  await fs.mkdir('artifacts', { recursive: true });
  await fs.writeFile('artifacts/suraya-mobile-profile.json', JSON.stringify({ ok: true, viewport: layout, expectedTabs }, null, 2));
  console.log('Profile mobile layout passed:', JSON.stringify(layout));
  await context.close();
} finally {
  await browser.close();
}
