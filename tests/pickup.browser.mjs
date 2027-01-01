// Optional Chromium test using an existing playwright-core and a local build.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch();
const app = new URL('../dist/valueledger.html', import.meta.url).href;
try {
  for (const blocked of [false, true]) {
    const ctx = await browser.newContext({
      offline: true, viewport: { width: 320, height: 850 }, reducedMotion: 'reduce', timezoneId: 'America/New_York'
    });
    const page = await ctx.newPage();
    const errors = [];
    page.setDefaultTimeout(4000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
    if (blocked) await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage disabled'); } });
    });
    // Use the date of the test catalog, independent of the machine's clock.
    await page.clock.setFixedTime(new Date('2027-01-01T14:00:00Z'));
    const part = key => page.locator('[data-plan="' + key + '"]');
    const side = (i, key) => page.locator('[data-cart="' + key + '"]').nth(i);
    const area = name => page.locator('[data-location-filter="' + name + '"]');
    await page.goto(app);
    await part('example').click();
    assert.equal(await part('headline').textContent(), 'A costs $0.89 less');
    assert.equal(await side(0, 'shares').textContent(), '2 × $6.00 + 1 × $6.01');
    assert.equal(await part('save').isEnabled(), false);
    await part('example').click();
    assert.equal(await side(0, 'checkout').inputValue(), '');
    await side(0, 'checkout').fill('12');
    await side(1, 'checkout').fill('11.99');
    assert.equal(await part('headline').textContent(), 'B costs $0.01 less');
    await part('save').click();
    assert.match(await part('status').textContent(), blocked ? /unavailable/ : /Saved in this browser/);
    await area('king-george').click();
    assert.equal(await side(0, 'checkout').inputValue(), '');
    await area('fredericksburg').click();
    assert.equal(await side(0, 'checkout').inputValue(), '12');
    assert.doesNotMatch(await part('status').textContent(), /older plan/);
    await side(0, 'checkout').fill('bad');
    assert.equal(await part('download').isEnabled(), false);
    await page.reload();
    assert.equal(await side(0, 'checkout').inputValue(), blocked ? '' : '12');
    if (!blocked) {
      await part('forget').click();
      await page.reload();
      assert.equal(await side(0, 'checkout').inputValue(), '');
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('Offline pickup planner passed with storage allowed and denied');
} finally {
  await browser.close();
}
