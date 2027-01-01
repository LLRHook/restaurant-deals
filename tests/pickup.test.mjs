import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choices, comparePickups, parseMoney, readPlan, splitCents } from '../src/pickup.js';
import { createPreviewServer } from '../scripts/preview.mjs';

const ids = new Set(['a', 'b']);
const day = '2027-01-01';
const area = 'fredericksburg';
const snapshot = '2026-12-20';
const sample = () => ({
  people: '3', budget: '18.50',
  carts: [
    { offer: 'a', checkout: '16.21', trip: '1.80' },
    { offer: 'b', checkout: '14.90', trip: '4.00' }
  ]
});

test('dollar entries accept zero and optional cents, never round or guess', () => {
  for (const [value, amount] of [['0', 0], ['0.1', 10], [' .03 ', 3], ['10.', 1000], ['99999.99', 9999999]]) {
    assert.equal(parseMoney(value), amount);
  }
  for (const bad of [null, undefined, '', '.', '-1', '+2', '0.009', '1,000', '$2', '100000', '1e3', 'NaN']) {
    assert.equal(parseMoney(bad), null);
  }
});

test('every split is exact, even with fewer cents than people', () => {
  for (let people = 1; people <= 50; people++) {
    for (let total = 0; total <= 305; total++) {
      const shares = splitCents(total, people);
      assert.equal(shares.reduce((sum, s) => sum + s.count * s.amount, 0), total);
      assert.equal(shares.reduce((sum, s) => sum + s.count, 0), people);
      assert.ok(shares.every(s => s.count > 0 && s.amount >= 0));
      assert.ok(shares.at(-1).amount - shares[0].amount <= 1);
    }
  }
  for (const args of [[0, 0], [50, 51], [-1, 2], [1.1, 2], [Number.MAX_SAFE_INTEGER + 1, 8]]) {
    assert.throws(() => splitCents(...args), RangeError);
  }
});

test('use final totals and round-trip costs, include exact budgets and ties', () => {
  const plan = sample();
  const result = comparePickups(plan, ids);
  assert.equal(result.difference, 89);
  assert.deepEqual(result.rows.map(row => row.remaining), [49, -40]);
  assert.deepEqual(result.rows[0].shares, [{ count: 2, amount: 600 }, { count: 1, amount: 601 }]);
  plan.budget = '18.01';
  plan.carts[1].trip = '3.11';
  assert.equal(comparePickups(plan, ids).difference, 0);
  assert.equal(comparePickups(plan, ids).rows[1].remaining, 0);
  plan.carts[1].trip = '';
  plan.budget = '';
  assert.equal(comparePickups(plan, ids).difference, -311);
  assert.equal(comparePickups(plan, ids).rows[1].remaining, null);
});

test('blank is not free and invalid or duplicate rows do not get a winner', () => {
  const plan = sample();
  plan.carts[1].checkout = '';
  assert.equal(comparePickups(plan, ids).difference, null);
  plan.carts[1].checkout = '0';
  assert.equal(comparePickups(plan, ids).difference, -1401);
  plan.carts[0].trip = 'no';
  plan.carts[1].offer = 'a';
  plan.people = '2.5';
  plan.budget = '-1';
  const result = comparePickups(plan, ids);
  assert.equal(result.difference, null);
  assert.deepEqual(Object.keys(result.issues).sort(), ['budget', 'offer1', 'people', 'trip0']);
  assert.equal(comparePickups(sample(), new Set(['b'])).difference, null);
});

test('only in-area listings in their observed date windows can be used', () => {
  const offers = [
    { id: 'here', area, startDate: day, endDateStatus: 'verified', endDate: day },
    { id: 'there', area: 'king-george' },
    { id: 'general' },
    { id: 'future', area, startDate: '2027-01-02' },
    { id: 'over', area, endDateStatus: 'verified', endDate: '2026-12-31' }
  ];
  assert.deepEqual(choices(offers, area, day).map(o => o.id), ['here', 'general']);
  assert.deepEqual(choices(offers, 'all', day).map(o => o.id), ['here', 'there', 'general']);
});

test('restore only a complete, valid plan for this day, snapshot, area and catalog', () => {
  const stored = { ...sample(), area, day, snapshot, version: 1 };
  const read = (patch, eligible = ids) => readPlan(JSON.stringify({ ...stored, ...patch }), area, day, snapshot, eligible);
  assert.deepEqual(read({ extra: 'ignored' }), sample());
  for (const patch of [{ version: 2 }, { people: 5 }, { budget: {} }, { carts: [null, null] },
    { area: 'all' }, { day: '2027-01-02' }, { snapshot: day }, { carts: [] }]) {
    assert.equal(read(patch), null);
  }
  assert.equal(read({}, new Set(['a'])), null);
  assert.equal(readPlan('bad JSON', area, day, snapshot, ids), null);
});

test('the single-file build has its data, scripts and styles without local dependencies', () => {
  const portable = readFileSync(new URL('../dist/valueledger.html', import.meta.url), 'utf8');
  assert.match(portable, /id="deals-bootstrap"/);
  assert.match(portable, /function mountPickup/);
  assert.match(portable, /connect-src 'none'/);
  assert.doesNotMatch(portable, /<(?:script|link|img)\b[^>]*(?:src|href)="\.\//i);
  assert.doesNotMatch(portable, /href="\.\/valueledger\.html"/);
});

test('the preview revalidates HTML and compresses immutable assets with matching bytes', async t => {
  const server = createPreviewServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const page = await fetch(base, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.equal(page.headers.get('content-encoding'), null);
  const html = await page.text();
  const src = html.match(/src="(\.\/assets\/ledger-[a-f0-9]{16}\.js)"/)[1];
  const unchanged = await fetch(base, { headers: { 'If-None-Match': page.headers.get('etag') } });
  assert.equal(unchanged.status, 304);
  assert.equal(await unchanged.text(), '');
  const url = new URL(src, base);
  const plain = await (await fetch(url, { headers: { 'Accept-Encoding': 'identity' } })).text();
  for (const [accept, format] of [['br, gzip;q=0.7', 'br'], ['br;q=0, gzip', 'gzip']]) {
    const asset = await fetch(url, { headers: { 'Accept-Encoding': accept } });
    assert.match(asset.headers.get('cache-control'), /immutable/);
    assert.match(asset.headers.get('vary'), /Accept-Encoding/);
    assert.equal(asset.headers.get('content-encoding'), format);
    assert.ok(Number(asset.headers.get('content-length')) < Buffer.byteLength(plain));
    assert.equal(await asset.text(), plain);
  }
});
