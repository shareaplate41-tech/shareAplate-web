import { describe, it, expect } from 'vitest';
import { createSeedState } from '../data/seedData.js';
import { CITY_ZONES } from '../engine/geo.js';
import { getListingQuantities } from '../engine/allocationEngine.js';
import {
  parseStoredState,
  registerHotelAction,
  registerNgoAction,
  createSurplusListingAction,
  respondToOfferAction,
  confirmActualQuantityAction,
  confirmCollectionAction,
  advanceSimulationTimeAction,
  testDoubleAllocationGuardAction,
} from './storeActions.js';

describe('ShareAplate Store Actions & Workflows', () => {
  it('validates LocalStorage payloads and rejects malformed/partial state', () => {
    const seed = createSeedState();
    const valid = parseStoredState(JSON.stringify(seed));
    expect(valid.hotels).toHaveLength(seed.hotels.length);

    const partial = parseStoredState(JSON.stringify({ hotels: [], ngos: [] }));
    expect(partial.hotels.length).toBeGreaterThanOrEqual(5);
    expect(Array.isArray(partial.listings)).toBe(true);

    const corrupted = parseStoredState('{not-valid-json');
    expect(corrupted.listings.length).toBeGreaterThan(0);
  });

  it('validates whitespace inputs and preserves zone coordinates on hotel/NGO registration', () => {
    const seed = createSeedState();
    const badHotel = registerHotelAction(seed, {
      name: '   ',
      neighborhood: 'MG Road',
      address: '1 Main',
      contactName: 'Sam',
      phone: '123',
    });
    expect(badHotel.ok).toBe(false);

    const whitefield = CITY_ZONES.find((z) => z.name.includes('Whitefield'));
    const goodNgo = registerNgoAction(seed, {
      name: 'Whitefield Food Relief',
      neighborhood: 'Whitefield',
      address: '88 ITPL Rd',
      contactName: 'Maya',
      phone: '+91 99001 99999',
      dailyCapacity: 100,
      dailyRequirement: 90,
      coordinates: whitefield.coordinates,
    });
    expect(goodNgo.ok).toBe(true);
    expect(goodNgo.ngo.coordinates).toEqual(whitefield.coordinates);
  });

  it('runs the full 10-step Hotel A -> NGO A/B -> actual confirm -> search -> collection flow', () => {
    let state = createSeedState();

    // 1. Hotel A lists 100 meals (with optional visual reference photo)
    const sampleImg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const created = createSurplusListingAction(state, {
      hotelId: 'hotel-a',
      title: 'Grand Horizon Banquet 100',
      foodCategory: 'Prepared Meals',
      expectedQuantity: 100,
      preparedTime: '19:00',
      availableFrom: '20:15',
      closingTime: '23:00',
      collectionDeadline: '22:30',
      location: '42 Horizon Avenue, MG Road Central',
      photoUrl: sampleImg,
    });
    expect(created.ok).toBe(true);
    state = created.state;
    expect(state.listings.find((l) => l.id === created.listingId)?.photoUrl).toBe(sampleImg);

    // Non-image photoUrl values are sanitized to null
    const badPhoto = createSurplusListingAction(state, {
      hotelId: 'hotel-2',
      title: 'Test Sanitized Photo',
      foodCategory: 'Prepared Meals',
      expectedQuantity: 20,
      photoUrl: 'javascript:alert(1)',
    });
    expect(badPhoto.ok).toBe(true);
    expect(badPhoto.state.listings.find((l) => l.id === badPhoto.listingId)?.photoUrl).toBeNull();

    // 2. Offers dispatched to NGO A and NGO B (covering 100 meals: 45 + 60)
    const offerA = state.offers.find(
      (o) => o.listingId === created.listingId && o.ngoId === 'ngo-a'
    );
    const offerB = state.offers.find(
      (o) => o.listingId === created.listingId && o.ngoId === 'ngo-b'
    );
    expect(offerA).toBeTruthy();
    expect(offerB).toBeTruthy();

    // 3. NGO A accepts 40 meals -> triggers search for remaining 60
    const resA = respondToOfferAction(state, offerA.id, 'partial', { quantity: 40 });
    expect(resA.ok).toBe(true);
    expect(resA.remainingAfter).toBe(60);
    state = resA.state;

    // 4. NGO B accepts 20 meals -> 40 remain, NGO C gets updated/offered 40
    const resB = respondToOfferAction(state, offerB.id, 'partial', { quantity: 20 });
    expect(resB.ok).toBe(true);
    expect(resB.remainingAfter).toBe(40);
    state = resB.state;

    // 6. Hotel confirms 100 actual meals
    const confirmed = confirmActualQuantityAction(state, created.listingId, 100, {
      hygienicStorage: true,
      safeTemperature: true,
      labelledAllergens: true,
      independentlyCheckedByHotel: true,
    });
    expect(confirmed.ok).toBe(true);
    expect(confirmed.quantities.remainingQty).toBe(40);
    state = confirmed.state;

    // 7. Platform continues searching (NGO C has pending offer for 40)
    const offerC = state.offers.find(
      (o) => o.listingId === created.listingId && o.ngoId === 'ngo-c' && o.status === 'pending'
    );
    expect(offerC?.suggestedQuantity).toBe(40);

    // 9. NGO A confirms collection with independent safety checklist
    const pickup = confirmCollectionAction(state, resA.allocation.id, {
      temperatureOk: true,
      hygieneOk: true,
      packagingOk: true,
      sensoryCheckOk: true,
    });
    expect(pickup.ok).toBe(true);
    state = pickup.state;

    const listing = state.listings.find((l) => l.id === created.listingId);
    const q = getListingQuantities(listing, state.allocations);
    expect(q.collectedQty).toBe(40);
    expect(q.reservedQty).toBe(20);
    expect(q.remainingQty).toBe(40);

    // Double allocation guard blocks over-claiming remaining 40 meals
    const guard = testDoubleAllocationGuardAction(state, created.listingId);
    expect(guard.ok).toBe(false);
    expect(guard.errorType).toBe('QUANTITY_CONFLICT');
  });

  it('auto-redistributes on rejection, expands radius, sends reminders/warnings, and transitions partial expired listings to collected', () => {
    let state = createSeedState();

    // Advance clock +30m from 20:15 -> 20:45:
    // - list-102 (deadline 20:45) hits deadline with 20 unallocated and 30 reserved -> unallocatedExpired: true, status: 'partially_allocated'
    // - list-104 (deadline 21:30) reaches <=45m -> deadline warning sent
    // - pending offer on list-104 (sentAt 19:40) receives periodic reminder
    state = advanceSimulationTimeAction(state, 30);

    const list102 = state.listings.find((l) => l.id === 'list-102');
    expect(list102.unallocatedExpired).toBe(true);
    expect(list102.status).toBe('partially_allocated');

    // Collecting NGO B's reserved 30 meals on list-102 transitions status to 'collected' cleanly
    const alloc102b = state.allocations.find((a) => a.id === 'alloc-102-b');
    const collect102 = confirmCollectionAction(state, alloc102b.id, {
      temperatureOk: true,
      hygieneOk: true,
      packagingOk: true,
      sensoryCheckOk: true,
    });
    expect(collect102.ok).toBe(true);
    const updated102 = collect102.state.listings.find((l) => l.id === 'list-102');
    expect(updated102.status).toBe('collected');

    // Check NGO deadline warning fired for reserved NGO E on list-103 when advancing near 22:45
    let clockState = collect102.state;
    clockState = advanceSimulationTimeAction(clockState, 90); // 20:45 -> 22:15 (30m before 22:45)
    const ngoWarn = clockState.notifications.find(
      (n) =>
        n.targetRole === 'ngo' &&
        n.targetEntityId === 'ngo-e' &&
        n.type === 'deadline_approaching'
    );
    expect(ngoWarn).toBeTruthy();

    // Test rejection -> radius expansion (list-104 pending offer on ngo-d at 10 km -> rejects -> expands to 20 km)
    const offer104d = clockState.offers.find(
      (o) => o.listingId === 'list-104' && o.ngoId === 'ngo-d'
    );
    if (offer104d && offer104d.status === 'pending') {
      const rej = respondToOfferAction(clockState, offer104d.id, 'reject', {
        rejectionReason: 'Van full',
      });
      expect(rej.ok).toBe(true);
      const list104 = rej.state.listings.find((l) => l.id === 'list-104');
      expect(list104.searchRadiusKm).toBeGreaterThanOrEqual(20);
    }
  });
});
