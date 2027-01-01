// Optional offline Chromium check. Resolve an existing Playwright via Node's NODE_PATH.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fixture } from './shortlist-fixture.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const origin = 'https://shortlist.invalid';
const key = 'valueledger.saved-offers.v1';
const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
const html = read('index.html').replace('<!--__DEALS_BOOTSTRAP__-->', () =>
  `<script id="deals-bootstrap" type="application/json">${JSON.stringify(fixture)}</script>`);
const files = new Map([
  ['/', ['text/html', html]], ['/styles.css', ['text/css', read('styles.css')]],
  ['/app.js', ['text/javascript', read('app.js')]], ['/render.js', ['text/javascript', read('render.js')]],
  ['/pickup.js', ['text/javascript', read('pickup.js')]], ['/pickup.css', ['text/css', read('pickup.css')]],
  ['/favicon.svg', ['image/svg+xml', read('favicon.svg')]]
]);

const errors = [];
const browser = await chromium.launch();
async function open(denied) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 }, reducedMotion: 'reduce', timezoneId: 'UTC',
    serviceWorkers: 'block', offline: true
  });
  page.setDefaultTimeout(3000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = url.origin === origin && files.get(url.pathname);
    if (!file) {
      errors.push('Unexpected request ' + url);
      return route.abort();
    }
    return route.fulfill({ contentType: file[0], body: file[1] });
  });
  await page.clock.setFixedTime(new Date('2020-01-10T12:00:00Z'));
  if (denied) {
    await page.addInitScript(mode => {
      const deny = () => { throw new DOMException('Storage blocked', 'SecurityError'); };
      if (mode === 'read') Object.defineProperty(window, 'localStorage', { get: deny });
      else Storage.prototype.setItem = deny;
    }, denied);
  }
  await page.goto(origin);
  await page.waitForSelector('#offer-slice');
  return page;
}

try {
  console.log('Chromium', browser.version());
  const page = await open();
  const save = id => page.locator(`[data-save-offer="${id}"]`);
  const only = page.getByRole('checkbox', { name: 'Saved only' });
  const visible = () => page.locator('.offer-card:visible').evaluateAll(cards => cards.map(c => c.id));
  const search = page.locator('#offer-search');
  const reset = page.locator('#reset-filters-btn');
  const list = page.locator('#saved-list');
  const drawer = page.locator('#offer-slice details');

  await page.evaluate(() => {
    window.changes = new MutationObserver(() => { window.rebuilt = true; });
    window.changes.observe(document.querySelector('#offers-grid'), { childList: true });
  });
  await drawer.locator('summary').click();
  await page.getByRole('button', { name: 'Save Moon Spoon · Garden pizza' }).press('Space');
  await save('wrap').click();
  await only.check();
  assert.deepEqual(await visible(), ['offer-slice', 'offer-wrap']);
  await search.fill('pepper');
  assert.deepEqual(await visible(), ['offer-wrap']);
  await search.fill('no matches');
  assert.equal(await page.locator('#offers-empty').isVisible(), true);
  await reset.click();
  assert.equal(await only.isChecked(), false);
  assert.equal(await drawer.evaluate(d => d.open), true);
  assert.equal(await page.evaluate(() => !!window.rebuilt), false);
  assert.equal(await save('slice').getAttribute('aria-pressed'), 'true');
  console.log('PASS keyboard save, saved only, search, reset, open drawer, 0 grid replacements');

  await page.reload();
  assert.equal(await save('slice').getAttribute('aria-pressed'), 'true');
  await save('perk').click();
  await page.locator('#saved-link').click();
  assert.equal(await list.locator('li').count(), 3);
  for (const label of ['$8.25', 'Pickup · pretax', '$5.00', 'Advertised', 'Total unknown',
    'Expired Jan 4', 'Stale · Checked Jan 2, 2020']) {
    assert.ok((await list.innerText()).includes(label), label);
  }
  for (const width of [320, 390, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await list.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  }
  await search.fill('wrap');
  await list.getByRole('link', { name: /Garden pizza/ }).press('Enter');
  assert.equal(await search.inputValue(), '');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'offer-slice');
  await only.check();
  await page.locator('[data-location-filter="king-george"]').click();
  assert.deepEqual(await visible(), ['offer-wrap']);
  assert.equal(await list.locator('li').count(), 1);
  await save('wrap').click();
  assert.deepEqual(await visible(), []);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'saved-only');
  await page.locator('[data-location-filter="all"]').click();
  assert.deepEqual(await visible(), ['offer-slice', 'offer-perk']);
  await save('slice').click();
  assert.equal(await page.evaluate(() => document.activeElement.dataset.saveOffer), 'perk');
  assert.deepEqual(await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key), ['perk']);
  await page.locator('#featured-banners a').first().click();
  assert.equal(await only.isChecked(), false);
  assert.equal(await save('slice').isVisible(), true);
  console.log('PASS reload, price labels, mobile widths, comparison links, area scoping, removal focus');

  await page.evaluate(k => localStorage.setItem(k, '["pie","gone","gone","pie",null]'), key);
  await page.reload();
  assert.equal(await page.locator('#saved-count').textContent(), '1');
  assert.match(await page.locator('#storage-note').innerText(), /1 saved offer is missing/);
  await save('slice').click();
  assert.deepEqual(await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key), ['pie', 'slice']);
  await page.evaluate(k => localStorage.setItem(k, '{bad'), key);
  await page.reload();
  assert.match(await page.locator('#storage-note').innerText(), /Could not read/);
  await save('wrap').click();
  await page.reload();
  assert.equal(await save('wrap').getAttribute('aria-pressed'), 'true');
  await page.close();
  console.log('PASS stale IDs, malformed storage and recovery');

  for (const mode of ['read', 'write']) {
    const blocked = await open(mode);
    await blocked.locator('[data-save-offer="slice"]').click();
    await blocked.locator('#saved-only').check();
    assert.equal(await blocked.locator('#saved-temporary').isVisible(), true);
    assert.match(await blocked.locator('#storage-note').innerText(), /until you reload/);
    assert.equal(await blocked.locator('.offer-card:visible').count(), 1);
    await blocked.reload();
    assert.equal(await blocked.locator('#saved-count').textContent(), '0');
    await blocked.close();
    console.log('PASS denied storage', mode);
  }
  assert.deepEqual(errors, []);
  console.log('PASS no page errors or unexpected requests');
} finally {
  await browser.close();
}
