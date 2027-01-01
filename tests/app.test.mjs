import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { filterOffers } from '../src/render.js';

const json = readFileSync(new URL('../data/deals.json', import.meta.url), 'utf8');
const dataset = JSON.parse(json);

// Boot the browser entry point without adding a DOM package to the static site.
async function boot(t, embedded) {
  const previous = { document: globalThis.document, fetch: globalThis.fetch };
  t.after(() => {
    globalThis.fetch = previous.fetch;
    if (previous.document) globalThis.document = previous.document;
    else delete globalThis.document;
  });
  const requests = [];
  const handlers = {};
  const grid = {
    writes: 0,
    set innerHTML(html) {
      this.writes++;
      this.cards = Array.from(html.matchAll(/id="offer-([^"]+)"/g),
        ([, id]) => ({ id, hidden: false, style: {} }));
    },
    querySelectorAll: () => grid.cards
  };
  const elements = {
    'deals-bootstrap': { textContent: embedded },
    'offers-grid': grid,
    'offers-empty': {},
    'offers-result-count': {},
    'offer-search': { addEventListener: (event, fn) => { handlers[event] = fn; } },
    'reset-filters-btn': { addEventListener: (_, fn) => { handlers.reset = fn; } }
  };
  globalThis.document = {
    getElementById: (id) => elements[id],
    querySelectorAll: () => [],
    addEventListener: (event, fn) => { handlers[event] = fn; }
  };
  globalThis.fetch = async (path) => {
    requests.push(path);
    return { ok: true, json: async () => dataset };
  };
  await import('../src/app.js?' + encodeURIComponent(t.name));
  await setImmediate();
  return { elements, grid, requests, handlers };
}

test('embedded deals need no fetch or card rebuild while typing, clearing and resetting', async (t) => {
  const { requests, grid, handlers, elements } = await boot(t, json);
  assert.deepEqual(requests, []);
  const initial = grid.cards;
  const location = dataset.meta.defaultLocation;
  const total = filterOffers(dataset.offers, { location }).length;
  for (const query of ['p', 'PiZzA', '  pizza ', 'no matches for this string', '', 'fries']) {
    handlers.input({ target: { value: query } });
    const expected = filterOffers(dataset.offers, { location, query });
    assert.deepEqual(grid.cards.filter(c => !c.hidden).map(c => c.id), expected.map(o => o.id));
    assert.equal(elements['offers-empty'].hidden, expected.length > 0);
    assert.equal(elements['offers-result-count'].textContent,
      expected.length === total ? String(total) : expected.length + ' / ' + total);
  }
  handlers.reset();
  assert.equal(grid.writes, 1);
  assert.equal(grid.cards, initial);
  assert.equal(grid.cards.filter(c => !c.hidden).length, total);
  assert.equal(grid.cards.length, dataset.offers.length);
  assert.equal(elements['reset-filters-btn'].hidden, true);
  handlers.click({ target: { closest: selector => selector === '[data-location-filter]'
    ? { dataset: { locationFilter: 'king-george' } } : null } });
  assert.equal(grid.writes, 1);
  assert.equal(grid.cards, initial);
  assert.deepEqual(grid.cards.filter(c => !c.hidden).map(c => c.id),
    filterOffers(dataset.offers, { location: 'king-george' }).map(o => o.id));
});

for (const invalid of ['', '{broken', '{}', '{"meta":{},"offers":[]}']) {
  test('invalid embedded snapshot fetches the standalone file once (' + invalid + ')', async (t) => {
    const { requests, grid } = await boot(t, invalid);
    assert.deepEqual(requests, ['./data/deals.json']);
    assert.ok(grid.cards.length);
  });
}
