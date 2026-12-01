/**
 * Sample Historical Surplus & Demand Forecast Demonstrations
 * Clearly labelled as rule-based heuristic estimates computed from sample historical data.
 * NOT a trained machine learning model.
 */

export const SAMPLE_HISTORICAL_DAILY_DATA = [
  { day: 'Mon', avgSurplusMeals: 310, avgNgoDemand: 380, rescuedMeals: 285 },
  { day: 'Tue', avgSurplusMeals: 295, avgNgoDemand: 375, rescuedMeals: 270 },
  { day: 'Wed', avgSurplusMeals: 340, avgNgoDemand: 410, rescuedMeals: 318 },
  { day: 'Thu', avgSurplusMeals: 365, avgNgoDemand: 420, rescuedMeals: 340 },
  { day: 'Fri', avgSurplusMeals: 455, avgNgoDemand: 470, rescuedMeals: 422 },
  { day: 'Sat', avgSurplusMeals: 520, avgNgoDemand: 510, rescuedMeals: 486 },
  { day: 'Sun', avgSurplusMeals: 480, avgNgoDemand: 495, rescuedMeals: 448 },
];

export const SAMPLE_CATEGORY_TRENDS = [
  { category: 'Prepared Meals', historicalSharePct: 48, peakWindow: '20:30 - 22:30', estimatedNext7Days: 1320 },
  { category: 'Bakery & Bread', historicalSharePct: 24, peakWindow: '19:30 - 21:30', estimatedNext7Days: 660 },
  { category: 'Produce & Salads', historicalSharePct: 14, peakWindow: '20:00 - 22:00', estimatedNext7Days: 385 },
  { category: 'Dairy & Desserts', historicalSharePct: 9, peakWindow: '21:00 - 22:30', estimatedNext7Days: 245 },
  { category: 'Packaged Dry Goods', historicalSharePct: 5, peakWindow: '18:00 - 21:00', estimatedNext7Days: 140 },
];

/**
 * Generate a 7-day demand & surplus estimate using simple moving average + day-of-week variance.
 */
export function generateDemandSurplusForecast(hotels, ngos) {
  const totalNgoCapacity = ngos.reduce((s, n) => s + n.dailyCapacity, 0);
  const totalNgoDemand = ngos.reduce((s, n) => s + n.dailyRequirement, 0);
  const scaleFactor = totalNgoDemand > 0 ? Math.max(0.85, Math.min(1.25, totalNgoDemand / 430)) : 1;

  const weeklyForecast = SAMPLE_HISTORICAL_DAILY_DATA.map((row) => {
    const estimatedSurplus = Math.round(row.avgSurplusMeals * (0.95 + hotels.length * 0.02));
    const estimatedDemand = Math.round(row.avgNgoDemand * scaleFactor);
    const estimatedRescuable = Math.min(estimatedSurplus, totalNgoCapacity, estimatedDemand);
    return {
      day: row.day,
      estimatedSurplus,
      estimatedDemand,
      estimatedRescuable,
      gapOrExcess: estimatedDemand - estimatedSurplus,
    };
  });

  const hotelEstimates = hotels.map((h) => {
    const base = h.typicalDailySurplus || 65;
    return {
      hotelId: h.id,
      hotelName: h.name,
      closingTime: h.closingTime,
      estimatedTonightMeals: Math.round(base * 1.05),
      peakSurplusWindow: h.closingTime,
      basis: 'Sample 14-day rolling average (heuristic estimate)',
    };
  });

  return {
    disclaimer:
      'ESTIMATE ONLY: Rule-based rolling-average heuristic built from sample historical data. Not a trained ML model or guaranteed prediction.',
    weeklyForecast,
    categoryTrends: SAMPLE_CATEGORY_TRENDS,
    hotelEstimates,
  };
}
