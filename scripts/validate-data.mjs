import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HTTP_URL_RE = /^https?:\/\/[^\s]+$/i;
const VALID_CATEGORIES = new Set(['deal', 'combo', 'loyalty']);
const VALID_END_STATUSES = new Set(['verified', 'relative', 'unknown']);
const VALID_LUNCH_STATUSES = new Set(['eligible', 'excluded']);
const VALID_FOOD_TYPES = new Set(['burger', 'chicken', 'pizza']);
const VALID_CHANNEL_TYPES = new Set(['carryout', 'delivery']);
const VALID_AREAS = new Set(['fredericksburg', 'king-george', 'national', 'unselected']);
const VALID_NEARBY_AREAS = new Set(['fredericksburg', 'king-george']);
const VALID_MEAL_STATUSES = new Set(['confirmed', 'conditional', 'unverified']);

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

export function validateDataset(data) {
  const errors = [];

  if (!data || typeof data !== 'object') {
    return ['Dataset must be a JSON object.'];
  }

  // Meta validation
  if (!data.meta || typeof data.meta !== 'object') {
    errors.push('Missing meta object.');
  } else {
    if (!isNonEmptyString(data.meta.datasetStatus)) {
      errors.push('meta.datasetStatus must be a non-empty string.');
    } else if (!/manual|sample/i.test(data.meta.datasetStatus) || !/not a live feed/i.test(data.meta.datasetStatus)) {
      errors.push('meta.datasetStatus must clearly label the dataset as a manually checked sample, not a live feed.');
    }
    if (!ISO_DATE_RE.test(String(data.meta.lastChecked || ''))) {
      errors.push('meta.lastChecked must be an ISO date (YYYY-MM-DD).');
    }
    if (!Array.isArray(data.meta.generalDisclaimers) || data.meta.generalDisclaimers.length === 0) {
      errors.push('meta.generalDisclaimers must be a non-empty array.');
    }
  }

  // Meal comparison validation
  if (!data.mealComparison || typeof data.mealComparison !== 'object') {
    errors.push('Missing mealComparison object.');
  } else {
    if (typeof data.mealComparison.targetCalories !== 'number' || data.mealComparison.targetCalories <= 0) {
      errors.push('mealComparison.targetCalories must be a positive number.');
    }
    if (!ISO_DATE_RE.test(String(data.mealComparison.checkedDate || ''))) {
      errors.push('mealComparison.checkedDate must be YYYY-MM-DD.');
    }
    if (!isNonEmptyString(data.mealComparison.caveatBanner)) {
      errors.push('mealComparison.caveatBanner is required.');
    }
    if (!isNonEmptyString(data.mealComparison.kingGeorgeNote)) {
      errors.push('mealComparison.kingGeorgeNote is required.');
    }
    if (!Array.isArray(data.mealComparison.candidates) || data.mealComparison.candidates.length === 0) {
      errors.push('mealComparison.candidates must be a non-empty array.');
    } else {
      for (const [idx, cand] of data.mealComparison.candidates.entries()) {
        const p = `mealComparison.candidates[${idx}] (${cand?.id || 'no-id'})`;
        if (!isNonEmptyString(cand?.chain)) errors.push(`${p}: chain is required.`);
        if (!isNonEmptyString(cand?.title)) errors.push(`${p}: title is required.`);
        if (!isNonEmptyString(cand?.store)) errors.push(`${p}: store is required.`);
        if (!VALID_MEAL_STATUSES.has(cand?.status)) {
          errors.push(`${p}: status must be confirmed, conditional, or unverified.`);
        }
        if (!isNonEmptyString(cand?.outOfPocketLabel)) errors.push(`${p}: outOfPocketLabel is required.`);
        if (!isNonEmptyString(cand?.pointsUsed)) errors.push(`${p}: pointsUsed is required.`);
        if (!isNonEmptyString(cand?.channelMode)) errors.push(`${p}: channelMode is required.`);
        if (!isNonEmptyString(cand?.exclusions)) errors.push(`${p}: exclusions is required.`);
      }
    }
  }

  // Offers validation
  if (!Array.isArray(data.offers) || data.offers.length === 0) {
    errors.push('offers must be a non-empty array.');
  } else {
    const seenIds = new Set();
    for (const [idx, offer] of data.offers.entries()) {
      const prefix = `offers[${idx}] (${offer?.id || 'no-id'})`;
      if (!isNonEmptyString(offer?.id)) {
        errors.push(`${prefix}: id is required.`);
      } else if (seenIds.has(offer.id)) {
        errors.push(`${prefix}: duplicate offer id.`);
      } else {
        seenIds.add(offer.id);
      }

      if (!isNonEmptyString(offer?.chain)) errors.push(`${prefix}: chain is required.`);
      if (!VALID_AREAS.has(offer?.area)) {
        errors.push(`${prefix}: area must be one of fredericksburg, king-george, national, unselected.`);
      }
      if (!VALID_CATEGORIES.has(offer?.category)) {
        errors.push(`${prefix}: category must be one of deal, combo, loyalty.`);
      }
      if (!isNonEmptyString(offer?.title)) errors.push(`${prefix}: title is required.`);
      if (!isNonEmptyString(offer?.summary)) errors.push(`${prefix}: summary is required.`);
      if (!VALID_LUNCH_STATUSES.has(offer?.lunchStatus)) {
        errors.push(`${prefix}: lunchStatus must be eligible or excluded.`);
      }
      if (!isNonEmptyString(offer?.lunchNote)) {
        errors.push(`${prefix}: lunchNote is required.`);
      }
      if (!Array.isArray(offer?.foodTypes)) {
        errors.push(`${prefix}: foodTypes must be an array (empty for broad/unspecified offers).`);
      } else {
        for (const tag of offer.foodTypes) {
          if (!VALID_FOOD_TYPES.has(tag)) {
            errors.push(`${prefix}: unknown foodTypes tag "${tag}".`);
          }
        }
      }
      if (!isNonEmptyString(offer?.source)) errors.push(`${prefix}: source is required.`);
      if (Array.isArray(offer?.sources)) {
        for (const [sIdx, src] of offer.sources.entries()) {
          if (!isNonEmptyString(src?.label)) {
            errors.push(`${prefix}.sources[${sIdx}]: label is required.`);
          }
          if (src?.url !== null && src?.url !== undefined && !HTTP_URL_RE.test(String(src.url))) {
            errors.push(`${prefix}.sources[${sIdx}]: url must be null or a valid http(s) URL.`);
          }
        }
      }
      if (!ISO_DATE_RE.test(String(offer?.checkedDate || ''))) {
        errors.push(`${prefix}: checkedDate must be YYYY-MM-DD.`);
      }

      if (offer?.startDate !== null && offer?.startDate !== undefined) {
        if (!ISO_DATE_RE.test(String(offer.startDate))) {
          errors.push(`${prefix}: startDate must be null or YYYY-MM-DD.`);
        }
      } else if (!isNonEmptyString(offer?.startDateNote)) {
        errors.push(`${prefix}: startDateNote is required when startDate is null.`);
      }

      if (!VALID_END_STATUSES.has(offer?.endDateStatus)) {
        errors.push(`${prefix}: endDateStatus must be verified, relative, or unknown.`);
      }
      if (offer?.endDateStatus === 'verified') {
        if (!ISO_DATE_RE.test(String(offer?.endDate || ''))) {
          errors.push(`${prefix}: endDate must be YYYY-MM-DD when endDateStatus is verified.`);
        }
      } else {
        if (offer?.endDate !== null) {
          errors.push(`${prefix}: endDate must be null when endDateStatus is ${offer?.endDateStatus}.`);
        }
        if (!isNonEmptyString(offer?.endDateNote)) {
          errors.push(`${prefix}: endDateNote is required when endDateStatus is ${offer?.endDateStatus}.`);
        }
        if (
          offer?.relativeExpiryDays !== undefined &&
          (!Number.isInteger(offer.relativeExpiryDays) || offer.relativeExpiryDays <= 0)
        ) {
          errors.push(`${prefix}: relativeExpiryDays must be a positive integer when provided.`);
        }
      }

      if (!isNonEmptyString(offer?.accountLocationDependence)) {
        errors.push(`${prefix}: accountLocationDependence is required.`);
      }
      if (!isNonEmptyString(offer?.stackingNote)) {
        errors.push(`${prefix}: stackingNote is required.`);
      }
      if (offer?.illustrativeCalPerAdvDollar) {
        const ill = offer.illustrativeCalPerAdvDollar;
        if (typeof ill.calories !== 'number' || ill.calories <= 0) {
          errors.push(`${prefix}.illustrativeCalPerAdvDollar.calories must be a positive number.`);
        }
        if (typeof ill.advertisedPriceUsd !== 'number' || ill.advertisedPriceUsd <= 0) {
          errors.push(`${prefix}.illustrativeCalPerAdvDollar.advertisedPriceUsd must be a positive number.`);
        }
        if (!isNonEmptyString(ill.formulaText) || !isNonEmptyString(ill.basisNote)) {
          errors.push(`${prefix}.illustrativeCalPerAdvDollar requires formulaText and basisNote.`);
        }
      }
      if (offer?.pickupOfferCalPerDollar) {
        const pk = offer.pickupOfferCalPerDollar;
        if (typeof pk.calories !== 'number' || pk.calories <= 0) {
          errors.push(`${prefix}.pickupOfferCalPerDollar.calories must be a positive number.`);
        }
        if (typeof pk.priceUsd !== 'number' || pk.priceUsd <= 0) {
          errors.push(`${prefix}.pickupOfferCalPerDollar.priceUsd must be a positive number.`);
        }
        if (!isNonEmptyString(pk.formulaText) || !isNonEmptyString(pk.basisNote)) {
          errors.push(`${prefix}.pickupOfferCalPerDollar requires formulaText and basisNote.`);
        }
      }
      if (!Array.isArray(offer?.restrictions) || offer.restrictions.length === 0) {
        errors.push(`${prefix}: restrictions must be a non-empty array.`);
      }
    }
  }

  // Ongoing loyalty programs validation
  if (!data.loyaltyPrograms || typeof data.loyaltyPrograms !== 'object') {
    errors.push('Missing loyaltyPrograms object.');
  } else {
    if (!isNonEmptyString(data.loyaltyPrograms.disclaimerBody)) {
      errors.push('loyaltyPrograms.disclaimerBody is required.');
    }
    if (!Array.isArray(data.loyaltyPrograms.programs) || data.loyaltyPrograms.programs.length === 0) {
      errors.push('loyaltyPrograms.programs must be a non-empty array.');
    } else {
      const seenProgIds = new Set();
      for (const [idx, prog] of data.loyaltyPrograms.programs.entries()) {
        const prefix = `loyaltyPrograms.programs[${idx}] (${prog?.id || 'no-id'})`;
        if (!isNonEmptyString(prog?.id)) {
          errors.push(`${prefix}: id is required.`);
        } else if (seenProgIds.has(prog.id)) {
          errors.push(`${prefix}: duplicate program id.`);
        } else {
          seenProgIds.add(prog.id);
        }

        if (!isNonEmptyString(prog?.chain)) errors.push(`${prefix}: chain is required.`);
        if (!isNonEmptyString(prog?.programName)) errors.push(`${prefix}: programName is required.`);
        if (!isNonEmptyString(prog?.earningHeadline)) errors.push(`${prefix}: earningHeadline is required.`);
        if (!isNonEmptyString(prog?.earningDetails)) errors.push(`${prefix}: earningDetails is required.`);
        if (!isNonEmptyString(prog?.howToEarn)) errors.push(`${prefix}: howToEarn is required.`);
        if (!Array.isArray(prog?.keyRules) || prog.keyRules.length === 0) {
          errors.push(`${prefix}: keyRules must be a non-empty array.`);
        }
        if (!isNonEmptyString(prog?.sourceLabel)) errors.push(`${prefix}: sourceLabel is required.`);
        if (!HTTP_URL_RE.test(String(prog?.sourceUrl || ''))) {
          errors.push(`${prefix}: sourceUrl must be a valid http(s) URL.`);
        }
        if (!ISO_DATE_RE.test(String(prog?.checkedDate || ''))) {
          errors.push(`${prefix}: checkedDate must be YYYY-MM-DD.`);
        }
      }
    }

    // Optional redemptionSnapshots validation
    const redemptions = data.loyaltyPrograms.redemptionSnapshots;
    if (redemptions) {
      if (!isNonEmptyString(redemptions.disclaimerBody)) {
        errors.push('loyaltyPrograms.redemptionSnapshots.disclaimerBody is required.');
      }
      const mcd = redemptions.mcdonalds2000Tier;
      if (!mcd || !HTTP_URL_RE.test(String(mcd.rewardsPageUrl || ''))) {
        errors.push('redemptionSnapshots.mcdonalds2000Tier.rewardsPageUrl must be a valid http(s) URL.');
      }
      if (!Array.isArray(mcd?.items) || mcd.items.length === 0) {
        errors.push('redemptionSnapshots.mcdonalds2000Tier.items must be a non-empty array.');
      } else {
        for (const [idx, item] of mcd.items.entries()) {
          const p = `redemptionSnapshots.mcdonalds2000Tier.items[${idx}]`;
          if (!isNonEmptyString(item?.item)) errors.push(`${p}: item is required.`);
          if (typeof item?.calories !== 'number' || item.calories <= 0) {
            errors.push(`${p}: calories must be a positive number.`);
          }
          if (!VALID_LUNCH_STATUSES.has(item?.lunchStatus)) {
            errors.push(`${p}: lunchStatus must be eligible or excluded.`);
          }
          if (!HTTP_URL_RE.test(String(item?.sourceUrl || ''))) {
            errors.push(`${p}: sourceUrl must be a valid http(s) URL.`);
          }
        }
      }
      const dom = redemptions.dominosTiers;
      if (!dom || !Array.isArray(dom.tiers) || dom.tiers.length === 0) {
        errors.push('redemptionSnapshots.dominosTiers.tiers must be a non-empty array.');
      } else {
        for (const [idx, tier] of dom.tiers.entries()) {
          const p = `redemptionSnapshots.dominosTiers.tiers[${idx}]`;
          if (typeof tier?.pointsCost !== 'number' || tier.pointsCost <= 0) {
            errors.push(`${p}: pointsCost must be a positive number.`);
          }
          if (!isNonEmptyString(tier?.options)) errors.push(`${p}: options is required.`);
          if (!/unverified/i.test(String(tier?.calorieStatus || ''))) {
            errors.push(`${p}: calorieStatus must explicitly note calories are unverified.`);
          }
        }
      }
      if (!Array.isArray(dom?.sources) || dom.sources.length === 0) {
        errors.push('redemptionSnapshots.dominosTiers.sources must be a non-empty array.');
      } else {
        for (const [idx, src] of dom.sources.entries()) {
          if (!HTTP_URL_RE.test(String(src?.url || ''))) {
            errors.push(`redemptionSnapshots.dominosTiers.sources[${idx}]: url must be a valid http(s) URL.`);
          }
        }
      }
      const bww = redemptions.bwwBlazinTiers;
      if (bww) {
        if (!Array.isArray(bww.tiers) || bww.tiers.length === 0) {
          errors.push('redemptionSnapshots.bwwBlazinTiers.tiers must be a non-empty array.');
        } else {
          for (const [idx, tier] of bww.tiers.entries()) {
            const p = `redemptionSnapshots.bwwBlazinTiers.tiers[${idx}]`;
            if (typeof tier?.pointsCost !== 'number' || tier.pointsCost <= 0) {
              errors.push(`${p}: pointsCost must be a positive number.`);
            }
            if (!isNonEmptyString(tier?.options)) errors.push(`${p}: options is required.`);
            if (!isNonEmptyString(tier?.calorieNote)) errors.push(`${p}: calorieNote is required.`);
          }
        }
        if (!Array.isArray(bww.sources) || bww.sources.length === 0) {
          errors.push('redemptionSnapshots.bwwBlazinTiers.sources must be a non-empty array.');
        } else {
          for (const [idx, src] of bww.sources.entries()) {
            if (!HTTP_URL_RE.test(String(src?.url || ''))) {
              errors.push(`redemptionSnapshots.bwwBlazinTiers.sources[${idx}]: url must be a valid http(s) URL.`);
            }
          }
        }
      }
    }
  }

  // Calorie snapshots validation
  if (!data.calorieSnapshots || typeof data.calorieSnapshots !== 'object') {
    errors.push('Missing calorieSnapshots object.');
  } else {
    if (!isNonEmptyString(data.calorieSnapshots.disclaimerBody)) {
      errors.push('calorieSnapshots.disclaimerBody is required.');
    }
    if (!Array.isArray(data.calorieSnapshots.entries) || data.calorieSnapshots.entries.length === 0) {
      errors.push('calorieSnapshots.entries must be a non-empty array.');
    } else {
      const seenCalIds = new Set();
      for (const [idx, entry] of data.calorieSnapshots.entries.entries()) {
        const prefix = `calorieSnapshots.entries[${idx}] (${entry?.id || 'no-id'})`;
        if (!isNonEmptyString(entry?.id)) {
          errors.push(`${prefix}: id is required.`);
        } else if (seenCalIds.has(entry.id)) {
          errors.push(`${prefix}: duplicate entry id.`);
        } else {
          seenCalIds.add(entry.id);
        }

        if (!isNonEmptyString(entry?.chain)) errors.push(`${prefix}: chain is required.`);
        if (!isNonEmptyString(entry?.item)) errors.push(`${prefix}: item is required.`);
        if (!isNonEmptyString(entry?.channel)) errors.push(`${prefix}: channel is required.`);
        if (!VALID_CHANNEL_TYPES.has(entry?.channelType)) {
          errors.push(`${prefix}: channelType must be carryout or delivery.`);
        }
        if (!isNonEmptyString(entry?.location)) errors.push(`${prefix}: location is required.`);
        if (!isNonEmptyString(entry?.source)) errors.push(`${prefix}: source is required.`);
        if (!ISO_DATE_RE.test(String(entry?.checkedDate || ''))) {
          errors.push(`${prefix}: checkedDate must be YYYY-MM-DD.`);
        }
        if (typeof entry?.priceUsd !== 'number' || entry.priceUsd <= 0) {
          errors.push(`${prefix}: priceUsd must be a positive number.`);
        }
        if (typeof entry?.caloriesTotal !== 'number' || entry.caloriesTotal <= 0) {
          errors.push(`${prefix}: caloriesTotal must be a positive number.`);
        }
        if (!isNonEmptyString(entry?.calorieBasis)) {
          errors.push(`${prefix}: calorieBasis is required.`);
        }
        if (
          typeof entry?.caloriesPerServing === 'number' &&
          typeof entry?.servings === 'number' &&
          entry.caloriesPerServing * entry.servings !== entry.caloriesTotal
        ) {
          errors.push(`${prefix}: caloriesPerServing * servings must equal caloriesTotal.`);
        }
      }
    }
  }

  // Optional nearbyChains validation
  if (data.nearbyChains) {
    if (!Array.isArray(data.nearbyChains.entries) || data.nearbyChains.entries.length === 0) {
      errors.push('nearbyChains.entries must be a non-empty array when nearbyChains is present.');
    } else {
      for (const [idx, entry] of data.nearbyChains.entries.entries()) {
        const prefix = `nearbyChains.entries[${idx}] (${entry?.id || 'no-id'})`;
        if (!isNonEmptyString(entry?.chain)) errors.push(`${prefix}: chain is required.`);
        if (!VALID_NEARBY_AREAS.has(entry?.area)) {
          errors.push(`${prefix}: area must be fredericksburg or king-george.`);
        }
        if (!['regular-menu', 'verification-pending'].includes(entry?.statusType)) {
          errors.push(`${prefix}: statusType must be regular-menu or verification-pending.`);
        }
        if (!isNonEmptyString(entry?.location)) errors.push(`${prefix}: location is required.`);
        if (!HTTP_URL_RE.test(String(entry?.locationUrl || ''))) {
          errors.push(`${prefix}: locationUrl must be a valid http(s) URL.`);
        }
        if (!ISO_DATE_RE.test(String(entry?.checkedDate || ''))) {
          errors.push(`${prefix}: checkedDate must be YYYY-MM-DD.`);
        }
        if (entry?.statusType === 'regular-menu') {
          const snap = entry?.menuSnapshot;
          if (!snap || typeof snap.priceUsd !== 'number' || snap.priceUsd <= 0) {
            errors.push(`${prefix}: regular-menu entry requires menuSnapshot.priceUsd > 0.`);
          }
          if (!snap || typeof snap.caloriesTotal !== 'number' || snap.caloriesTotal <= 0) {
            errors.push(`${prefix}: regular-menu entry requires menuSnapshot.caloriesTotal > 0.`);
          }
          if (!HTTP_URL_RE.test(String(snap?.sourceUrl || ''))) {
            errors.push(`${prefix}: regular-menu entry requires valid menuSnapshot.sourceUrl.`);
          }
        }
      }
    }
  }

  return errors;
}

const isDirectRun =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const dataPath = resolve(rootDir, 'data/deals.json');
  const raw = readFileSync(dataPath, 'utf8');
  const parsed = JSON.parse(raw);
  const errors = validateDataset(parsed);

  if (errors.length > 0) {
    console.error(`Dataset validation failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Dataset valid: ${parsed.offers.length} offers, ${parsed.loyaltyPrograms.programs.length} loyalty programs, and ${parsed.calorieSnapshots.entries.length} calorie snapshots (checked ${parsed.meta.lastChecked}).`
  );
}
