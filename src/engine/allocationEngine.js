/**
 * Allocation & Quantity Integrity Engine
 * Enforces double-allocation prevention, partial fulfillment,
 * actual quantity confirmation before pickup, and collection verification.
 */

export function getListingQuantities(listing, allocations) {
  const listingAllocs = allocations.filter((a) => a.listingId === listing.id);
  const reservedQty = listingAllocs
    .filter((a) => a.status === 'accepted')
    .reduce((sum, a) => sum + a.quantity, 0);
  const collectedQty = listingAllocs
    .filter((a) => a.status === 'collected')
    .reduce((sum, a) => sum + a.quantity, 0);

  const baseAvailable = listing.actualConfirmed
    ? listing.actualQuantity
    : listing.expectedQuantity;

  const totalCommitted = reservedQty + collectedQty;
  const remainingQty = Math.max(0, baseAvailable - totalCommitted);
  const shortfallQty = Math.max(0, totalCommitted - baseAvailable);

  return {
    expectedQty: listing.expectedQuantity,
    actualQty: listing.actualQuantity,
    actualConfirmed: Boolean(listing.actualConfirmed),
    baseAvailable,
    reservedQty,
    collectedQty,
    totalCommitted,
    remainingQty,
    shortfallQty,
  };
}

export function getNgoCapacityUsage(ngo, allocations) {
  const usedMeals = allocations
    .filter(
      (a) =>
        a.ngoId === ngo.id &&
        (a.status === 'accepted' || a.status === 'collected')
    )
    .reduce((sum, a) => sum + a.quantity, 0);

  const remainingCapacity = Math.max(0, ngo.dailyCapacity - usedMeals);
  return {
    usedMeals,
    dailyCapacity: ngo.dailyCapacity,
    remainingCapacity,
  };
}

/**
 * Derive authoritative listing status from quantities and lifecycle flags.
 */
export function deriveListingStatus(listing, allocations) {
  const q = getListingQuantities(listing, allocations);
  const expiredRemainder = Boolean(listing.unallocatedExpired || listing.status === 'unclaimed');

  if (expiredRemainder) {
    if (q.totalCommitted === 0) {
      return 'unclaimed';
    }
    if (q.reservedQty === 0 && q.collectedQty > 0) {
      return 'collected';
    }
    return 'partially_allocated';
  }

  if (q.baseAvailable > 0 && q.collectedQty >= q.baseAvailable && q.remainingQty === 0) {
    return 'collected';
  }
  if (q.totalCommitted > 0 && q.remainingQty === 0) {
    return 'fully_allocated';
  }
  if (q.totalCommitted > 0 && q.remainingQty > 0) {
    return 'partially_allocated';
  }
  return 'searching';
}

/**
 * Atomically validate and create an allocation when an NGO accepts (fully or partially).
 * Prevents double allocation, over-allocation, and exceeding NGO capacity.
 */
export function validateAndReserveAllocation({
  listing,
  offer,
  ngo,
  requestedQty,
  allocations,
  simTimeStr,
}) {
  const qty = Number(requestedQty);
  if (!Number.isInteger(qty) || qty <= 0) {
    return {
      ok: false,
      errorType: 'INVALID_QUANTITY',
      message: 'Accepted quantity must be a positive whole number of meals.',
    };
  }

  if (listing.unallocatedExpired || listing.status === 'unclaimed' || listing.status === 'collected') {
    return {
      ok: false,
      errorType: 'LISTING_CLOSED',
      message: `This donation is already closed (${listing.unallocatedExpired ? 'deadline expired' : listing.status}) and cannot accept new reservations.`,
    };
  }

  if (!offer || offer.status !== 'pending') {
    return {
      ok: false,
      errorType: 'CONCURRENT_CLAIM_CONFLICT',
      message: `Offer is no longer pending (current status: ${offer?.status || 'missing'}). Double-claiming prevented.`,
    };
  }

  const quantities = getListingQuantities(listing, allocations);
  if (qty > quantities.remainingQty) {
    return {
      ok: false,
      errorType: 'QUANTITY_CONFLICT',
      availableQty: quantities.remainingQty,
      message: `Double-allocation blocked: requested ${qty} meals, but only ${quantities.remainingQty} meals remain unallocated (${quantities.totalCommitted} already reserved/collected).`,
    };
  }

  const ngoCap = getNgoCapacityUsage(ngo, allocations);
  if (qty > ngoCap.remainingCapacity) {
    return {
      ok: false,
      errorType: 'CAPACITY_EXCEEDED',
      remainingCapacity: ngoCap.remainingCapacity,
      message: `Capacity limit reached: ${ngo.name} only has ${ngoCap.remainingCapacity} meals of remaining daily receiving capacity.`,
    };
  }

  const isPartial = qty < quantities.remainingQty;
  const newAllocation = {
    id: `alloc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    listingId: listing.id,
    offerId: offer.id,
    hotelId: listing.hotelId,
    ngoId: ngo.id,
    quantity: qty,
    status: 'accepted',
    reservedAt: simTimeStr,
    collectedAt: null,
    safetyInspection: null,
  };

  const nextAllocations = [...allocations, newAllocation];
  const nextStatus = deriveListingStatus(listing, nextAllocations);
  const nextRemaining = Math.max(0, quantities.remainingQty - qty);

  return {
    ok: true,
    allocation: newAllocation,
    offerStatus: isPartial ? 'partial_accepted' : 'accepted',
    nextListingStatus: nextStatus,
    remainingAfter: nextRemaining,
    isPartial,
  };
}

/**
 * Hotel confirms actual available quantity before pickup.
 * If actual quantity is lower than already reserved meals, resolves conflict cleanly
 * and flags affected NGOs so no phantom meals are promised.
 */
export function confirmActualListingQuantity({
  listing,
  actualQuantity,
  safetyChecklist,
  allocations,
}) {
  const actual = Number(actualQuantity);
  if (!Number.isInteger(actual) || actual < 0) {
    return {
      ok: false,
      message: 'Actual quantity must be zero or a positive whole number.',
    };
  }

  const updatedListing = {
    ...listing,
    actualQuantity: actual,
    actualConfirmed: true,
    safetyChecklist: safetyChecklist || listing.safetyChecklist,
  };

  const listingAllocs = allocations.filter((a) => a.listingId === listing.id);
  const collectedQty = listingAllocs
    .filter((a) => a.status === 'collected')
    .reduce((s, a) => s + a.quantity, 0);
  const acceptedAllocs = listingAllocs.filter((a) => a.status === 'accepted');
  const reservedQty = acceptedAllocs.reduce((s, a) => s + a.quantity, 0);

  if (actual < collectedQty) {
    return {
      ok: false,
      message: `Actual quantity (${actual}) cannot be less than already collected meals (${collectedQty}).`,
    };
  }

  let adjustedAllocations = [...allocations];
  const affectedNgos = [];

  if (actual < collectedQty + reservedQty) {
    // Trim newest accepted reservations to match actual available food
    let excess = collectedQty + reservedQty - actual;
    const reversedAccepted = [...acceptedAllocs].reverse();
    for (const alloc of reversedAccepted) {
      if (excess <= 0) break;
      const reduction = Math.min(alloc.quantity, excess);
      const newQty = alloc.quantity - reduction;
      excess -= reduction;
      affectedNgos.push({
        ngoId: alloc.ngoId,
        previousQty: alloc.quantity,
        adjustedQty: newQty,
      });
      adjustedAllocations = adjustedAllocations.map((a) =>
        a.id === alloc.id
          ? {
              ...a,
              quantity: newQty,
              status: newQty === 0 ? 'cancelled_shortfall' : a.status,
              shortfallNote: `Adjusted from ${alloc.quantity} to ${newQty} after hotel confirmed actual quantity (${actual} meals).`,
            }
          : a
      );
    }
  }

  const nextStatus = deriveListingStatus(updatedListing, adjustedAllocations);
  const nextQuantities = getListingQuantities(updatedListing, adjustedAllocations);

  return {
    ok: true,
    updatedListing: {
      ...updatedListing,
      status: nextStatus === 'unclaimed' ? 'unclaimed' : nextStatus,
    },
    adjustedAllocations,
    affectedNgos,
    quantities: nextQuantities,
    hadShortfall: affectedNgos.length > 0,
  };
}

/**
 * NGO confirms collection at pickup after independent safety verification.
 * Requires that the Hotel has confirmed actual available quantity first.
 */
export function confirmPickupCollection({
  listing,
  allocation,
  safetyInspection,
  allocations,
  simTimeStr,
}) {
  if (!listing.actualConfirmed) {
    return {
      ok: false,
      errorType: 'ACTUAL_NOT_CONFIRMED',
      message:
        'Pickup blocked: Hotel must confirm actual available quantity before collection can be confirmed.',
    };
  }

  if (!allocation || allocation.status !== 'accepted') {
    return {
      ok: false,
      errorType: 'INVALID_ALLOCATION_STATUS',
      message: 'Only active reserved allocations can be marked collected.',
    };
  }

  const { temperatureOk, hygieneOk, packagingOk, sensoryCheckOk } = safetyInspection || {};
  if (!temperatureOk || !hygieneOk || !packagingOk || !sensoryCheckOk) {
    return {
      ok: false,
      errorType: 'SAFETY_CHECK_REQUIRED',
      message:
        'Independent food safety checklist must be completed by the receiving NGO before collection.',
    };
  }

  const nextAllocations = allocations.map((a) =>
    a.id === allocation.id
      ? {
          ...a,
          status: 'collected',
          collectedAt: simTimeStr,
          liveLocation: null,
          safetyInspection: {
            ...safetyInspection,
            verifiedAt: simTimeStr,
            disclaimer: 'Independently checked by receiving NGO; not certified by AI.',
          },
        }
      : a
  );

  const nextListingStatus = deriveListingStatus(listing, nextAllocations);

  return {
    ok: true,
    nextAllocations,
    nextListingStatus,
  };
}
