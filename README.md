# ValueLedger — Group pickup and restaurant deals

A zero-dependency, mobile-responsive static website for comparing checkout totals and trip costs, scanning fast-food deals, comparing 3,000+ calorie one-meal options, checking Cal/$ ratios, and tracking loyalty point redemptions across Fredericksburg, VA and King George, VA.

**Live site:** https://restaurant-deals-omega.vercel.app

> **Note:** This site is a **manually checked snapshot, not a live feed**. Offers, local pricing, participation, and stacking rules vary by store and account; prices exclude sales tax (unless noted), fees, and travel. No global minimum cost or exhaustive calorie maximum is claimed.

## Features

- **Location Selector (`Fredericksburg` | `King George` | `All`)**: Keeps Fredericksburg and King George store findings strictly separate, defaulting to Fredericksburg.
- **3,000+ Cal Meal Comparison (No Upper Cap)**: Visual combo cards showing price, total calories, `Cal/$`, and progress against the 3,000 Cal minimum, distinguishing **Confirmed** cart/carryout candidates from **Conditional** and **Unverified** options.
- **Visual Deal Directory & Top Banners**: Custom SVG combo artwork, category/food/chain/search filters, lunch-not-excluded and verified-end-date toggles, stale-snapshot detection, and expired/past-window archiving.
- **Local shortlist** — Choose **Save** on any deal, then **Saved** in the header to compare prices. **Saved only** filters the cards alongside search and the other filters. Reset keeps your bookmarks.
- **Cal / $1 Visual Bars**: Separates local carryout/pickup checks, national advertised meal deals, and Washington, DC reference snapshots.
- **Points & Reward Menus**: Unranked observed balances and redemption tiers across chains (never equating points across programs).

## Which cart costs less?

Open the site or double-click `dist/valueledger.html` after a build. This single file includes the directory and works offline. Follow a store link only if you want to open that chain's website. These links help find a store and do not confirm an offer.

1. Choose the area and two different listings. **Use first two saves** picks eligible saved offers in directory order. Future listings and past windows are excluded from the planner. Changing a listing clears that cart's amounts.
2. Enter final checkout costs with all taxes, fees and discounts. Add round-trip costs for each option if they differ. Blank travel costs count as zero. The planner never uses advertised prices as checkout amounts.
3. Set a group size from 1 to 50 and an optional total budget. **Download split** saves a text note with the cost difference and shares that sum to the exact total. **Try example totals** is a separate scratchpad with fictional prices.

Each area has its own in-memory draft. **Save for today** stores entries in this browser for the current area, local day and snapshot date. **Reset inputs** leaves that copy alone. **Forget saved totals** deletes the area's copy without clearing the current fields. Older copies are ignored, not automatically erased. Local storage in a standalone file varies by browser. Use the text export if storage is unavailable or if moving the file.

## Comparing saved deals

The header counts all saved offers. The comparison shows every save in the selected area, even when a search hides its card. Choose **All** to include other areas. Select a comparison row to jump to the deal and review its conditions.

Prices distinguish pretax pickup amounts from advertised amounts. Without either figure, the row shows the original offer badge and **Total unknown**. A discount or a minimum purchase does not establish the meal cost. **Stale** means the offer was checked before today, using the snapshot date when the individual date is missing. A passed countdown window is distinct from a verified expiry.

The shortlist stores only offer IDs. Checkout totals are saved separately on request. Missing IDs are flagged and dropped on the next edit. If storage is blocked, changes last until reload. To remove a bookmark, select **Saved** on its card.

## Project Structure

- `data/deals.json` — Single source of truth for offers, `mealComparison`, `nearbyChains`, `loyaltyPrograms`, and `calorieSnapshots`.
- `src/index.html` — Semantic page shell with sticky header, area selector, and collapsible caveats drawers.
- `src/render.js` — Pure DOM-free rendering, SVG combo artwork, date/freshness logic, and filtering helpers (shared by browser and tests).
- `src/app.js` — Reads the embedded snapshot first, fetches the JSON file only as a fallback, and reuses deal cards while filtering. Open drawers survive searches and area changes.
- `src/pickup.js` and `src/pickup.css` — Eligibility, exact splits, per-area drafts and the two-cart view.
- `src/styles.css` — Responsive grid layout, visual combo stages, and `prefers-reduced-motion` support.
- `src/favicon.svg` — Burger icon with trailing airstream speed lines behind it.
- `scripts/validate-data.mjs` — Schema, URL, area, and provenance validator for `data/deals.json`.
- `scripts/build.mjs` — Validates data and writes the static `dist/` output, including fingerprinted assets and the standalone copy built with `scripts/offline.mjs`. Rebuild and publish the HTML and JSON together for every snapshot update.
- `scripts/preview.mjs` — Zero-dependency local HTTP preview server for `dist/`. Supports gzip, Brotli, conditional requests and long-lived caching for fingerprinted assets.
- `tests/deals.test.mjs` — Automated unit, rendering, location-separation, privacy, and live `dist/` HTTP smoke tests (`node --test`).
- `tests/shortlist.test.mjs` and `tests/shortlist.browser.mjs` — Fictional fixtures for pricing, filtering, saved state and offline interactions.
- `vercel.json` — Vercel static build configuration (`npm run build` -> `dist`).

## Local Development

Use Node.js 24 or later, or Node.js 22.12+ from the 22.x line. The site and automated Node tests have no package dependencies.

```bash
# Validate data/deals.json
npm run validate

# Validate and build dist/
npm run build

# Run automated tests
npm test

# Serve dist/ locally (http://127.0.0.1:4173)
npm run preview
```

To check the shortlist alone without building or reading the directory dataset, run `node --test tests/shortlist.test.mjs`. The optional browser check uses an existing `playwright-core` installation and cached Chromium. If installed elsewhere, point `NODE_PATH` at its containing `node_modules` directory and run `node tests/shortlist.browser.mjs`. It intercepts requests in isolated offline contexts and needs no server. After building, use `node tests/pickup.browser.mjs` to check the standalone planner in Chromium with and without browser storage.

## Updating Deals

1. Edit `data/deals.json` (each offer requires `area`, `chain`, `category`, `title`, `summary`, `lunchStatus`, `checkedDate`, `endDateStatus`, `accountLocationDependence`, `stackingNote`, and `restrictions[]`).
2. Run `npm run build && npm test`.
3. Preview locally with `npm run preview` before deploying with `vercel --prod`.
