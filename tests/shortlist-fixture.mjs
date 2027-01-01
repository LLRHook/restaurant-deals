// Fictional offers only. The app and browser tests never need a live endpoint.
const common = {
  area: 'fredericksburg', areaLabel: 'Fredericksburg', chain: 'Moon Spoon',
  category: 'combo', lunchStatus: 'eligible', checkedDate: '2020-01-02',
  foodTypes: ['pizza'], badgeText: '$8.25', endDateStatus: 'unknown',
  comboItems: [{ label: 'Slice', icon: 'pizza' }]
};

export const fixture = {
  meta: { defaultLocation: common.area, lastChecked: common.checkedDate },
  mealComparison: { candidates: [] },
  loyaltyPrograms: { programs: [] },
  calorieSnapshots: { entries: [] },
  nearbyChains: { entries: [] },
  offers: [
    {
      ...common, id: 'slice', title: 'Garden pizza', featuredBanner: true,
      pickupOfferCalPerDollar: { priceUsd: 8.25, calories: 800 }
    },
    {
      ...common, id: 'wrap', title: 'Pepper wrap', chain: 'Sky Kitchen',
      area: 'national', areaLabel: 'National', scopeType: 'national',
      badgeText: '$5', foodTypes: ['chicken'], comboItems: [], checkedDate: '2020-01-10',
      illustrativeCalPerAdvDollar: { advertisedPriceUsd: 5, calories: 600 }
    },
    {
      ...common, id: 'perk', title: 'Cloud club reward', category: 'loyalty',
      badgeText: '$3 off $20', endDateStatus: 'verified', endDate: '2020-01-04'
    },
    {
      ...common, id: 'pie', title: 'Half moon pie', area: 'king-george',
      areaLabel: 'King George', badgeText: 'BOGO', endDateStatus: 'relative', relativeExpiryDays: 3
    }
  ]
};
