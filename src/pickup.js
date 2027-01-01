import { getOfferTemporalStatus, matchesLocation } from './render.js';

// Cents are parsed directly, including an explicit zero. An offer badge
// (including "free", a minimum spend or a percentage) is never an input.
export function parseMoney(raw) {
  const text = String(raw ?? '').trim();
  if (!/^(?:\d{1,5}(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function splitCents(total, people) {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isInteger(people) || people < 1 || people > 50) {
    throw new RangeError('Use whole cents and a group of 1 to 50.');
  }
  const low = Math.floor(total / people);
  const extra = total % people;
  return [
    { count: people - extra, amount: low },
    ...(extra ? [{ count: extra, amount: low + 1 }] : [])
  ];
}

export function choices(offers, area, day) {
  return offers.filter(offer =>
    matchesLocation(offer.area, area) && (!offer.startDate || offer.startDate <= day) &&
    getOfferTemporalStatus(offer, day).isCurrent);
}

const dollars = value => '$' + (value / 100).toFixed(2);
const sharesText = split => split.map(s => s.count + ' × ' + dollars(s.amount)).join(' + ');
const peopleCount = text => /^(?:[1-9]|[1-4]\d|50)$/.test(String(text)) ? Number(text) : null;

export function comparePickups(draft, eligibleIds) {
  const issues = {};
  const people = peopleCount(draft.people);
  if (people == null) issues.people = 'Use a whole number from 1 to 50.';
  const budget = parseMoney(draft.budget);
  if (draft.budget.trim() && budget == null) issues.budget = 'Enter a group budget in dollars and cents.';
  const rows = draft.carts.map((cart, i) => {
    if (!eligibleIds.has(cart.offer)) {
      issues['offer' + i] = 'Select an offer in this area.';
    } else if (i && cart.offer === draft.carts[0].offer) {
      issues['offer' + i] = 'Choose two different offers.';
    }
    const checkout = parseMoney(cart.checkout);
    const trip = cart.trip.trim() === '' ? 0 : parseMoney(cart.trip);
    if (checkout == null && cart.checkout.trim()) issues['checkout' + i] = 'Enter a valid checkout total.';
    if (trip == null) issues['trip' + i] = 'Enter a valid trip cost.';
    if (!people || checkout == null || trip == null || issues['offer' + i]) return null;
    const total = checkout + trip;
    return {
      checkout, trip, total,
      shares: splitCents(total, people),
      remaining: budget == null ? null : budget - total
    };
  });
  const complete = !Object.keys(issues).length && rows.length === 2 && rows.every(Boolean);
  return { issues, people, budget, rows, difference: complete ? rows[1].total - rows[0].total : null };
}

// Deliberately store only identifiers and amounts. A previous day or changed
// catalog should never supply an apparent current checkout.
export function readPlan(raw, area, day, snapshot, eligibleIds) {
  if (!raw) return null;
  let value;
  try { value = JSON.parse(raw); } catch { return null; }
  if (value?.version !== 1 || value.area !== area || value.day !== day || value.snapshot !== snapshot) return null;
  const { people, budget, carts } = value;
  const field = input => typeof input === 'string' && input.length <= 10;
  if (!field(people) || !field(budget) || !Array.isArray(carts) || carts.length !== 2 ||
    carts.some(c => !c || !eligibleIds.has(c.offer) || !field(c.checkout) || !field(c.trip))) return null;
  const plan = { people, budget, carts: carts.map(({ offer, checkout, trip }) => ({ offer, checkout, trip })) };
  return comparePickups(plan, eligibleIds).difference == null ? null : plan;
}

const storeLinks = {
  'Papa Johns': { fredericksburg: ['Chatham Heights', 'https://locations.papajohns.com/united-states/va/22405/fredericksburg/411-chatham-heights-road'] },
  "Domino's": { fredericksburg: ['Washington Square', 'https://pizza.dominos.com/virginia/fredericksburg/91-washington-square-plz-ste-105'] },
  "McDonald's": {
    fredericksburg: ['Ferry Road', 'https://www.mcdonalds.com/us/en-us/location/VA/FREDERICKSBURG/545-FERRY-RD/16370.html'],
    any: ['Store finder', 'https://www.mcdonalds.com/us/en-us/restaurant-locator.html']
  },
  'Burger King': { 'king-george': ['James Madison Pkwy', 'https://www.bk.com/store-locator/store/7531'] },
  "Wendy's": {
    fredericksburg: ['Area locations', 'https://locations.wendys.com/united-states/va/fredericksburg'],
    'king-george': ['Area locations', 'https://locations.wendys.com/united-states/va/king-george']
  },
  'Buffalo Wild Wings': { any: ['Store finder', 'https://www.buffalowildwings.com/locations/'] }
};

function defaults(eligible, saved) {
  const priority = offer => saved.has(offer.id) ? 0 : offer.pickupOfferCalPerDollar && offer.foodTypes?.includes('pizza')
    ? 1 : offer.pickupOfferCalPerDollar ? 2 : 3;
  const sorted = [...eligible].sort((a, b) => priority(a) - priority(b));
  return {
    people: '2', budget: '',
    carts: [0, 1].map(i => ({ offer: sorted[i]?.id || '', checkout: '', trip: '' }))
  };
}

function summary(difference) {
  if (difference == null) return 'Enter both checkout totals';
  if (difference === 0) return 'Both carts cost the same';
  return (difference > 0 ? 'A' : 'B') + ' costs ' + dollars(Math.abs(difference)) + ' less';
}

function budgetText(remaining) {
  if (remaining == null) return '';
  if (remaining === 0) return 'Exactly on budget';
  return dollars(Math.abs(remaining)) + (remaining > 0 ? ' under budget' : ' over budget');
}

const title = offer => offer.chain + ' · ' + (offer.shortTitle || offer.title);
const letter = i => i ? 'B' : 'A';

export function mountPickup(host, data) {
  if (!host) return null;
  const lookup = new Map(data.offers.map(o => [o.id, o]));
  const snapshot = data.meta.lastChecked;
  const drafts = new Map();
  const part = name => host.querySelector('[data-plan="' + name + '"]');
  const sides = [0, 1].map(i => {
    const block = part('template').content.firstElementChild.cloneNode(true);
    const field = key => block.querySelector('[data-cart="' + key + '"]');
    field('letter').textContent = letter(i);
    field('name').textContent = 'Cart ' + letter(i);
    part('carts').append(block);
    return { block, field };
  });
  let area, day, available, ids, saved, draft, example;
  const catalogByArea = new Map();
  const key = () => 'valueledger.checkout.v1.' + area;
  const active = () => example || draft.plan;
  function status(message) {
    part('status').textContent = message;
    if (!example) draft.note = message;
  }
  const controls = new Map([['budget', part('budget')], ['people', part('people')]]);

  function paintInputs() {
    const plan = active();
    part('people').value = plan.people;
    part('budget').value = plan.budget;
    for (const [i, side] of sides.entries()) {
      const { field } = side;
      for (const k of ['offer', 'checkout', 'trip']) field(k).value = plan.carts[i][k];
      const offer = lookup.get(plan.carts[i].offer);
      const links = storeLinks[offer?.chain];
      const link = links?.[area] || links?.[offer?.area] || links?.any;
      field('link').hidden = !link;
      if (link) {
        field('link').href = link[1];
        field('link').textContent = link[0] + ' ↗';
      }
      field('area').textContent = offer?.areaLabel || offer?.area || '';
      field('offer').disabled = !!example;
    }
    part('example').textContent = example ? 'Back to my totals' : 'Try example totals';
    part('example-note').hidden = !example;
    part('saved').disabled = !!example || available.filter(o => saved.has(o.id)).length < 2;
    part('clear').disabled = !!example;
    part('forget').hidden = !draft.stored || !!example;
    renderTotals();
  }

  function renderTotals() {
    const result = comparePickups(active(), ids);
    const issues = Object.entries(result.issues);
    for (const [id, control] of controls) {
      control.setAttribute('aria-invalid', String(!!result.issues[id]));
    }
    part('error').hidden = !issues.length;
    part('error').textContent = issues.map(([k, error]) =>
      (k.endsWith('0') ? 'Cart A · ' : k.endsWith('1') ? 'Cart B · ' : '') + error).join(' ');
    part('headline').textContent = issues.length ? 'Check the highlighted fields' : summary(result.difference);
    const complete = result.difference != null;
    part('save').disabled = !complete || !!example;
    part('download').disabled = !complete;
    for (const [i, { field, block }] of sides.entries()) {
      const cart = result.rows[i];
      const lower = complete && (i ? result.difference < 0 : result.difference > 0);
      block.classList.toggle('lower', lower);
      field('amount').textContent = cart ? dollars(cart.total) : '—';
      field('shares').textContent = cart ? sharesText(cart.shares) : 'No total yet';
      field('limit').textContent = cart ? budgetText(cart.remaining) : '';
      field('limit').classList.toggle('over', cart?.remaining < 0);
    }
    return result;
  }

  function markEdited() {
    if (example) return status('Working with example totals.');
    status(draft.stored ? 'Changes are in this tab. Save again to replace your saved totals.' : 'Changes stay in this tab unless you save.');
  }

  function changeOffer(i, value) {
    const cart = active().carts[i];
    if (cart.offer !== value) {
      cart.offer = value;
      cart.trip = cart.checkout = '';
    }
  }

  for (const k of ['budget', 'people']) part(k).addEventListener('input', () => {
    active()[k] = part(k).value;
    markEdited();
    renderTotals();
  });
  sides.forEach(({ field }, i) => {
    for (const k of ['offer', 'checkout', 'trip']) {
      controls.set(k + i, field(k));
      field(k).addEventListener(k === 'offer' ? 'change' : 'input', () => {
        markEdited();
        if (k === 'offer') {
          changeOffer(i, field(k).value);
          paintInputs();
        } else {
          active().carts[i][k] = field(k).value;
          renderTotals();
        }
      });
    }
  });

  part('example').onclick = () => {
    if (example) {
      example = null;
      status(draft.note);
    } else {
      example = defaults(available, new Set());
      example.people = '3';
      example.budget = '18.50';
      Object.assign(example.carts[0], { checkout: '16.21', trip: '1.80' });
      Object.assign(example.carts[1], { checkout: '14.90', trip: '4.00' });
      status('Example only. No personal amounts were replaced.');
    }
    paintInputs();
  };
  part('saved').onclick = () => {
    const options = available.filter(o => saved.has(o.id));
    if (options.length < 2 || example) return;
    options.slice(0, 2).forEach((o, i) => changeOffer(i, o.id));
    paintInputs();
    status('Using the first two applicable saves in directory order. Recheck prices and eligibility.');
    sides[0].field('checkout').focus();
  };
  part('clear').onclick = () => {
    draft.plan = defaults(available, saved);
    paintInputs();
    status(draft.stored ? 'Inputs reset. Your saved plan is still on this device.' : 'Inputs reset.');
  };
  part('save').onclick = () => {
    if (example || renderTotals().difference == null) return;
    try {
      localStorage.setItem(key(), JSON.stringify({ version: 1, day, area, snapshot, ...draft.plan }));
      draft.stored = true;
      part('forget').hidden = false;
      status('Saved in this browser. Totals reload only for this area, day and snapshot.');
    } catch {
      status('Storage unavailable. Download the split to keep your calculation.');
    }
  };
  part('forget').onclick = () => {
    try {
      localStorage.removeItem(key());
      draft.stored = false;
      part('forget').hidden = true;
      status('Saved totals removed for this area. The open inputs stay in this tab.');
      if (!part('clear').hidden) part('clear').focus();
    } catch { status('Storage unavailable. Saved totals could not be removed.'); }
  };
  part('download').onclick = () => {
    const result = renderTotals();
    if (result.difference == null) return;
    const lines = [
      'ValueLedger · Pickup comparison', day + ' · ' + part('area').textContent,
      example ? 'Fictional example' : 'Personal entries, not a restaurant quote',
      result.people + (result.people === 1 ? ' person' : ' people') + (result.budget == null ? '' : ' · Group budget ' + dollars(result.budget)),
      summary(result.difference), ''
    ];
    result.rows.forEach((r, i) => {
      const offer = lookup.get(active().carts[i].offer);
      lines.push(letter(i) + ' · ' + title(offer) + ' · ' + (offer.areaLabel || offer.area),
        'Checkout ' + dollars(r.checkout) + ' + trip ' + dollars(r.trip) + ' = ' + dollars(r.total),
        sharesText(r.shares), budgetText(r.remaining), '');
    });
    lines.push('Check price, tax, fees, store participation and offer terms before ordering.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
    a.download = 'pickup-' + day + '.txt';
    host.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };

  const labels = new Map((data.meta.locations || []).map(l => [l.id, l.label]));
  function sync(nextArea, nextDay, nextSaved) {
    const changed = area !== nextArea || day !== nextDay;
    if (day !== nextDay) {
      drafts.clear();
      catalogByArea.clear();
    }
    if (changed) example = null;
    area = nextArea;
    day = nextDay;
    saved = nextSaved;
    let view = catalogByArea.get(area);
    const savedKey = JSON.stringify([...saved]);
    if (!view || view.savedKey !== savedKey) {
      const items = choices(data.offers, area, day);
      view = {
        savedKey, items, ids: new Set(items.map(o => o.id)),
        options: sides.map(() => items.map(o => new Option((saved.has(o.id) ? '★ ' : '') + title(o), o.id)))
      };
      catalogByArea.set(area, view);
    }
    available = view.items;
    ids = view.ids;
    if (!drafts.has(area)) {
      let raw, restored;
      try {
        raw = localStorage.getItem(key());
        restored = readPlan(raw, area, day, snapshot, ids);
      } catch { /* Browsing without storage remains usable. */ }
      const note = restored ? 'Restored today’s local entries. Check totals before ordering.'
        : raw ? 'An older plan was left out. Enter current totals or remove the saved copy.'
          : 'Save two offers below to use them here. Prices stay in this tab until you save.';
      drafts.set(area, { plan: restored || defaults(available, saved), stored: !!raw, note });
    }
    draft = drafts.get(area);
    part('area').textContent = labels.get(area) || area;
    part('empty').hidden = available.length >= 2;
    part('body').hidden = available.length < 2;
    part('example').disabled = available.length < 2;
    part('clear').hidden = part('saved').hidden = available.length < 2;
    sides.forEach(({ field }, i) => field('offer').replaceChildren(...view.options[i]));
    paintInputs();
    if (changed) status(draft.note);
  }
  return { sync };
}
