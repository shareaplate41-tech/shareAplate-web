import { calculateDistanceKm, RADIUS_TIERS_KM } from './geo.js';
import { getListingQuantities, getNgoCapacityUsage } from './allocationEngine.js';

/**
 * Explainable Rule-Based Matching & Scoring Engine.
 * Uses transparent weighted heuristics (Distance, Food Preference, Capacity Fit, Daily Need).
 * Does NOT use machine learning or image-based food quality inference.
 */
export function scoreNgoForListing(listing, ngo, allocations, offers = []) {
  const distanceKm = calculateDistanceKm(listing.coordinates, ngo.coordinates);
  const quantities = getListingQuantities(listing, allocations);
  const remainingNeeded = quantities.remainingQty;
  const capacityInfo = getNgoCapacityUsage(ngo, allocations);

  const existingOffer = offers.find(
    (o) => o.listingId === listing.id && o.ngoId === ngo.id
  );

  const withinRadius = distanceKm <= listing.searchRadiusKm;
  const hasCapacity = capacityInfo.remainingCapacity > 0;
  const hasRejected = existingOffer?.status === 'rejected';
  const alreadyHasActiveOffer =
    existingOffer &&
    ['pending', 'accepted', 'partial_accepted', 'collected'].includes(existingOffer.status);

  // 1. Proximity Score (0-35 pts)
  const maxRefKm = Math.max(listing.searchRadiusKm, 10);
  const proximityScore = withinRadius
    ? Math.max(5, Math.round(35 * (1 - distanceKm / (maxRefKm + 2))))
    : 0;

  // 2. Food Preference Match (0-25 pts)
  const exactPref = ngo.foodPreferences.includes(listing.foodCategory);
  const broadPref = ngo.foodPreferences.length >= 3;
  const preferenceScore = exactPref ? 25 : broadPref ? 14 : 6;

  // 3. Capacity Fit Score (0-25 pts)
  const usableCapacity = Math.min(capacityInfo.remainingCapacity, Math.max(remainingNeeded, 1));
  const capacityScore =
    remainingNeeded > 0 && capacityInfo.remainingCapacity > 0
      ? Math.min(25, Math.round((usableCapacity / remainingNeeded) * 25))
      : 0;

  // 4. Daily Unmet Need Score (0-15 pts)
  const unmetNeed = Math.max(0, ngo.dailyRequirement - capacityInfo.usedMeals);
  const needRatio = ngo.dailyRequirement > 0 ? unmetNeed / ngo.dailyRequirement : 0;
  const dailyNeedScore = Math.min(15, Math.round(needRatio * 15));

  const totalScore = proximityScore + preferenceScore + capacityScore + dailyNeedScore;

  const reasons = [];
  if (withinRadius) {
    reasons.push(`${distanceKm} km away (within ${listing.searchRadiusKm} km radius)`);
  } else {
    reasons.push(`${distanceKm} km away (outside ${listing.searchRadiusKm} km radius)`);
  }

  if (exactPref) {
    reasons.push(`Accepts ${listing.foodCategory}`);
  } else {
    reasons.push(`Secondary category match (${listing.foodCategory} not primary)`);
  }

  reasons.push(
    `${capacityInfo.remainingCapacity} meals capacity available (${capacityInfo.usedMeals}/${ngo.dailyCapacity} used)`
  );

  if (unmetNeed > 0) {
    reasons.push(`${unmetNeed} meals still needed toward daily target`);
  }

  let ineligibleReason = null;
  if (hasRejected) ineligibleReason = 'Previously declined this offer';
  else if (alreadyHasActiveOffer) ineligibleReason = `Already has offer (${existingOffer.status})`;
  else if (!withinRadius) ineligibleReason = `Outside current ${listing.searchRadiusKm} km search radius`;
  else if (!hasCapacity) ineligibleReason = 'Daily receiving capacity reached';

  const eligible = !ineligibleReason && remainingNeeded > 0;
  const recommendedAllocation = eligible
    ? Math.min(remainingNeeded, capacityInfo.remainingCapacity)
    : 0;

  return {
    ngoId: ngo.id,
    ngoName: ngo.name,
    ngoNeighborhood: ngo.neighborhood,
    distanceKm,
    remainingCapacity: capacityInfo.remainingCapacity,
    dailyRequirement: ngo.dailyRequirement,
    unmetNeed,
    totalScore,
    breakdown: {
      proximity: proximityScore,
      preference: preferenceScore,
      capacityFit: capacityScore,
      dailyNeed: dailyNeedScore,
    },
    reasons,
    eligible,
    ineligibleReason,
    recommendedAllocation,
    existingOfferStatus: existingOffer?.status || null,
  };
}

/**
 * Rank all NGOs for a given listing and separate eligible vs waiting/excluded candidates.
 */
export function evaluateMatchingForListing(listing, ngos, allocations, offers) {
  const evaluated = ngos.map((ngo) => scoreNgoForListing(listing, ngo, allocations, offers));
  evaluated.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.distanceKm - b.distanceKm;
  });

  const eligibleCandidates = evaluated.filter((item) => item.eligible);
  const outsideRadiusCandidates = evaluated.filter(
    (item) =>
      !item.eligible &&
      item.ineligibleReason?.startsWith('Outside current') &&
      item.remainingCapacity > 0
  );

  return {
    allCandidates: evaluated,
    eligibleCandidates,
    outsideRadiusCandidates,
  };
}

/**
 * Plan multi-NGO allocation split across top ranked eligible NGOs.
 */
export function planMultiNgoSplit(remainingQty, eligibleCandidates) {
  let left = remainingQty;
  const plan = [];
  for (const candidate of eligibleCandidates) {
    if (left <= 0) break;
    const share = Math.min(left, candidate.remainingCapacity);
    if (share > 0) {
      plan.push({
        ngoId: candidate.ngoId,
        ngoName: candidate.ngoName,
        suggestedMeals: share,
        score: candidate.totalScore,
        distanceKm: candidate.distanceKm,
      });
      left -= share;
    }
  }
  return { plan, uncoveredMeals: left };
}

/**
 * Get the next search radius tier above currentRadiusKm, or null if at max.
 */
export function getNextRadiusTier(currentRadiusKm) {
  const next = RADIUS_TIERS_KM.find((r) => r > currentRadiusKm);
  return next ?? null;
}

/**
 * Select which eligible NGOs should receive new offers for a listing right now.
 * Sends offers to enough top-scoring NGOs to cover the remaining quantity (up to 3 at a time)
 * so multiple NGOs can fulfill partially without flooding every NGO simultaneously.
 */
export function selectNgosForOfferDispatch(listing, ngos, allocations, offers, maxBatch = 3) {
  const quantities = getListingQuantities(listing, allocations);
  if (quantities.remainingQty <= 0 || ['unclaimed', 'collected', 'expired'].includes(listing.status)) {
    return { dispatches: [], shouldExpandRadius: false, nextRadiusKm: null };
  }

  const { eligibleCandidates, outsideRadiusCandidates } = evaluateMatchingForListing(
    listing,
    ngos,
    allocations,
    offers
  );

  // Exclude NGOs that already have a pending offer for this listing
  const pendingNgoIds = new Set(
    offers
      .filter((o) => o.listingId === listing.id && o.status === 'pending')
      .map((o) => o.ngoId)
  );

  const freshEligible = eligibleCandidates.filter((c) => !pendingNgoIds.has(c.ngoId));

  if (freshEligible.length === 0) {
    // Only suggest expanding radius if there are no pending offers waiting and candidates exist farther out
    const hasPendingOffers = pendingNgoIds.size > 0;
    const nextRadiusKm = getNextRadiusTier(listing.searchRadiusKm);
    if (!hasPendingOffers && nextRadiusKm && outsideRadiusCandidates.length > 0) {
      return {
        dispatches: [],
        shouldExpandRadius: true,
        nextRadiusKm,
      };
    }
    // Also allow expanding even if there are 0 candidates at all in current radius
    if (!hasPendingOffers && nextRadiusKm) {
      return {
        dispatches: [],
        shouldExpandRadius: true,
        nextRadiusKm,
      };
    }
    return { dispatches: [], shouldExpandRadius: false, nextRadiusKm: null };
  }

  const dispatches = [];
  let targetCoverage = quantities.remainingQty;
  for (const candidate of freshEligible) {
    if (dispatches.length >= maxBatch && targetCoverage <= 0) break;
    if (dispatches.length >= maxBatch) break;
    dispatches.push(candidate);
    targetCoverage -= candidate.recommendedAllocation;
  }

  return {
    dispatches,
    shouldExpandRadius: false,
    nextRadiusKm: null,
  };
}
