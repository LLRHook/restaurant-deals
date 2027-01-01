import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterOffers, listedPrice, renderOfferCards, renderSavedComparison, restoreSavedOffers
} from '../src/render.js';
import { fixture } from './shortlist-fixture.mjs';

const { offers } = fixture;
const day = '2020-01-10';

test('restore deduplicates, counts vanished IDs once and keeps saves outside the default area', () => {
  assert.deepEqual(restoreSavedOffers(null, offers), { saved: new Set(), missing: 0 });
  const raw = JSON.stringify(['pie', 'slice', 'slice', null, {}, 1, '', 'gone', 'gone']);
  const { saved, missing } = restoreSavedOffers(raw, offers);
  assert.deepEqual([...saved], ['pie', 'slice']);
  assert.equal(missing, 1);
  assert.deepEqual([...restoreSavedOffers(JSON.stringify([...saved]), offers).saved], [...saved]);
  for (const broken of ['{', 'null', '{}', '"slice"']) {
    assert.throws(() => restoreSavedOffers(broken, offers));
  }
});

test('saved only intersects location, search and other filters without changing the order', () => {
  const saved = new Set(['pie', 'perk', 'slice']);
  const ids = filters => filterOffers(offers, { savedOnly: true, saved, ...filters }).map(o => o.id);
  assert.deepEqual(ids({}), ['slice', 'perk', 'pie']);
  assert.deepEqual(ids({ location: 'fredericksburg', query: 'GARDEN' }), ['slice']);
  assert.deepEqual(ids({ location: 'king-george' }), ['pie']);
  assert.deepEqual(ids({ verifiedEndOnly: true }), ['perk']);
  assert.deepEqual(ids({ foodType: 'chicken' }), []);
  assert.deepEqual(ids({ saved: new Set() }), []);
  assert.deepEqual(ids({ savedOnly: false }), ['slice', 'wrap', 'perk', 'pie']);
  const html = renderOfferCards(offers, day, day, saved);
  assert.match(html, /data-save-offer="slice"\s+aria-pressed="true"/);
  assert.match(html, /data-save-offer="wrap"\s+aria-pressed="false"/);
});

test('pickup and advertised amounts stay distinct from discounts, thresholds and missing totals', () => {
  assert.deepEqual(listedPrice(offers[0]), { amount: '$8.25', basis: 'Pickup · pretax' });
  assert.deepEqual(listedPrice(offers[1]), { amount: '$5.00', basis: 'Advertised' });
  assert.deepEqual(listedPrice(offers[2]), { amount: '$3 off $20', basis: 'Total unknown' });
  for (const priceUsd of [0, -1, Infinity, NaN, null, '6.50', undefined]) {
    assert.deepEqual(listedPrice({ pickupOfferCalPerDollar: { priceUsd } }),
      { amount: '—', basis: 'Total unknown' });
  }
});

test('comparison distinguishes stale checks, expiry, relative windows and absent dates', () => {
  const html = renderSavedComparison(offers, day, fixture.meta.lastChecked);
  assert.match(html, /Stale · Checked Jan 2, 2020/);
  assert.match(html, /Checked Jan 10, 2020/);
  assert.doesNotMatch(html, /Stale · Checked Jan 10/);
  assert.match(html, /Expired Jan 4/);
  assert.match(html, /Past observed window/);
  const unknown = { id: 'x" y', title: '<b>Meal</b>', badgeText: '<script>' };
  const safe = renderSavedComparison([unknown], day);
  assert.match(safe, /Check date unknown/);
  assert.match(safe, /End date unknown/);
  assert.match(safe, /href="#offer-x%22%20y"/);
  assert.doesNotMatch(safe, /<b>|<script>|\$0\.00/);
  assert.match(renderSavedComparison([unknown], day, '2020-01-01'), /Stale · Snapshot Jan 1, 2020/);
});
