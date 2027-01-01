import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateDataset } from '../scripts/validate-data.mjs';
import { createPreviewServer } from '../scripts/preview.mjs';
import {
  computeApproxCalPerDollar,
  computeIllustrativeCalPerAdvDollar,
  escapeHtml,
  filterCalorieEntries,
  filterOffers,
  formatIsoDate,
  getDateWindowDisplay,
  getLocalIsoDate,
  getOfferTemporalStatus,
  getSnapshotFreshness,
  matchesLocation,
  renderAdvertisedCalCards,
  renderCalorieCards,
  renderDaypartStrip,
  renderFeaturedBanners,
  renderLoyaltyQuickScan,
  renderMealComparison,
  renderNearbyChains,
  renderOfferCards,
  renderPickupOfferCalCards,
  renderRedemptionSnapshots,
  renderStaleBanner
} from '../src/render.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rawDatasetText = readFileSync(resolve(rootDir, 'data/deals.json'), 'utf8');
const dataset = JSON.parse(rawDatasetText);

test('Dec 21 dataset passes schema, provenance, and privacy validation', () => {
  const errors = validateDataset(dataset);
  assert.deepEqual(errors, []);
  assert.equal(dataset.meta.lastChecked, '2026-12-21');
  assert.equal(dataset.meta.appLastChecked, '2026-12-21');
  assert.equal(dataset.meta.defaultLocation, 'fredericksburg');
  assert.match(dataset.meta.datasetStatus, /manually checked sample/i);
  assert.match(dataset.meta.datasetStatus, /not a live feed/i);
  // Privacy: never publish any apartment/personal street address
  assert.doesNotMatch(rawDatasetText, /apt\b|apartment/i);
});

test('validator rejects invalid area, missing source, lunch status, restrictions, or loyalty URL', () => {
  const broken = structuredClone(dataset);
  const wendysOffer = broken.offers.find((o) => o.id === 'wendys-free-10pc-nuggets');
  wendysOffer.area = 'unknown-town';
  wendysOffer.source = '';
  wendysOffer.endDate = null;
  wendysOffer.lunchStatus = 'maybe';
  wendysOffer.restrictions = [];
  broken.loyaltyPrograms.programs[0].sourceUrl = 'not-a-url';

  const errors = validateDataset(broken);
  assert.ok(errors.some((e) => e.includes('area must be one of')));
  assert.ok(errors.some((e) => e.includes('source is required')));
  assert.ok(errors.some((e) => e.includes('endDate must be YYYY-MM-DD')));
  assert.ok(errors.some((e) => e.includes('lunchStatus must be eligible or excluded')));
  assert.ok(errors.some((e) => e.includes('restrictions must be a non-empty array')));
  assert.ok(errors.some((e) => e.includes('sourceUrl must be a valid http(s) URL')));
});

test('location selector strictly separates Fredericksburg and King George findings', () => {
  assert.equal(matchesLocation('fredericksburg', 'fredericksburg'), true);
  assert.equal(matchesLocation('king-george', 'fredericksburg'), false);
  assert.equal(matchesLocation('national', 'fredericksburg'), true);
  assert.equal(matchesLocation('unselected', 'fredericksburg'), true);

  assert.equal(matchesLocation('king-george', 'king-george'), true);
  assert.equal(matchesLocation('fredericksburg', 'king-george'), false);
  assert.equal(matchesLocation('national', 'king-george'), true);
  assert.equal(matchesLocation('unselected', 'king-george'), true);

  const fburgOffers = filterOffers(dataset.offers, { location: 'fredericksburg' });
  const kgOffers = filterOffers(dataset.offers, { location: 'king-george' });
  const allOffers = filterOffers(dataset.offers, { location: 'all' });

  assert.equal(allOffers.length, 21);
  // Fredericksburg excludes all 6 King George BK offers
  assert.equal(fburgOffers.some((o) => o.area === 'king-george'), false);
  assert.equal(fburgOffers.some((o) => o.chain === 'Burger King'), false);
  assert.equal(fburgOffers.some((o) => o.id === 'papajohns-grand-papa-1499'), true);
  assert.equal(fburgOffers.some((o) => o.id === 'bww-pick-6-meal-for-two'), true);
  assert.equal(fburgOffers.some((o) => o.id === 'bww-blazin-free-dessert'), true);
  assert.equal(fburgOffers.some((o) => o.id === 'mcdonalds-free-fries-drink-daily'), true);
  assert.equal(fburgOffers.some((o) => o.id === 'dominos-mix-and-match'), true);

  // King George excludes Fredericksburg-only Papa Johns, BWW 1638 Carl D. Silver Pkwy, 545 Ferry Rd McDonald's, and 91 Washington Sq Domino's
  assert.equal(kgOffers.some((o) => o.area === 'fredericksburg'), false);
  assert.equal(kgOffers.some((o) => o.id === 'papajohns-grand-papa-1499'), false);
  assert.equal(kgOffers.some((o) => o.id === 'bww-pick-6-meal-for-two'), false);
  assert.equal(kgOffers.some((o) => o.id === 'bk-bogo-ocs-king-george'), true);
  assert.equal(kgOffers.some((o) => o.id === 'bk-whopper-meal-899'), true);

  // Pickup Cal/$ panel keeps Fredericksburg & King George separate
  const fburgPickupHtml = renderPickupOfferCalCards(dataset.offers, 'fredericksburg');
  assert.match(fburgPickupHtml, /Grand Papa Pizza/);
  assert.match(fburgPickupHtml, /3,040 Cal · \$14\.99/);
  assert.match(fburgPickupHtml, /~203/);
  assert.match(fburgPickupHtml, /Mix &amp; Match \(2 Med\. Pizzas\)/);
  assert.match(fburgPickupHtml, /5,280 Cal · \$13\.98/);
  assert.match(fburgPickupHtml, /~378/);
  assert.match(fburgPickupHtml, /Pick 6 Meal for Two/);
  assert.match(fburgPickupHtml, /2,380 Cal · \$19\.99/);
  assert.match(fburgPickupHtml, /~119/);
  assert.doesNotMatch(fburgPickupHtml, /King George|Original Chicken|Whopper/);

  const kgPickupHtml = renderPickupOfferCalCards(dataset.offers, 'king-george');
  assert.match(kgPickupHtml, /2× Original Chicken Sandwich/);
  assert.match(kgPickupHtml, /1,360 Cal · \$5\.49/);
  assert.match(kgPickupHtml, /~248/);
  assert.doesNotMatch(kgPickupHtml, /Grand Papa Pizza/);

  // Nearby chains also strictly separated by area
  const fburgNearbyHtml = renderNearbyChains(dataset.nearbyChains, 'fredericksburg');
  assert.match(fburgNearbyHtml, /426 Kings Highway, Fredericksburg/);
  assert.match(fburgNearbyHtml, /KFC/);
  assert.match(fburgNearbyHtml, /Chick-fil-A/);
  assert.doesNotMatch(fburgNearbyHtml, /16423 Commerce Drive/);

  const kgNearbyHtml = renderNearbyChains(dataset.nearbyChains, 'king-george');
  assert.match(kgNearbyHtml, /16423 Commerce Drive, King George/);
  assert.match(kgNearbyHtml, /\$9\.29/);
  assert.match(kgNearbyHtml, /5400 James Madison Parkway, King George/);
  assert.doesNotMatch(kgNearbyHtml, /426 Kings Highway/);
});

test('≥3,000-calorie meal comparison enforces minimum (no upper cap) and separates Confirmed vs Conditional/Unverified', () => {
  const fburgHtml = renderMealComparison(dataset.mealComparison, 'fredericksburg');
  assert.match(fburgHtml, /✓ Confirmed/);
  assert.match(fburgHtml, /Confirmed Candidate · Cart Verified/);
  assert.match(fburgHtml, /\$13\.98 \(\$15\.56 w\/ tax\)/);
  assert.match(fburgHtml, /5,280 Cal \(330\/slice × 16 · ≥3,000 min met\)/);
  assert.match(fburgHtml, /176% ✓/);
  assert.match(fburgHtml, /\$1\.58 tax/);
  assert.match(fburgHtml, /extra Italian sausage &amp; extra garlic Parmesan sauce \(no tomato sauce\)/);
  assert.match(fburgHtml, /320 Cal\/slice \(\$6\.99\)/);
  assert.match(fburgHtml, /320 Cal\/slice \(\$7\.99\)/);
  assert.match(fburgHtml, /NOT proof of an exhaustive maximum/i);
  assert.match(fburgHtml, /Domino&#39;s Aug 2026 Nutrition Guide \(p\. 7\)/);
  assert.match(fburgHtml, /cart prepared, no order placed/i);
  assert.match(fburgHtml, /91 Washington Square Plaza Ste 105/);
  assert.match(fburgHtml, /Papa Johns/);
  assert.match(fburgHtml, /\$14\.99/);
  assert.match(fburgHtml, /3,040 Cal/);
  assert.match(fburgHtml, /411 Chatham Heights Rd/);
  assert.match(fburgHtml, /30 Cal short of 3,000 min/);
  assert.doesNotMatch(fburgHtml, /2,980 Cal/);
  assert.match(fburgHtml, /545 Ferry Rd/);
  assert.match(fburgHtml, /18,693 pts/);
  assert.match(fburgHtml, /limit 1 offer or reward per person\/visit/i);
  assert.match(fburgHtml, /1638 Carl D\. Silver Parkway/);
  assert.match(fburgHtml, /\$19\.99/);
  assert.match(fburgHtml, /2,380 Cal before drinks/);
  assert.match(fburgHtml, /20 oz cup w\/ standardized ice fill/i);
  assert.match(fburgHtml, /875-pt Cookie Skillet/);
  assert.match(fburgHtml, /deduct points upon selecting/i);
  assert.match(fburgHtml, /distance unverified/i);
  assert.match(fburgHtml, /Incomplete \/ Unverified for Fredericksburg/);
  assert.match(fburgHtml, /Excludes tax.*travel/i);

  const kgHtml = renderMealComparison(dataset.mealComparison, 'king-george');
  assert.match(kgHtml, /King George · Separate from Fredericksburg/);
  assert.match(kgHtml, /5320 James Madison Pkwy/);
  assert.doesNotMatch(kgHtml, /meal-card-confirmed/);
});

test('all Dec 21 offers, official calories, exclusions, and BK fixes are accurately represented', () => {
  const byId = Object.fromEntries(dataset.offers.map((o) => [o.id, o]));

  // Domino's cart-verified Mix & Match (91 Washington Sq Plaza Ste 105, Fredericksburg)
  const domMix = byId['dominos-mix-and-match'];
  assert.equal(domMix.area, 'fredericksburg');
  assert.equal(domMix.pickupOfferCalPerDollar.calories, 5280);
  assert.equal(domMix.pickupOfferCalPerDollar.priceUsd, 13.98);
  assert.equal(computeApproxCalPerDollar(5280, 13.98), 378);
  assert.match(domMix.summary, /\$1\.58 tax = \$15\.56/);
  assert.match(domMix.summary, /5,280 Cal total/);
  assert.match(domMix.summary, /not proof of an exhaustive maximum/i);
  assert.match(domMix.accountLocationDependence, /travel distance unverified/i);

  // Papa Johns Fredericksburg carryout
  const pj = byId['papajohns-grand-papa-1499'];
  assert.equal(pj.area, 'fredericksburg');
  assert.equal(computeApproxCalPerDollar(3040, 14.99), 203);

  // McDonald's 545 Ferry Rd daily & weekly deals
  const mcdDaily = byId['mcdonalds-free-fries-drink-daily'];
  assert.equal(mcdDaily.area, 'fredericksburg');
  assert.equal(mcdDaily.endDate, '2027-01-03');
  assert.match(mcdDaily.summary, /320 Cal/);

  const mcdWeekly = byId['mcdonalds-free-med-fries'];
  assert.equal(mcdWeekly.area, 'fredericksburg');
  assert.equal(mcdWeekly.relativeExpiryDays, 6);
  assert.match(mcdWeekly.stackingNote, /may not combine with other offers, discounts, coupons, or combo meals/i);

  // National advertised Meal Deals
  assert.equal(computeIllustrativeCalPerAdvDollar(990, 5), 198);
  assert.equal(computeIllustrativeCalPerAdvDollar(990, 6), 165);
  assert.deepEqual(byId['mcdonalds-mcchicken-meal-deal'].dayparts, { B: null, L: true, D: true, N: true });
  assert.deepEqual(byId['mcdonalds-mcdouble-meal-deal'].dayparts, { B: null, L: true, D: true, N: true });

  // Wendy's Dec 21 offers & verified exclusions
  const wendysFree10 = byId['wendys-free-10pc-nuggets'];
  assert.equal(wendysFree10.area, 'unselected');
  assert.equal(wendysFree10.endDate, '2027-01-16');
  assert.equal(wendysFree10.noDelivery, true);
  assert.match(wendysFree10.summary, /\$7\.99 Dave's Single combo/);
  assert.match(wendysFree10.summary, /Frosty Key Tags/);

  const wendysBogo = byId['wendys-bogo-1-dollar'];
  assert.equal(wendysBogo.endDate, '2027-01-11');
  assert.deepEqual(wendysBogo.dayparts, { B: false, L: null, D: null, N: null });
  assert.equal(wendysBogo.noDelivery, true);

  // BWW Blazin' free dessert & $19.99 Pick 6 Meal for Two (1638 Carl D. Silver Pkwy, Fredericksburg)
  const bww = byId['bww-blazin-free-dessert'];
  assert.equal(bww.area, 'fredericksburg');
  assert.equal(bww.endDate, '2026-12-27');
  assert.match(bww.stackingNote, /Not combinable with other offers/i);
  assert.match(bww.stackingNote, /Pick 6.*unverified/i);

  const bwwPick6 = byId['bww-pick-6-meal-for-two'];
  assert.equal(bwwPick6.area, 'fredericksburg');
  assert.equal(bwwPick6.pickupOfferCalPerDollar.calories, 2380);
  assert.equal(bwwPick6.pickupOfferCalPerDollar.priceUsd, 19.99);
  assert.equal(computeApproxCalPerDollar(2380, 19.99), 119);
  assert.match(bwwPick6.pickupOfferCalPerDollar.basisNote, /20 oz cups with standardized ice fill/i);
  assert.match(bwwPick6.accountLocationDependence, /1638 Carl D\. Silver Parkway, Fredericksburg/);
  assert.match(bwwPick6.accountLocationDependence, /distance unverified/i);

  // Burger King King George BOGO + meals
  const bkBogo = byId['bk-bogo-ocs-king-george'];
  assert.equal(bkBogo.area, 'king-george');
  assert.equal(computeApproxCalPerDollar(1360, 5.49), 248);
  assert.equal(bkBogo.noDelivery, true);
  assert.deepEqual(bkBogo.dayparts, { B: false, L: null, D: null, N: null });

  assert.equal(byId['bk-whopper-meal-899'].daypartLabel, 'No breakfast, except select locations');
  assert.equal(byId['bk-ocs-meal-799'].daypartLabel, 'No breakfast, except select locations');
  assert.equal(byId['bk-welcome-free-sandwich'].area, 'king-george');
});

test('daypart strip distinguishes verified open/excluded from unstated hours', () => {
  const mealStrip = renderDaypartStrip({ B: null, L: true, D: true, N: true });
  assert.match(mealStrip, /Verified available: Lunch, Dinner, Late night/);
  assert.match(mealStrip, /Not specified: Breakfast/);
  assert.doesNotMatch(mealStrip, /Verified excluded: Breakfast/);
  assert.match(mealStrip, /dp-unk.*–/);

  const friesStrip = renderDaypartStrip({ B: false, L: true, D: null, N: null });
  assert.match(friesStrip, /Verified available: Lunch/);
  assert.match(friesStrip, /Verified excluded: Breakfast/);
  assert.match(friesStrip, /dp-off.*✕/);
});

test('top banners filter by area, show area chips, and archive expired/past-window items', () => {
  const fburgBanners = renderFeaturedBanners(dataset.offers, '2026-12-21', '2026-12-21', 'fredericksburg');
  assert.match(fburgBanners, /Grand Papa Pizza/);
  assert.match(fburgBanners, /Free 10-pc Nuggets/);
  assert.match(fburgBanners, /Blazin&#39; Free Dessert/);
  assert.doesNotMatch(fburgBanners, /2× Original Chicken Sandwich/);
  assert.doesNotMatch(fburgBanners, /expired-archive/);

  const kgBanners = renderFeaturedBanners(dataset.offers, '2026-12-21', '2026-12-21', 'king-george');
  assert.match(kgBanners, /2× Original Chicken Sandwich/);
  assert.doesNotMatch(kgBanners, /Grand Papa Pizza/);

  // Dec 28, 2026: BWW Blazin' free dessert (ends Dec 27) is archived as expired
  const dec28Banners = renderFeaturedBanners(dataset.offers, '2026-12-28', '2026-12-21', 'fredericksburg');
  assert.match(dec28Banners, /expired-archive/);
  const activeOnly = dec28Banners.split('<details class="expired-archive">')[0];
  assert.doesNotMatch(activeOnly, /banner-title-bww-blazin-free-dessert/);

  // Dec 28, 2026: McDonald's 6-day relative countdown archived as past observed window (not verified expired)
  const relStatus = getOfferTemporalStatus(
    dataset.offers.find((o) => o.id === 'mcdonalds-free-med-fries'),
    '2026-12-28'
  );
  assert.equal(relStatus.isCurrent, false);
  assert.equal(relStatus.isExpired, false);
  assert.equal(relStatus.isPastObservedWindow, true);
  assert.match(relStatus.statusShort, /Past observed window · Expiry not verified/);
});

test('loyalty balances, official redemption tiers, and unranked caveats render cleanly', () => {
  const loyaltyHtml = renderLoyaltyQuickScan(dataset.loyaltyPrograms.programs);
  assert.match(loyaltyHtml, /18,693 pts/);
  assert.match(loyaltyHtml, /260 pts/);
  assert.match(loyaltyHtml, /5,652 pts/);
  assert.match(loyaltyHtml, /10 pts/);
  assert.match(loyaltyHtml, /0 crowns/);
  assert.match(loyaltyHtml, /No deal/);
  assert.doesNotMatch(loyaltyHtml, /#1\b|Best Loyalty|Best Program|Winner/i);

  const redempHtml = renderRedemptionSnapshots(dataset.loyaltyPrograms.redemptionSnapshots);
  assert.match(redempHtml, /580 Cal.*7,000 pts/s);
  assert.match(redempHtml, /480 Cal.*5,000 pts/s);
  assert.match(redempHtml, /410 Cal.*7,000 pts/s);
  assert.match(redempHtml, /390 Cal.*2,000 pts/s);
  assert.match(redempHtml, /320 Cal.*3,500 pts/s);
  assert.match(redempHtml, /300 Cal.*2,000 pts/s);
  assert.match(redempHtml, /Breakfast only — NOT lunchtime-available/);
  assert.match(redempHtml, /1 per visit/);
  assert.match(redempHtml, /https:\/\/www\.mcdonalds\.com\/us\/en-us\/product\/big-mac\.html/);
  assert.match(redempHtml, /https:\/\/www\.mcdonalds\.com\/us\/en-us\/product\/large-french-fries\.html/);
  assert.match(redempHtml, /https:\/\/www\.dominos\.com\/en\/pages\/rewards\//);
  assert.match(redempHtml, /875 pts/);
  assert.match(redempHtml, /Triple Chocolate Chip Cookie Skillet/);
  assert.match(redempHtml, /860 Cal · \$8\.49/);
  assert.match(redempHtml, /600 pts/);
  assert.match(redempHtml, /700 pts/);
  assert.match(redempHtml, /900 pts/);
  assert.match(redempHtml, /Deducted on select/);
  assert.match(redempHtml, /each reward can only be used once/i);
  assert.match(redempHtml, /Not a Universal Winner/);
});

test('food-type filter, lunch filter, empty states, and stale-snapshot banner work accurately', () => {
  const fburgPizza = filterOffers(dataset.offers, { location: 'fredericksburg', foodType: 'pizza' });
  assert.deepEqual(
    fburgPizza.map((o) => o.id).sort(),
    ['dominos-50-pct-specialty', 'dominos-mix-and-match', 'papajohns-grand-papa-1499']
  );

  const fburgLunch = filterOffers(dataset.offers, { location: 'fredericksburg', lunchOnly: true });
  assert.equal(fburgLunch.some((o) => o.id === 'mcdonalds-2-breakfast-sandwich'), false);

  const empty = filterOffers(dataset.offers, { location: 'fredericksburg', foodType: 'pizza', chain: "McDonald's" });
  assert.equal(empty.length, 0);
  assert.match(renderOfferCards(empty), /No matching deals/);

  assert.equal(renderStaleBanner(getSnapshotFreshness('2026-12-21', '2026-12-21')), '');
  const staleHtml = renderStaleBanner(getSnapshotFreshness('2026-12-21', '2026-12-22'));
  assert.match(staleHtml, /Stale · 1 Day Old/);
  assert.match(staleHtml, /no automated feed/i);
});

test('Cal/$ visual bars keep National Ads, local checks, and DC snapshots separate', () => {
  const advHtml = renderAdvertisedCalCards(dataset.offers);
  assert.match(advHtml, /990 Cal · \$5/);
  assert.match(advHtml, /990 Cal · \$6/);

  const entries = dataset.calorieSnapshots.entries;
  assert.equal(entries.length, 3);
  assert.equal(filterCalorieEntries(entries, 'carryout').length, 2);
  assert.equal(filterCalorieEntries(entries, 'delivery').length, 1);

  const localHtml = renderCalorieCards(entries);
  assert.match(localHtml, /Exact Configuration/);
  assert.match(localHtml, /robust tomato sauce, normal cheese, and garlic crust seasoning/);
  assert.match(localHtml, /Separate unmerged figure/);
  assert.match(localHtml, /200 Cal\/slice/);
});

test('favicon SVG renders burger with airstreams behind it and XSS escaping works', () => {
  const svg = readFileSync(resolve(rootDir, 'src/favicon.svg'), 'utf8');
  assert.ok(svg.indexOf('id="airstreams"') < svg.indexOf('id="burger"'));
  assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  assert.equal(formatIsoDate('2026-12-21'), 'Dec 21, 2026');
  const wendysDates = getDateWindowDisplay(
    dataset.offers.find((o) => o.id === 'wendys-bogo-1-dollar'),
    '2026-12-21'
  );
  assert.equal(wendysDates.endLabel, 'Expires Jan 11, 2027; exact cutoff unverified');
});

test('built dist/ artifacts serve cleanly with location selector, ~3k meal section, and reduced motion', async () => {
  const distDir = resolve(rootDir, 'dist');
  assert.ok(existsSync(resolve(distDir, 'index.html')));
  const page = readFileSync(resolve(distDir, 'index.html'), 'utf8');
  // Visitors land on the deals, under the site's own name.
  assert.match(page, /<title>ValueLedger — Deals &amp; 3,000\+ Cal Meals<\/title>/);
  assert.match(page, /<main id="main-content">\s*(?:<!--.*?-->\s*)?<section[^>]* id="banners"/);
  assert.deepEqual(page.match(/<h1\b.*?<\/h1>/g), ['<h1 id="banners-heading">Top Deals</h1>']);
  assert.match(page, /<link rel="stylesheet" href="\.\/assets\/ledger-[a-f0-9]{16}\.css" \/>\s*<script defer src="\.\/assets\/ledger-[a-f0-9]{16}\.js"><\/script>/);
  assert.ok(existsSync(resolve(distDir, 'data/deals.json')));

  const server = createPreviewServer(distDir);
  await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
  const { port } = server.address();

  try {
    const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    const embedded = htmlText.match(/<script id="deals-bootstrap" type="application\/json">([\s\S]+?)<\/script>/);
    assert.ok(embedded);
    assert.deepEqual(JSON.parse(embedded[1]), dataset);
    assert.ok(htmlText.indexOf('data-location-filter="fredericksburg"') > 0);
    assert.ok(htmlText.indexOf('data-location-filter="king-george"') > 0);
    assert.ok(htmlText.indexOf('id="banners"') < htmlText.indexOf('id="meal-target"'));
    assert.ok(htmlText.indexOf('id="meal-target"') < htmlText.indexOf('id="deals-directory"'));
    assert.match(htmlText, /Lunch not excluded \(check hours\)/);
    assert.match(htmlText, /3,000\+ Cal Meals/);
    assert.match(htmlText, /Min 3,000 Cal · No cap/);
    assert.match(htmlText, /Dec 21, 2026/);
    assert.doesNotMatch(htmlText, /offers don't stack|not stackable/i);

    const cssRes = await fetch(`http://127.0.0.1:${port}/styles.css`);
    assert.equal(cssRes.status, 200);
    const cssText = await cssRes.text();
    assert.match(cssText, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(cssText, /\.offers-grid\s*\{[^}]*align-items:\s*start;/s);
  } finally {
    await new Promise((resolvePromise) => server.close(resolvePromise));
  }
});
