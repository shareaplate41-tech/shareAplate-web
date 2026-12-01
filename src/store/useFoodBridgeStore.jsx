import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { createSeedState } from '../data/seedData.js';
import {
  minutesToTimeString,
  minutesRemaining,
  timeStringToMinutes,
  RADIUS_TIERS_KM,
} from '../engine/geo.js';
import {
  selectNgosForOfferDispatch,
  getNextRadiusTier,
} from '../engine/matchingEngine.js';
import {
  getListingQuantities,
  validateAndReserveAllocation,
  confirmActualListingQuantity,
  confirmPickupCollection,
} from '../engine/allocationEngine.js';
import { createNotification } from '../engine/notificationEngine.js';

const STORAGE_KEY = 'shareaplate_state_v1';
const LEGACY_STORAGE_KEY = 'foodbridge_ai_state_v1';

const FoodBridgeContext = createContext(null);

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.hotels) && Array.isArray(parsed.ngos)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seed data if storage is unavailable or corrupted
  }
  return createSeedState();
}

export function FoodBridgeProvider({ children }) {
  const [state, setState] = useState(loadInitialState);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const applyState = useCallback((nextState) => {
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const simTimeStr = minutesToTimeString(state.simMinutes);

  const resetToSeed = useCallback(() => {
    const fresh = createSeedState();
    applyState(fresh);
    return fresh;
  }, [applyState]);

  /**
   * Dispatch offers for a listing inside a pure state updater, expanding radius if needed.
   */
  const dispatchOffersForListingInState = (draft, listingId, customTimeStr) => {
    const listing = draft.listings.find((l) => l.id === listingId);
    if (!listing || ['unclaimed', 'collected'].includes(listing.status)) return;

    const q = getListingQuantities(listing, draft.allocations);
    if (q.remainingQty <= 0) return;

    let currentListing = listing;
    let plan = selectNgosForOfferDispatch(
      currentListing,
      draft.ngos,
      draft.allocations,
      draft.offers,
      3
    );

    // Auto-expand radius if no eligible NGOs in current tier and no pending offers
    while (plan.shouldExpandRadius && plan.nextRadiusKm) {
      const prevRadius = currentListing.searchRadiusKm;
      currentListing = { ...currentListing, searchRadiusKm: plan.nextRadiusKm };
      draft.listings = draft.listings.map((l) =>
        l.id === listingId ? currentListing : l
      );

      draft.engineLogs.unshift({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: customTimeStr,
        event: 'RADIUS_EXPANDED',
        detail: `No available NGOs within ${prevRadius} km for "${currentListing.title}". Expanded search radius to ${plan.nextRadiusKm} km.`,
      });

      draft.notifications.unshift(
        createNotification({
          targetRole: 'hotel',
          targetEntityId: currentListing.hotelId,
          type: 'radius_expanded',
          severity: 'info',
          title: `Search Radius Expanded to ${plan.nextRadiusKm} km`,
          message: `Nearby NGOs within ${prevRadius} km could not take the remaining ${q.remainingQty} meals for "${currentListing.title}". Searching up to ${plan.nextRadiusKm} km.`,
          listingId,
          timestamp: customTimeStr,
        })
      );

      plan = selectNgosForOfferDispatch(
        currentListing,
        draft.ngos,
        draft.allocations,
        draft.offers,
        3
      );
    }

    if (plan.dispatches.length > 0) {
      const hotel = draft.hotels.find((h) => h.id === currentListing.hotelId);
      const newOffers = plan.dispatches.map((cand) => ({
        id: `offer-${Date.now()}-${cand.ngoId}-${Math.random().toString(36).slice(2, 5)}`,
        listingId: currentListing.id,
        hotelId: currentListing.hotelId,
        ngoId: cand.ngoId,
        suggestedQuantity: cand.recommendedAllocation,
        distanceKm: cand.distanceKm,
        matchScore: cand.totalScore,
        status: 'pending',
        sentAt: customTimeStr,
        lastReminderAt: null,
        reminderCount: 0,
        matchReasons: cand.reasons,
      }));

      draft.offers = [...newOffers, ...draft.offers];

      newOffers.forEach((off) => {
        const ngo = draft.ngos.find((n) => n.id === off.ngoId);
        draft.notifications.unshift(
          createNotification({
            targetRole: 'ngo',
            targetEntityId: off.ngoId,
            type: 'offer',
            severity: 'info',
            title: `New Donation Offer: ${off.suggestedQuantity} ${currentListing.foodCategory}`,
            message: `${hotel?.name || 'Donor'} listed "${currentListing.title}" (${off.distanceKm} km away, match score ${off.matchScore}/100). Pickup deadline: ${currentListing.collectionDeadline}.`,
            listingId: currentListing.id,
            timestamp: customTimeStr,
          })
        );
        draft.engineLogs.unshift({
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: customTimeStr,
          event: 'MATCH_DISPATCH',
          detail: `Offered ${off.suggestedQuantity} meals from "${currentListing.title}" to ${ngo?.name} (Score ${off.matchScore}/100, ${off.distanceKm} km).`,
        });
      });
    }
  };

  const registerHotel = useCallback((hotelInput) => {
    const prev = stateRef.current;
    const newHotel = {
      id: `hotel-${Date.now()}`,
      name: hotelInput.name.trim(),
      neighborhood: hotelInput.neighborhood.trim(),
      address: hotelInput.address.trim(),
      contactName: hotelInput.contactName.trim(),
      phone: hotelInput.phone.trim(),
      closingTime: hotelInput.closingTime || '22:30',
      typicalDailySurplus: Number(hotelInput.typicalDailySurplus) || 60,
      primaryCategories: hotelInput.primaryCategories?.length
        ? hotelInput.primaryCategories
        : ['Prepared Meals'],
      coordinates: hotelInput.coordinates || { lat: 12.9716, lng: 77.5946 },
    };
    applyState({
      ...prev,
      hotels: [...prev.hotels, newHotel],
    });
    return newHotel;
  }, [applyState]);

  const updateHotelProfile = useCallback((hotelId, patch) => {
    const prev = stateRef.current;
    applyState({
      ...prev,
      hotels: prev.hotels.map((h) => (h.id === hotelId ? { ...h, ...patch } : h)),
    });
  }, [applyState]);

  const registerNgo = useCallback((ngoInput) => {
    const prev = stateRef.current;
    const newNgo = {
      id: `ngo-${Date.now()}`,
      name: ngoInput.name.trim(),
      neighborhood: ngoInput.neighborhood.trim(),
      address: ngoInput.address.trim(),
      contactName: ngoInput.contactName.trim(),
      phone: ngoInput.phone.trim(),
      dailyCapacity: Number(ngoInput.dailyCapacity) || 80,
      dailyRequirement: Number(ngoInput.dailyRequirement) || 70,
      foodPreferences: ngoInput.foodPreferences?.length
        ? ngoInput.foodPreferences
        : ['Prepared Meals'],
      coordinates: ngoInput.coordinates || { lat: 12.974, lng: 77.599 },
    };
    applyState({
      ...prev,
      ngos: [...prev.ngos, newNgo],
    });
    return newNgo;
  }, [applyState]);

  const updateNgoProfile = useCallback((ngoId, patch) => {
    const prev = stateRef.current;
    applyState({
      ...prev,
      ngos: prev.ngos.map((n) => (n.id === ngoId ? { ...n, ...patch } : n)),
    });
  }, [applyState]);

  const createSurplusListing = useCallback((listingInput) => {
    const prev = stateRef.current;
    const timeStr = minutesToTimeString(prev.simMinutes);
    const hotel = prev.hotels.find((h) => h.id === listingInput.hotelId);
    const expectedQty = Number(listingInput.expectedQuantity);
    const newListing = {
      id: `list-${Date.now()}`,
      hotelId: listingInput.hotelId,
      title: listingInput.title.trim(),
      foodCategory: listingInput.foodCategory,
      expectedQuantity: expectedQty,
      actualQuantity: expectedQty,
      actualConfirmed: false,
      preparedTime: listingInput.preparedTime || timeStr,
      availableFrom: listingInput.availableFrom || timeStr,
      closingTime: listingInput.closingTime || hotel?.closingTime || '23:00',
      collectionDeadline: listingInput.collectionDeadline || '22:30',
      location: listingInput.location || hotel?.address || '',
      coordinates: hotel?.coordinates || { lat: 12.9716, lng: 77.5946 },
      searchRadiusKm: RADIUS_TIERS_KM[0],
      status: 'searching',
      createdAt: timeStr,
      notes: listingInput.notes || '',
      deadlineWarningSent: false,
      safetyChecklist: listingInput.safetyChecklist || {
        hygienicStorage: true,
        safeTemperature: true,
        labelledAllergens: true,
        independentlyCheckedByHotel: true,
      },
    };

    const draft = {
      ...prev,
      listings: [newListing, ...prev.listings],
      offers: [...prev.offers],
      allocations: [...prev.allocations],
      notifications: [...prev.notifications],
      engineLogs: [...prev.engineLogs],
    };

    draft.engineLogs.unshift({
      id: `log-${Date.now()}`,
      timestamp: timeStr,
      event: 'LISTING_CREATED',
      detail: `${hotel?.name || 'Hotel'} listed ${expectedQty} expected meals ("${newListing.title}", deadline ${newListing.collectionDeadline}).`,
    });

    dispatchOffersForListingInState(draft, newListing.id, timeStr);
    applyState(draft);
    return newListing.id;
  }, [applyState]);

  const respondToOffer = useCallback((offerId, action, options = {}) => {
    const prev = stateRef.current;
    const timeStr = minutesToTimeString(prev.simMinutes);
    const offer = prev.offers.find((o) => o.id === offerId);
    if (!offer) {
      return { ok: false, message: 'Offer not found.' };
    }
    const listing = prev.listings.find((l) => l.id === offer.listingId);
    const ngo = prev.ngos.find((n) => n.id === offer.ngoId);
    const hotel = prev.hotels.find((h) => h.id === offer.hotelId);
    if (!listing || !ngo) {
      return { ok: false, message: 'Associated listing or NGO missing.' };
    }

    const draft = {
      ...prev,
      listings: [...prev.listings],
      offers: [...prev.offers],
      allocations: [...prev.allocations],
      notifications: [...prev.notifications],
      engineLogs: [...prev.engineLogs],
    };

    if (action === 'reject') {
      if (offer.status !== 'pending') {
        return { ok: false, message: `Offer is already ${offer.status}.` };
      }
      const reason = options.rejectionReason || 'Capacity or transport unavailable';
      draft.offers = draft.offers.map((o) =>
        o.id === offerId ? { ...o, status: 'rejected', rejectionReason: reason } : o
      );

      draft.notifications.unshift(
        createNotification({
          targetRole: 'hotel',
          targetEntityId: listing.hotelId,
          type: 'rejection',
          severity: 'warning',
          title: `Offer Declined by ${ngo.name}`,
          message: `${ngo.name} declined "${listing.title}" (${reason}). Engine is automatically searching for another NGO.`,
          listingId: listing.id,
          timestamp: timeStr,
        })
      );

      draft.engineLogs.unshift({
        id: `log-${Date.now()}`,
        timestamp: timeStr,
        event: 'OFFER_REJECTED',
        detail: `${ngo.name} declined offer for "${listing.title}" (${reason}). Triggering automatic redistribution.`,
      });

      dispatchOffersForListingInState(draft, listing.id, timeStr);
      applyState(draft);
      return { ok: true, message: 'Offer declined. Redistribution started automatically.' };
    }

    // Accept or Partial Accept
    const quantities = getListingQuantities(listing, prev.allocations);
    const requestedQty =
      action === 'accept'
        ? Math.min(offer.suggestedQuantity, quantities.remainingQty)
        : Number(options.quantity);

    const res = validateAndReserveAllocation({
      listing,
      offer,
      ngo,
      requestedQty,
      allocations: prev.allocations,
      simTimeStr: timeStr,
    });

    if (!res.ok) {
      draft.engineLogs.unshift({
        id: `log-${Date.now()}`,
        timestamp: timeStr,
        event: res.errorType || 'CONFLICT_BLOCKED',
        detail: `${ngo.name} attempt on "${listing.title}" blocked: ${res.message}`,
      });
      draft.notifications.unshift(
        createNotification({
          targetRole: 'ngo',
          targetEntityId: ngo.id,
          type: 'conflict',
          severity: 'danger',
          title: 'Allocation Conflict Prevented',
          message: res.message,
          listingId: listing.id,
          timestamp: timeStr,
        })
      );
      applyState(draft);
      return res;
    }

    draft.allocations.unshift(res.allocation);
    draft.offers = draft.offers.map((o) =>
      o.id === offerId ? { ...o, status: res.offerStatus } : o
    );

    // Update any other pending offers on this listing if remainingQty dropped
    if (res.remainingAfter === 0) {
      draft.offers = draft.offers.map((o) =>
        o.listingId === listing.id && o.status === 'pending'
          ? { ...o, status: 'superseded', rejectionReason: 'Remaining meals allocated to other NGOs' }
          : o
      );
    } else {
      draft.offers = draft.offers.map((o) =>
        o.listingId === listing.id && o.status === 'pending' && o.suggestedQuantity > res.remainingAfter
          ? { ...o, suggestedQuantity: res.remainingAfter }
          : o
      );
    }

    draft.listings = draft.listings.map((l) =>
      l.id === listing.id ? { ...l, status: res.nextListingStatus } : l
    );

    draft.notifications.unshift(
      createNotification({
        targetRole: 'hotel',
        targetEntityId: listing.hotelId,
        type: res.isPartial ? 'partial' : 'acceptance',
        severity: 'success',
        title: `${ngo.name} Accepted ${res.allocation.quantity} Meals`,
        message:
          res.remainingAfter > 0
            ? `${ngo.name} reserved ${res.allocation.quantity} meals for "${listing.title}". ${res.remainingAfter} meals remain available — continuing search.${!listing.actualConfirmed ? ' Please confirm actual available quantity before pickup.' : ''}`
            : `${ngo.name} reserved the remaining ${res.allocation.quantity} meals for "${listing.title}".${!listing.actualConfirmed ? ' Please confirm actual available quantity before pickup.' : ''}`,
        listingId: listing.id,
        timestamp: timeStr,
      })
    );

    draft.engineLogs.unshift({
      id: `log-${Date.now()}`,
      timestamp: timeStr,
      event: res.isPartial ? 'PARTIAL_ALLOCATED' : 'ALLOCATED',
      detail: `${ngo.name} reserved ${res.allocation.quantity} meals of "${listing.title}" (${hotel?.name}). Remaining: ${res.remainingAfter} meals.`,
    });

    // Continue searching if meals remain!
    if (res.remainingAfter > 0) {
      dispatchOffersForListingInState(draft, listing.id, timeStr);
    }

    applyState(draft);
    return {
      ok: true,
      allocation: res.allocation,
      remainingAfter: res.remainingAfter,
      message: `Reserved ${res.allocation.quantity} meals!`,
    };
  }, [applyState]);

  const confirmActualQuantity = useCallback((listingId, actualQuantity, safetyChecklist) => {
    const prev = stateRef.current;
    const timeStr = minutesToTimeString(prev.simMinutes);
    const listing = prev.listings.find((l) => l.id === listingId);
    if (!listing) return { ok: false, message: 'Listing not found.' };

    const res = confirmActualListingQuantity({
      listing,
      actualQuantity,
      safetyChecklist,
      allocations: prev.allocations,
    });

    if (!res.ok) {
      return res;
    }

    const draft = {
      ...prev,
      listings: prev.listings.map((l) =>
        l.id === listingId ? res.updatedListing : l
      ),
      offers: [...prev.offers],
      allocations: res.adjustedAllocations,
      notifications: [...prev.notifications],
      engineLogs: [...prev.engineLogs],
    };

    const hotel = draft.hotels.find((h) => h.id === listing.hotelId);
    // Notify reserved NGOs that actual quantity is confirmed (ready for pickup)
    const activeAllocs = draft.allocations.filter(
      (a) => a.listingId === listingId && a.status === 'accepted'
    );
    activeAllocs.forEach((alloc) => {
      draft.notifications.unshift(
        createNotification({
          targetRole: 'ngo',
          targetEntityId: alloc.ngoId,
          type: 'actual_confirmed',
          severity: 'success',
          title: `Actual Quantity Confirmed: Ready for Pickup`,
          message: `${hotel?.name} confirmed ${res.quantities.actualQty} actual meals available for "${listing.title}". Your ${alloc.quantity}-meal reservation is cleared for collection before ${listing.collectionDeadline}.`,
          listingId,
          timestamp: timeStr,
        })
      );
    });

    if (res.hadShortfall) {
      res.affectedNgos.forEach((aff) => {
        draft.notifications.unshift(
          createNotification({
            targetRole: 'ngo',
            targetEntityId: aff.ngoId,
            type: 'conflict',
            severity: 'warning',
            title: 'Reservation Adjusted Due to Lower Actual Surplus',
            message: `${hotel?.name} confirmed ${res.quantities.actualQty} actual meals (down from ${listing.expectedQuantity} expected). Your reservation was adjusted from ${aff.previousQty} to ${aff.adjustedQty} meals.`,
            listingId,
            timestamp: timeStr,
          })
        );
      });
    }

    draft.engineLogs.unshift({
      id: `log-${Date.now()}`,
      timestamp: timeStr,
      event: 'ACTUAL_CONFIRMED',
      detail: `${hotel?.name} confirmed ${res.quantities.actualQty} actual meals for "${listing.title}". Reserved: ${res.quantities.reservedQty}, Remaining: ${res.quantities.remainingQty}.`,
    });

    // Continue searching if remainingQty > 0
    if (res.quantities.remainingQty > 0) {
      dispatchOffersForListingInState(draft, listingId, timeStr);
    }

    applyState(draft);
    return { ok: true, quantities: res.quantities, hadShortfall: res.hadShortfall };
  }, [applyState]);

  const confirmCollection = useCallback((allocationId, safetyInspection) => {
    const prev = stateRef.current;
    const timeStr = minutesToTimeString(prev.simMinutes);
    const allocation = prev.allocations.find((a) => a.id === allocationId);
    if (!allocation) return { ok: false, message: 'Allocation not found.' };
    const listing = prev.listings.find((l) => l.id === allocation.listingId);
    const ngo = prev.ngos.find((n) => n.id === allocation.ngoId);
    if (!listing || !ngo) return { ok: false, message: 'Listing or NGO not found.' };

    const res = confirmPickupCollection({
      listing,
      allocation,
      safetyInspection,
      allocations: prev.allocations,
      simTimeStr: timeStr,
    });

    if (!res.ok) {
      return res;
    }

    const nextListings = prev.listings.map((l) =>
      l.id === listing.id ? { ...l, status: res.nextListingStatus } : l
    );
    const nextOffers = prev.offers.map((o) =>
      o.id === allocation.offerId ? { ...o, status: 'collected' } : o
    );

    const notif = createNotification({
      targetRole: 'hotel',
      targetEntityId: listing.hotelId,
      type: 'collected',
      severity: 'success',
      title: `Collection Confirmed: ${allocation.quantity} Meals`,
      message: `${ngo.name} collected ${allocation.quantity} meals from "${listing.title}" and completed independent food safety inspection.`,
      listingId: listing.id,
      timestamp: timeStr,
    });

    const logEntry = {
      id: `log-${Date.now()}`,
      timestamp: timeStr,
      event: 'COLLECTION_CONFIRMED',
      detail: `${ngo.name} collected ${allocation.quantity} meals of "${listing.title}". Listing status: ${res.nextListingStatus}.`,
    };

    applyState({
      ...prev,
      listings: nextListings,
      offers: nextOffers,
      allocations: res.nextAllocations,
      notifications: [notif, ...prev.notifications],
      engineLogs: [logEntry, ...prev.engineLogs],
    });
    return { ok: true, message: 'Collection confirmed!' };
  }, [applyState]);

  const expandRadiusManually = useCallback((listingId) => {
    const prev = stateRef.current;
    const timeStr = minutesToTimeString(prev.simMinutes);
    const listing = prev.listings.find((l) => l.id === listingId);
    if (!listing) return { ok: false, message: 'Listing not found.' };
    const nextRadius = getNextRadiusTier(listing.searchRadiusKm);
    if (!nextRadius) {
      return { ok: false, message: `Already at maximum search radius (${listing.searchRadiusKm} km).` };
    }

    const draft = {
      ...prev,
      listings: prev.listings.map((l) =>
        l.id === listingId ? { ...l, searchRadiusKm: nextRadius } : l
      ),
      offers: [...prev.offers],
      allocations: [...prev.allocations],
      notifications: [...prev.notifications],
      engineLogs: [...prev.engineLogs],
    };

    draft.engineLogs.unshift({
      id: `log-${Date.now()}`,
      timestamp: timeStr,
      event: 'RADIUS_EXPANDED',
      detail: `Search radius for "${listing.title}" expanded ${listing.searchRadiusKm} km -> ${nextRadius} km.`,
    });

    draft.notifications.unshift(
      createNotification({
        targetRole: 'hotel',
        targetEntityId: listing.hotelId,
        type: 'radius_expanded',
        severity: 'info',
        title: `Search Radius Expanded to ${nextRadius} km`,
        message: `Scanning wider area (${nextRadius} km) for "${listing.title}".`,
        listingId,
        timestamp: timeStr,
      })
    );

    dispatchOffersForListingInState(draft, listingId, timeStr);
    applyState(draft);
    return { ok: true, nextRadius };
  }, [applyState]);

  /**
   * Advance simulation clock and run periodic reminders, approaching-deadline alerts,
   * automatic redistribution, and unclaimed deadline closure.
   */
  const advanceSimulationTime = useCallback((deltaMinutes = 15) => {
    const prev = stateRef.current;
    const nextSimMinutes = (prev.simMinutes + deltaMinutes) % 1440;
    const timeStr = minutesToTimeString(nextSimMinutes);

    const draft = {
      ...prev,
      simMinutes: nextSimMinutes,
      listings: [...prev.listings],
      offers: [...prev.offers],
      allocations: [...prev.allocations],
      notifications: [...prev.notifications],
      engineLogs: [...prev.engineLogs],
    };

    // 1. Check active listings for deadline approaching or expired/unclaimed
    draft.listings = draft.listings.map((listing) => {
      if (['collected', 'unclaimed'].includes(listing.status)) return listing;

      const minsLeft = minutesRemaining(nextSimMinutes, listing.collectionDeadline);
      const q = getListingQuantities(listing, draft.allocations);
      const hotel = draft.hotels.find((h) => h.id === listing.hotelId);

      if (minsLeft <= 0) {
        // Deadline passed: expire any remaining pending offers for this listing
        draft.offers = draft.offers.map((o) =>
          o.listingId === listing.id && o.status === 'pending'
            ? { ...o, status: 'expired' }
            : o
        );

        if (q.remainingQty > 0) {
          draft.notifications.unshift(
            createNotification({
              targetRole: 'hotel',
              targetEntityId: listing.hotelId,
              type: 'unclaimed',
              severity: 'danger',
              title: `Deadline Reached: ${q.remainingQty} Meals Marked Unclaimed`,
              message: `Collection deadline (${listing.collectionDeadline}) passed for "${listing.title}". ${q.remainingQty} unallocated meals were marked unclaimed.`,
              listingId: listing.id,
              timestamp: timeStr,
            })
          );
          draft.engineLogs.unshift({
            id: `log-${Date.now()}-${listing.id}`,
            timestamp: timeStr,
            event: 'DEADLINE_UNCLAIMED',
            detail: `"${listing.title}" (${hotel?.name}) passed ${listing.collectionDeadline} deadline with ${q.remainingQty} unallocated meals -> marked unclaimed.`,
          });
          return { ...listing, status: 'unclaimed' };
        }
        return listing;
      }

      // Notify hotel & NGOs if deadline <= 45 mins away and not yet warned
      if (minsLeft <= 45 && !listing.deadlineWarningSent) {
        draft.notifications.unshift(
          createNotification({
            targetRole: 'hotel',
            targetEntityId: listing.hotelId,
            type: 'deadline_approaching',
            severity: 'warning',
            title: `Collection Deadline in ${minsLeft} Mins`,
            message: `"${listing.title}" deadline is ${listing.collectionDeadline}. ${q.remainingQty} meals still unreserved.${!listing.actualConfirmed ? ' Confirm actual quantity now!' : ''}`,
            listingId: listing.id,
            timestamp: timeStr,
          })
        );
        draft.engineLogs.unshift({
          id: `log-${Date.now()}-warn-${listing.id}`,
          timestamp: timeStr,
          event: 'DEADLINE_APPROACHING',
          detail: `Notified ${hotel?.name} that "${listing.title}" collection deadline is in ${minsLeft} mins (${listing.collectionDeadline}).`,
        });
        return { ...listing, deadlineWarningSent: true };
      }

      return listing;
    });

    // 2. Send periodic reminders for pending offers with no response >= 15 mins
    draft.offers = draft.offers.map((offer) => {
      if (offer.status !== 'pending') return offer;
      const lastRef = offer.lastReminderAt || offer.sentAt;
      const elapsed =
        (timeStringToMinutes(timeStr) - timeStringToMinutes(lastRef) + 1440) % 1440;
      if (elapsed >= 15 && offer.reminderCount < 3) {
        const listing = draft.listings.find((l) => l.id === offer.listingId);
        const ngo = draft.ngos.find((n) => n.id === offer.ngoId);
        if (listing && ngo && listing.status !== 'unclaimed') {
          const minsLeft = minutesRemaining(nextSimMinutes, listing.collectionDeadline);
          draft.notifications.unshift(
            createNotification({
              targetRole: 'ngo',
              targetEntityId: ngo.id,
              type: 'reminder',
              severity: 'warning',
              title: `Periodic Reminder: Pending Offer (${offer.suggestedQuantity} Meals)`,
              message: `Please respond to "${listing.title}" (${offer.distanceKm} km away). Collection deadline: ${listing.collectionDeadline} (${Math.max(0, minsLeft)} mins remaining).`,
              listingId: listing.id,
              timestamp: timeStr,
            })
          );
          draft.engineLogs.unshift({
            id: `log-${Date.now()}-rem-${offer.id}`,
            timestamp: timeStr,
            event: 'REMINDER_SENT',
            detail: `Sent reminder #${offer.reminderCount + 1} to ${ngo.name} for "${listing.title}".`,
          });
          return {
            ...offer,
            lastReminderAt: timeStr,
            reminderCount: offer.reminderCount + 1,
          };
        }
      }
      return offer;
    });

    // 3. Auto-redistribute / expand radius for any active listing with remainingQty > 0 and 0 pending offers
    draft.listings.forEach((listing) => {
      if (['collected', 'unclaimed', 'fully_allocated'].includes(listing.status)) return;
      const q = getListingQuantities(listing, draft.allocations);
      const hasPending = draft.offers.some(
        (o) => o.listingId === listing.id && o.status === 'pending'
      );
      if (q.remainingQty > 0 && !hasPending) {
        dispatchOffersForListingInState(draft, listing.id, timeStr);
      }
    });

    applyState(draft);
  }, [applyState]);

  /**
   * Explicit conflict test helper: demonstrates double-allocation prevention.
   */
  const testDoubleAllocationGuard = useCallback((listingId) => {
    const prev = stateRef.current;
    const timeStr = minutesToTimeString(prev.simMinutes);
    const listing = prev.listings.find((l) => l.id === listingId);
    if (!listing) {
      return { ok: false, message: 'No listing found to test.' };
    }
    const quantities = getListingQuantities(listing, prev.allocations);
    const fakeAttemptQty = quantities.remainingQty + 25;
    const testNgo = prev.ngos[0];
    const testOffer =
      prev.offers.find((o) => o.listingId === listingId && o.status === 'pending') ||
      { id: 'sim-offer', status: 'pending' };

    const check = validateAndReserveAllocation({
      listing,
      offer: testOffer,
      ngo: testNgo,
      requestedQty: fakeAttemptQty,
      allocations: prev.allocations,
      simTimeStr: timeStr,
    });

    if (!check.ok) {
      const logEntry = {
        id: `log-${Date.now()}`,
        timestamp: timeStr,
        event: 'DOUBLE_ALLOCATION_PREVENTED',
        detail: `Conflict test on "${listing.title}": ${check.message}`,
      };
      const notif = createNotification({
        targetRole: 'admin',
        type: 'conflict',
        severity: 'danger',
        title: 'Double-Allocation Guard Triggered',
        message: check.message,
        listingId,
        timestamp: timeStr,
      });
      applyState({
        ...prev,
        engineLogs: [logEntry, ...prev.engineLogs],
        notifications: [notif, ...prev.notifications],
      });
    }
    return check;
  }, [applyState]);

  const markNotificationRead = useCallback((notifId) => {
    const prev = stateRef.current;
    applyState({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notifId ? { ...n, read: true } : n
      ),
    });
  }, [applyState]);

  const markAllNotificationsRead = useCallback((role, entityId = null) => {
    const prev = stateRef.current;
    applyState({
      ...prev,
      notifications: prev.notifications.map((n) => {
        if (role === 'admin' || n.targetRole === 'all') return { ...n, read: true };
        if (n.targetRole === role && (!entityId || !n.targetEntityId || n.targetEntityId === entityId)) {
          return { ...n, read: true };
        }
        return n;
      }),
    });
  }, [applyState]);

  const value = {
    state,
    simTimeStr,
    resetToSeed,
    registerHotel,
    updateHotelProfile,
    registerNgo,
    updateNgoProfile,
    createSurplusListing,
    respondToOffer,
    confirmActualQuantity,
    confirmCollection,
    expandRadiusManually,
    advanceSimulationTime,
    testDoubleAllocationGuard,
    markNotificationRead,
    markAllNotificationsRead,
  };

  return (
    <FoodBridgeContext.Provider value={value}>
      {children}
    </FoodBridgeContext.Provider>
  );
}

export function useFoodBridgeStore() {
  const ctx = useContext(FoodBridgeContext);
  if (!ctx) throw new Error('useFoodBridgeStore must be used inside FoodBridgeProvider');
  return ctx;
}
