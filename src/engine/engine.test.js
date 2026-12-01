import { describe, it, expect } from 'vitest';
import { createSeedState } from '../data/seedData.js';
import {
  evaluateMatchingForListing,
  selectNgosForOfferDispatch,
  getNextRadiusTier,
} from './matchingEngine.js';
import {
  getListingQuantities,
  validateAndReserveAllocation,
  confirmActualListingQuantity,
  confirmPickupCollection,
} from './allocationEngine.js';
import { generateDemandSurplusForecast } from './forecastEngine.js';
import { minutesRemaining } from './geo.js';

describe('FoodBridge AI Coordination Engine', () => {
  it('executes the 10-step partial allocation, actual confirmation, and collection workflow cleanly', () => {
    const seed = createSeedState();
    const hotelA = seed.hotels.find((h) => h.id === 'hotel-a');
    const ngoA = seed.ngos.find((n) => n.id === 'ngo-a');
    const ngoB = seed.ngos.find((n) => n.id === 'ngo-b');

    const listing = {
      id: 'list-test-100',
      hotelId: hotelA.id,
      title: 'Banquet Surplus Rice & Curry',
      foodCategory: 'Prepared Meals',
      expectedQuantity: 100,
      actualQuantity: 100,
      actualConfirmed: false,
      preparedTime: '19:00',
      availableFrom: '20:30',
      closingTime: hotelA.closingTime,
      collectionDeadline: '22:30',
      location: hotelA.address,
      coordinates: hotelA.coordinates,
      searchRadiusKm: 5,
      status: 'searching',
    };

    let allocations = [...seed.allocations];
    let offers = [...seed.offers];

    // Step 2: AI identifies suitable NGOs within 5km
    const dispatch1 = selectNgosForOfferDispatch(listing, seed.ngos, allocations, offers, 3);
    expect(dispatch1.dispatches.length).toBeGreaterThanOrEqual(2);
    expect(dispatch1.shouldExpandRadius).toBe(false);

    // Create offers for NGO A and NGO B
    const offerA = {
      id: 'offer-test-a',
      listingId: listing.id,
      hotelId: hotelA.id,
      ngoId: ngoA.id,
      suggestedQuantity: 45,
      status: 'pending',
    };
    const offerB = {
      id: 'offer-test-b',
      listingId: listing.id,
      hotelId: hotelA.id,
      ngoId: ngoB.id,
      suggestedQuantity: 60,
      status: 'pending',
    };
    offers.push(offerA, offerB);

    // Step 3: NGO A accepts 40 meals
    const resA = validateAndReserveAllocation({
      listing,
      offer: offerA,
      ngo: ngoA,
      requestedQty: 40,
      allocations,
      simTimeStr: '20:20',
    });
    expect(resA.ok).toBe(true);
    expect(resA.remainingAfter).toBe(60);
    allocations.push(resA.allocation);
    offerA.status = resA.offerStatus;

    // Step 4: NGO B accepts 20 meals
    const resB = validateAndReserveAllocation({
      listing,
      offer: offerB,
      ngo: ngoB,
      requestedQty: 20,
      allocations,
      simTimeStr: '20:25',
    });
    expect(resB.ok).toBe(true);
    expect(resB.remainingAfter).toBe(40);
    allocations.push(resB.allocation);
    offerB.status = resB.offerStatus;

    // Step 5: Remaining 40 meals stay available
    const qtyMid = getListingQuantities(listing, allocations);
    expect(qtyMid.reservedQty).toBe(60);
    expect(qtyMid.remainingQty).toBe(40);

    // Prevent collection BEFORE actual quantity confirmation
    const prematurePickup = confirmPickupCollection({
      listing,
      allocation: resA.allocation,
      safetyInspection: {
        temperatureOk: true,
        hygieneOk: true,
        packagingOk: true,
        sensoryCheckOk: true,
      },
      allocations,
      simTimeStr: '20:30',
    });
    expect(prematurePickup.ok).toBe(false);
    expect(prematurePickup.errorType).toBe('ACTUAL_NOT_CONFIRMED');

    // Step 6: Hotel confirms actual available food (100 meals)
    const confirmActual = confirmActualListingQuantity({
      listing,
      actualQuantity: 100,
      safetyChecklist: { hygienicStorage: true, safeTemperature: true },
      allocations,
    });
    expect(confirmActual.ok).toBe(true);
    expect(confirmActual.quantities.remainingQty).toBe(40);
    const updatedListing = confirmActual.updatedListing;

    // Step 7: Continue searching for remaining 40 meals
    const dispatch2 = selectNgosForOfferDispatch(updatedListing, seed.ngos, allocations, offers, 3);
    expect(dispatch2.dispatches.some((d) => d.ngoId === 'ngo-c')).toBe(true);

    // Step 9: NGO A confirms collection after actual confirmation & independent safety check
    const pickupA = confirmPickupCollection({
      listing: updatedListing,
      allocation: resA.allocation,
      safetyInspection: {
        temperatureOk: true,
        hygieneOk: true,
        packagingOk: true,
        sensoryCheckOk: true,
      },
      allocations,
      simTimeStr: '20:45',
    });
    expect(pickupA.ok).toBe(true);
    const qtyAfterPickup = getListingQuantities(updatedListing, pickupA.nextAllocations);
    expect(qtyAfterPickup.collectedQty).toBe(40);
    expect(qtyAfterPickup.reservedQty).toBe(20);
    expect(qtyAfterPickup.remainingQty).toBe(40);
  });

  it('prevents double allocation and exceeding remaining meals', () => {
    const seed = createSeedState();
    const hotelA = seed.hotels[0];
    const ngoC = seed.ngos.find((n) => n.id === 'ngo-c');

    const listing = {
      id: 'list-conflict',
      hotelId: hotelA.id,
      title: 'Test Conflict',
      foodCategory: 'Prepared Meals',
      expectedQuantity: 50,
      actualQuantity: 50,
      actualConfirmed: true,
      coordinates: hotelA.coordinates,
      searchRadiusKm: 5,
      status: 'partially_allocated',
    };

    const existingAlloc = {
      id: 'alloc-existing',
      listingId: 'list-conflict',
      ngoId: 'ngo-b',
      quantity: 35,
      status: 'accepted',
    };

    const offerC = {
      id: 'offer-c',
      listingId: 'list-conflict',
      ngoId: ngoC.id,
      status: 'pending',
    };

    // Only 15 meals remain; attempting to reserve 30 must be blocked
    const conflictAttempt = validateAndReserveAllocation({
      listing,
      offer: offerC,
      ngo: ngoC,
      requestedQty: 30,
      allocations: [existingAlloc],
      simTimeStr: '20:30',
    });
    expect(conflictAttempt.ok).toBe(false);
    expect(conflictAttempt.errorType).toBe('QUANTITY_CONFLICT');
    expect(conflictAttempt.availableQty).toBe(15);

    // Re-using an already accepted offer must be blocked
    const duplicateOfferAttempt = validateAndReserveAllocation({
      listing,
      offer: { ...offerC, status: 'accepted' },
      ngo: ngoC,
      requestedQty: 10,
      allocations: [existingAlloc],
      simTimeStr: '20:31',
    });
    expect(duplicateOfferAttempt.ok).toBe(false);
    expect(duplicateOfferAttempt.errorType).toBe('CONCURRENT_CLAIM_CONFLICT');
  });

  it('expands search radius when nearby NGOs reject or are unavailable', () => {
    const seed = createSeedState();
    const hotelA = seed.hotels.find((h) => h.id === 'hotel-a');
    const listing = {
      id: 'list-radius',
      hotelId: hotelA.id,
      title: 'Late Night Surplus',
      foodCategory: 'Prepared Meals',
      expectedQuantity: 60,
      actualQuantity: 60,
      actualConfirmed: false,
      coordinates: hotelA.coordinates,
      searchRadiusKm: 5,
      status: 'searching',
    };

    // Simulate all NGOs within 5km rejecting
    const evalWithin5 = evaluateMatchingForListing(listing, seed.ngos, seed.allocations, []);
    const rejectedOffers = evalWithin5.eligibleCandidates.map((c, idx) => ({
      id: `rej-${idx}`,
      listingId: listing.id,
      ngoId: c.ngoId,
      status: 'rejected',
    }));

    const dispatchAfterRejects = selectNgosForOfferDispatch(
      listing,
      seed.ngos,
      seed.allocations,
      rejectedOffers
    );
    expect(dispatchAfterRejects.shouldExpandRadius).toBe(true);
    expect(dispatchAfterRejects.nextRadiusKm).toBe(10);
    expect(getNextRadiusTier(10)).toBe(20);
  });

  it('reconciles reservations if actual confirmed quantity is lower than expected and labels forecasts as estimates', () => {
    const seed = createSeedState();
    const listing = {
      id: 'list-shortfall',
      hotelId: 'hotel-a',
      title: 'Buffet Shortfall Test',
      foodCategory: 'Prepared Meals',
      expectedQuantity: 100,
      actualQuantity: 100,
      actualConfirmed: false,
      coordinates: seed.hotels[0].coordinates,
      searchRadiusKm: 5,
      status: 'partially_allocated',
    };

    const allocations = [
      { id: 'a1', listingId: 'list-shortfall', ngoId: 'ngo-a', quantity: 40, status: 'accepted' },
      { id: 'a2', listingId: 'list-shortfall', ngoId: 'ngo-b', quantity: 40, status: 'accepted' },
    ];

    // Hotel confirms only 65 actual meals (down from 80 reserved)
    const res = confirmActualListingQuantity({
      listing,
      actualQuantity: 65,
      safetyChecklist: { hygienicStorage: true },
      allocations,
    });
    expect(res.ok).toBe(true);
    expect(res.hadShortfall).toBe(true);
    expect(res.affectedNgos).toEqual([
      { ngoId: 'ngo-b', previousQty: 40, adjustedQty: 25 },
    ]);
    expect(res.quantities.reservedQty).toBe(65);
    expect(res.quantities.remainingQty).toBe(0);

    const forecast = generateDemandSurplusForecast(seed.hotels, seed.ngos);
    expect(forecast.disclaimer).toContain('ESTIMATE ONLY');
    expect(forecast.weeklyForecast).toHaveLength(7);
  });

  it('enforces NGO capacity limits, independent safety checklist, and cross-midnight deadlines', () => {
    const seed = createSeedState();
    const hotelA = seed.hotels[0];
    const ngoA = seed.ngos.find((n) => n.id === 'ngo-a'); // dailyCapacity 120, 75 already collected in seed -> 45 remaining

    const listing = {
      id: 'list-cap-test',
      hotelId: hotelA.id,
      title: 'Capacity & Safety Test',
      foodCategory: 'Prepared Meals',
      expectedQuantity: 100,
      actualQuantity: 100,
      actualConfirmed: true,
      coordinates: hotelA.coordinates,
      searchRadiusKm: 5,
      status: 'searching',
    };

    const offer = {
      id: 'offer-cap-test',
      listingId: listing.id,
      ngoId: ngoA.id,
      status: 'pending',
    };

    const overCap = validateAndReserveAllocation({
      listing,
      offer,
      ngo: ngoA,
      requestedQty: 60,
      allocations: seed.allocations,
      simTimeStr: '20:30',
    });
    expect(overCap.ok).toBe(false);
    expect(overCap.errorType).toBe('CAPACITY_EXCEEDED');
    expect(overCap.remainingCapacity).toBe(45);

    const missingSafety = confirmPickupCollection({
      listing,
      allocation: { id: 'a-safe', listingId: listing.id, ngoId: ngoA.id, quantity: 30, status: 'accepted' },
      safetyInspection: { temperatureOk: true, hygieneOk: false, packagingOk: true, sensoryCheckOk: true },
      allocations: seed.allocations,
      simTimeStr: '20:45',
    });
    expect(missingSafety.ok).toBe(false);
    expect(missingSafety.errorType).toBe('SAFETY_CHECK_REQUIRED');

    // Cross-midnight deadline handling
    expect(minutesRemaining(23 * 60 + 45, '01:00')).toBe(75);
    expect(minutesRemaining(15, '22:30')).toBe(-105);
  });
});
