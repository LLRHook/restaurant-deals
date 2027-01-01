import {
  escapeHtml,
  filterCalorieEntries,
  filterOffers,
  formatIsoDate,
  getLocalIsoDate,
  getSnapshotFreshness,
  matchesLocation,
  renderAdvertisedCalCards,
  renderCalorieCards,
  renderFeaturedBanners,
  renderLoyaltyQuickScan,
  renderMealComparison,
  renderNearbyChains,
  renderOfferCards,
  renderPickupOfferCalCards,
  renderRedemptionSnapshots,
  renderSavedComparison,
  renderStaleBanner,
  restoreSavedOffers
} from './render.js';

const SAVED_KEY = 'valueledger.saved-offers.v1';
const TEMPORARY_NOTE = 'Storage unavailable. Changes last only until you reload this page.';

const LOCATION_UI_META = {
  fredericksburg: {
    shortChip: 'Fredericksburg',
    pickupHeading: 'Fredericksburg Carryout & Pickup',
    pickupTag: 'Fredericksburg',
    nearbyHeading: 'Nearby · Unverified'
  },
  'king-george': {
    shortChip: 'King George',
    pickupHeading: 'King George Pickup (BK)',
    pickupTag: 'King George',
    nearbyHeading: 'Nearby King George'
  },
  all: {
    shortChip: 'All Areas',
    pickupHeading: 'Local Carryout & Pickup',
    pickupTag: 'All Areas',
    nearbyHeading: 'Nearby · All Areas'
  }
};

const state = {
  data: null,
  scopedOffers: [],
  cards: [],
  saved: new Set(),
  savedOnly: false,
  storage: null,
  storageNote: '',
  viewerIsoDate: getLocalIsoDate(),
  location: 'fredericksburg',
  category: 'all',
  chain: 'all',
  foodType: 'all',
  query: '',
  verifiedEndOnly: false,
  lunchOnly: false,
  calorieChannel: 'all'
};

async function loadDealsData() {
  // The build validates and embeds the same snapshot it writes to data/deals.json.
  // Use that snapshot for the whole page, including offline previews.
  const embedded = document.getElementById('deals-bootstrap')?.textContent;
  if (embedded?.trim()) {
    try {
      const data = JSON.parse(embedded);
      if (data?.meta && Array.isArray(data.offers) && data.mealComparison &&
          Array.isArray(data.loyaltyPrograms?.programs) &&
          Array.isArray(data.calorieSnapshots?.entries) && data.nearbyChains) {
        return data;
      }
    } catch {
      // A missing or malformed inline snapshot can still use the standalone file.
    }
  }

  const response = await fetch('./data/deals.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load deals dataset from ./data/deals.json');
  return response.json();
}

function renderStaticMeta(data) {
  const checkedFormatted = formatIsoDate(data.meta.lastChecked) || data.meta.lastChecked;

  const statusPill = document.getElementById('sample-status-pill');
  if (statusPill) {
    statusPill.textContent = `Manual snapshot · ${checkedFormatted} · Not live · Excl. tax & travel`;
  }

  const headerChip = document.getElementById('header-date-chip');
  if (headerChip) {
    const parts = checkedFormatted.split(',');
    headerChip.textContent = parts[0] || checkedFormatted;
  }

  const staleContainer = document.getElementById('stale-snapshot-banner');
  if (staleContainer) {
    const freshness = getSnapshotFreshness(data.meta.lastChecked, state.viewerIsoDate);
    staleContainer.innerHTML = renderStaleBanner(freshness);
  }

  const lastCheckedEls = document.querySelectorAll('[data-last-checked]');
  for (const el of lastCheckedEls) {
    el.textContent = checkedFormatted;
  }

  const calAdvContainer = document.getElementById('cal-advertised-list');
  if (calAdvContainer) {
    calAdvContainer.innerHTML = renderAdvertisedCalCards(data.offers);
  }

  const loyaltyScan = document.getElementById('loyalty-quick-scan');
  if (loyaltyScan) {
    loyaltyScan.innerHTML = renderLoyaltyQuickScan(data.loyaltyPrograms.programs);
  }

  const redemptionContainer = document.getElementById('redemption-snapshots');
  if (redemptionContainer) {
    redemptionContainer.innerHTML = renderRedemptionSnapshots(data.loyaltyPrograms.redemptionSnapshots);
  }

  const disclaimersList = document.getElementById('disclaimers-list');
  if (disclaimersList && Array.isArray(data.meta.generalDisclaimers)) {
    disclaimersList.innerHTML = data.meta.generalDisclaimers
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join('');
  }
}

function renderChainFilterButtons(offers) {
  const container = document.getElementById('chain-filters');
  if (!container) return;

  const uniqueChains = [...new Set(offers.map((o) => o.chain))].sort((a, b) => a.localeCompare(b));

  if (state.chain !== 'all' && !uniqueChains.includes(state.chain)) {
    state.chain = 'all';
  }

  const buttons = ['all', ...uniqueChains]
    .map((chain) => {
      const label = chain === 'all' ? 'All Chains' : chain;
      const isActive = state.chain === chain;
      return `
        <button
          type="button"
          class="pill ${isActive ? 'is-active' : ''}"
          data-chain-filter="${escapeHtml(chain)}"
          aria-pressed="${isActive ? 'true' : 'false'}"
        >${escapeHtml(label)}</button>
      `;
    })
    .join('');

  container.innerHTML = buttons;
}

function syncFilterButtonStates() {
  document.querySelectorAll('[data-location-filter]').forEach((btn) => {
    const active = btn.dataset.locationFilter === state.location;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  document.querySelectorAll('[data-category-filter]').forEach((btn) => {
    const active = btn.dataset.categoryFilter === state.category;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  document.querySelectorAll('[data-chain-filter]').forEach((btn) => {
    const active = btn.dataset.chainFilter === state.chain;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  document.querySelectorAll('[data-food-filter]').forEach((btn) => {
    const active = btn.dataset.foodFilter === state.foodType;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  document.querySelectorAll('[data-calorie-channel]').forEach((btn) => {
    const active = btn.dataset.calorieChannel === state.calorieChannel;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const lunchCheckbox = document.getElementById('lunch-only-toggle');
  if (lunchCheckbox) lunchCheckbox.checked = state.lunchOnly;
}

function loadShortlist() {
  let raw;
  try {
    raw = localStorage.getItem(SAVED_KEY);
    // Never overwrite a shortlist we couldn't access.
    state.storage = localStorage;
  } catch {
    state.storageNote = TEMPORARY_NOTE;
    return;
  }
  try {
    const { saved, missing } = restoreSavedOffers(raw, state.data.offers);
    state.saved = saved;
    if (missing) {
      state.storageNote = `${missing} saved ${missing === 1 ? 'offer is' : 'offers are'} missing from this snapshot.`;
    }
  } catch {
    state.storageNote = 'Could not read your shortlist. Save a deal to start a new one.';
  }
}

// Search and filter changes never rebuild this list or touch browser storage.
function renderShortlist() {
  const list = document.getElementById('saved-list');
  if (!list) return;
  const here = state.scopedOffers.filter(offer => state.saved.has(offer.id));
  document.getElementById('saved-count').textContent = state.saved.size;
  document.getElementById('saved-area-count').textContent = `(${here.length})`;
  list.innerHTML = renderSavedComparison(here, state.viewerIsoDate, state.data.meta.lastChecked);
  if (here.length < state.saved.size) {
    const hint = document.createElement('p');
    hint.textContent = 'Choose All in the area selector to include your other saves.';
    list.append(hint);
  }
  const note = document.getElementById('storage-note');
  note.hidden = !state.storageNote;
  note.textContent = state.storageNote;
  document.getElementById('saved-temporary').hidden = Boolean(state.storage);
}

function toggleSaved(button) {
  const id = button.dataset.saveOffer;
  const removing = state.saved.delete(id);
  if (!removing) state.saved.add(id);
  button.setAttribute('aria-pressed', String(!removing));
  button.querySelector('span').textContent = removing ? 'Save' : 'Saved';
  if (state.storage) {
    try {
      state.storage.setItem(SAVED_KEY, JSON.stringify([...state.saved]));
      state.storageNote = '';
    } catch {
      state.storage = null;
      state.storageNote = TEMPORARY_NOTE;
    }
  }
  renderShortlist();
  const status = document.getElementById('save-status');
  status.textContent = `${removing ? 'Removed from shortlist' : 'Saved'}. ${state.saved.size} saved. ${state.storageNote}`;
  if (state.savedOnly) {
    const index = state.cards.indexOf(button.closest('.offer-card'));
    renderOffersView();
    // The focused card just disappeared. Prefer the next visible card, then the previous one.
    const neighbor = state.cards.find((card, i) => i > index && !card.hidden)
      || state.cards.findLast(card => !card.hidden);
    (neighbor?.querySelector('[data-save-offer]') || document.getElementById('saved-only')).focus();
  }
}

function renderLocationScopedSections() {
  const ui = LOCATION_UI_META[state.location] || LOCATION_UI_META.fredericksburg;

  const bannersAreaChip = document.getElementById('banners-area-chip');
  if (bannersAreaChip) bannersAreaChip.textContent = ui.shortChip;

  const dealsAreaChip = document.getElementById('deals-area-chip');
  if (dealsAreaChip) dealsAreaChip.textContent = ui.shortChip;

  const bannersContainer = document.getElementById('featured-banners');
  if (bannersContainer) {
    bannersContainer.innerHTML = renderFeaturedBanners(
      state.data.offers,
      state.viewerIsoDate,
      state.data.meta.lastChecked,
      state.location
    );
  }

  const mealContainer = document.getElementById('meal-comparison-content');
  if (mealContainer) {
    mealContainer.innerHTML = renderMealComparison(state.data.mealComparison, state.location);
  }

  const pickupHeading = document.getElementById('cal-pickup-heading');
  if (pickupHeading) pickupHeading.textContent = ui.pickupHeading;
  const pickupTag = document.getElementById('cal-pickup-tag');
  if (pickupTag) pickupTag.textContent = ui.pickupTag;

  const calPickupContainer = document.getElementById('cal-pickup-list');
  if (calPickupContainer) {
    calPickupContainer.innerHTML = renderPickupOfferCalCards(state.data.offers, state.location);
  }

  const nearbyHeading = document.getElementById('nearby-heading');
  if (nearbyHeading) nearbyHeading.textContent = ui.nearbyHeading;

  const nearbyContainer = document.getElementById('nearby-chains-grid');
  if (nearbyContainer) {
    nearbyContainer.innerHTML = renderNearbyChains(state.data.nearbyChains, state.location);
  }

  state.scopedOffers = state.data.offers.filter((o) => matchesLocation(o.area, state.location));
  renderChainFilterButtons(state.scopedOffers);
  // Build the SVGs and drawers once per location. Typing only changes visibility.
  const grid = document.getElementById('offers-grid');
  if (grid) {
    grid.innerHTML = state.scopedOffers.length
      ? renderOfferCards(state.scopedOffers, state.viewerIsoDate, state.data.meta.lastChecked, state.saved)
      : '';
    state.cards = Array.from(grid.querySelectorAll('.offer-card'));
  }
  renderShortlist();
  renderOffersView(true);
}

function renderOffersView(initial = false) {
  const areaScopedTotal = state.scopedOffers.length;
  const filtered = filterOffers(state.scopedOffers, state);
  // filterOffers preserves input order. Avoid repeated DOM writes for unchanged matches.
  let next = 0;
  for (const [index, card] of state.cards.entries()) {
    const visible = state.scopedOffers[index] === filtered[next];
    if (visible) next++;
    if (card.hidden === visible) {
      // A restored result should appear immediately, without replaying its entrance.
      if (!initial) card.style.animation = 'none';
      card.hidden = !visible;
    }
  }
  const empty = document.getElementById('offers-empty');
  if (empty) empty.hidden = filtered.length > 0;
  const hint = document.getElementById('empty-hint');
  if (hint && !filtered.length) {
    hint.textContent = !state.savedOnly ? 'Reset filters to see all deals.'
      : !state.saved.size ? 'Turn off Saved only and choose Save on a deal.'
      : 'No saved deals match. Check your area or reset filters. Your saves will stay.';
  }

  const countEl = document.getElementById('offers-result-count');
  if (countEl) {
    countEl.textContent =
      filtered.length === areaScopedTotal
        ? `${areaScopedTotal}`
        : `${filtered.length} / ${areaScopedTotal}`;
  }

  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) {
    const hasFilter =
      state.category !== 'all' ||
      state.chain !== 'all' ||
      state.foodType !== 'all' ||
      state.query.trim() !== '' ||
      state.savedOnly ||
      state.verifiedEndOnly ||
      state.lunchOnly;
    resetBtn.hidden = !hasFilter;
  }

  syncFilterButtonStates();
}

function renderCalorieView() {
  const entries = filterCalorieEntries(
    state.data.calorieSnapshots.entries,
    state.calorieChannel
  );

  const grid = document.getElementById('calorie-grid');
  if (grid) {
    grid.innerHTML = renderCalorieCards(entries);
  }

  syncFilterButtonStates();
}

function bindEvents() {
  const savedOnly = document.getElementById('saved-only');
  savedOnly?.addEventListener('change', () => {
    state.savedOnly = savedOnly.checked;
    renderOffersView();
  });
  document.getElementById('saved-link')?.addEventListener('click', () => {
    document.getElementById('saved-comparison').open = true;
  });
  document.addEventListener('click', (event) => {
    const saveButton = event.target.closest('[data-save-offer]');
    if (saveButton) {
      toggleSaved(saveButton);
      return;
    }

    const link = event.target.closest('#featured-banners a[href^="#offer-"], #saved-list a[href^="#offer-"]');
    if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      // Restore the target before the browser follows the fragment.
      if (document.getElementById(decodeURIComponent(link.hash.slice(1)))?.hidden) resetFilters();
      return;
    }

    const locBtn = event.target.closest('[data-location-filter]');
    if (locBtn) {
      const nextLoc = locBtn.dataset.locationFilter;
      if (nextLoc && nextLoc !== state.location) {
        state.location = nextLoc;
        renderLocationScopedSections();
      }
      return;
    }

    const catBtn = event.target.closest('[data-category-filter]');
    if (catBtn) {
      state.category = catBtn.dataset.categoryFilter;
      renderOffersView();
      return;
    }

    const chainBtn = event.target.closest('[data-chain-filter]');
    if (chainBtn) {
      state.chain = chainBtn.dataset.chainFilter;
      renderOffersView();
      return;
    }

    const foodBtn = event.target.closest('[data-food-filter]');
    if (foodBtn) {
      state.foodType = foodBtn.dataset.foodFilter;
      renderOffersView();
      return;
    }

    const channelBtn = event.target.closest('[data-calorie-channel]');
    if (channelBtn) {
      state.calorieChannel = channelBtn.dataset.calorieChannel;
      renderCalorieView();
      return;
    }
  });

  const searchInput = document.getElementById('offer-search');
  if (searchInput) {
    searchInput.addEventListener('input', (event) => {
      state.query = event.target.value;
      renderOffersView();
    });
  }

  const lunchCheckbox = document.getElementById('lunch-only-toggle');
  if (lunchCheckbox) {
    lunchCheckbox.addEventListener('change', (event) => {
      state.lunchOnly = event.target.checked;
      renderOffersView();
    });
  }

  const verifiedCheckbox = document.getElementById('verified-end-only');
  if (verifiedCheckbox) {
    verifiedCheckbox.addEventListener('change', (event) => {
      state.verifiedEndOnly = event.target.checked;
      renderOffersView();
    });
  }

  function resetFilters() {
    state.category = 'all';
    state.chain = 'all';
    state.foodType = 'all';
    state.query = '';
    state.verifiedEndOnly = false;
    state.lunchOnly = false;
    state.savedOnly = false;
    if (savedOnly) savedOnly.checked = false;
    if (searchInput) searchInput.value = '';
    if (verifiedCheckbox) verifiedCheckbox.checked = false;
    if (lunchCheckbox) lunchCheckbox.checked = false;
    renderOffersView();
  }
  document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
    resetFilters();
    searchInput?.focus?.({ preventScroll: true });
  });
}

async function init() {
  try {
    state.data = await loadDealsData();
    state.location = state.data.meta.defaultLocation || 'fredericksburg';
    loadShortlist();
    renderStaticMeta(state.data);
    bindEvents();
    renderLocationScopedSections();
    renderCalorieView();
  } catch (err) {
    const grid = document.getElementById('offers-grid');
    if (grid) {
      grid.innerHTML = `
        <div class="empty-state" role="alert">
          <h3>Unable to load deal data</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }
}

init();
