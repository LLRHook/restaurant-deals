# ValueLedger — Restaurant Deals & 3,000+ Cal Meals

A zero-dependency, mobile-responsive static website for scanning fast-food deals, comparing 3,000+ calorie one-meal options, checking Cal/$ ratios, and tracking loyalty point redemptions across Fredericksburg, VA and King George, VA.

**Live site:** https://restaurant-deals-omega.vercel.app

> **Note:** This site is a **manually checked snapshot, not a live feed**. Offers, local pricing, participation, and stacking rules vary by store and account; prices exclude sales tax (unless noted), fees, and travel. No global minimum cost or exhaustive calorie maximum is claimed.

## Features

- **Location Selector (`Fredericksburg` | `King George` | `All`)**: Keeps Fredericksburg and King George store findings strictly separate, defaulting to Fredericksburg.
- **3,000+ Cal Meal Comparison (No Upper Cap)**: Visual combo cards showing price, total calories, `Cal/$`, and progress against the 3,000 Cal minimum, distinguishing **Confirmed** cart/carryout candidates from **Conditional** and **Unverified** options.
- **Visual Deal Directory & Top Banners**: Custom SVG combo artwork, category/food/chain/search filters, lunch-not-excluded and verified-end-date toggles, stale-snapshot detection, and expired/past-window archiving.
- **Cal / $1 Visual Bars**: Separates local carryout/pickup checks, national advertised meal deals, and Washington, DC reference snapshots.
- **Points & Reward Menus**: Unranked observed balances and redemption tiers across chains (never equating points across programs).

## Project Structure

- `data/deals.json` — Single source of truth for offers, `mealComparison`, `nearbyChains`, `loyaltyPrograms`, and `calorieSnapshots`.
- `src/index.html` — Semantic page shell with sticky header, area selector, and collapsible caveats drawers.
- `src/render.js` — Pure DOM-free rendering, SVG combo artwork, date/freshness logic, and filtering helpers (shared by browser and tests).
- `src/app.js` — Reads the embedded snapshot first, fetches the JSON file only as a fallback, and reuses deal cards while filtering. Open drawers survive search and reset within the same area.
- `src/styles.css` — Responsive grid layout, visual combo stages, and `prefers-reduced-motion` support.
- `src/favicon.svg` — Burger icon with trailing airstream speed lines behind it.
- `scripts/validate-data.mjs` — Schema, URL, area, and provenance validator for `data/deals.json`.
- `scripts/build.mjs` — Validates data and writes the static `dist/` output. Rebuild and publish the HTML and JSON together for every snapshot update.
- `scripts/preview.mjs` — Zero-dependency local HTTP preview server for `dist/`.
- `tests/deals.test.mjs` — Automated unit, rendering, location-separation, privacy, and live `dist/` HTTP smoke tests (`node --test`).
- `vercel.json` — Vercel static build configuration (`npm run build` -> `dist`).

## Local Development

Requires Node.js >= 20 (zero external dependencies):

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

## Updating Deals

1. Edit `data/deals.json` (each offer requires `area`, `chain`, `category`, `title`, `summary`, `lunchStatus`, `checkedDate`, `endDateStatus`, `accountLocationDependence`, `stackingNote`, and `restrictions[]`).
2. Run `npm run build && npm test`.
3. Preview locally with `npm run preview` before deploying with `vercel --prod`.
