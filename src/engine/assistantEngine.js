import { formatDisplayTime } from './geo.js';
import { getListingQuantities, getNgoCapacityUsage } from './allocationEngine.js';

/**
 * Rule-based ShareAplate Coordination Assistant.
 * - Notifies NGOs about active hotel-initiated offers and lets them accept/partial-accept/decline.
 * - Enforces donor-initiated policy (NGOs cannot request food directly from hotels).
 * - Helps Hotels track allocations/confirmations and Admins inspect platform stats.
 */

export function buildProactiveOfferMessage({ offer, listing, hotel, remainingQty }) {
  const suggested = Math.min(offer.suggestedQuantity, remainingQty);
  return {
    id: `proactive-${offer.id}`,
    sender: 'assistant',
    timestamp: offer.sentAt,
    listingId: listing.id,
    offerId: offer.id,
    text: `${hotel?.name || 'A partner hotel'} has ${remainingQty} portions of ${listing.foodCategory} available ("${listing.title}", ${offer.distanceKm} km away, pickup before ${formatDisplayTime(listing.collectionDeadline)}). Would you like to take this order (up to ${suggested} suggested meals)?`,
    suggestedQty: suggested,
    remainingQty,
    kind: 'offer_alert',
  };
}

export function buildHotelAlertMessage({ listing, notification }) {
  return {
    id: `hotel-alert-${notification.id}`,
    sender: 'assistant',
    timestamp: notification.timestamp,
    listingId: listing.id,
    text: `${notification.title}: ${notification.message}`,
    kind: 'hotel_alert',
  };
}

export function parseAssistantCommand({
  inputText,
  user,
  state,
}) {
  const text = String(inputText || '').trim();
  const lower = text.toLowerCase();

  if (!text) {
    return { type: 'reply', text: 'Ask about active offers, capacity, pickups, or type "accept 40".' };
  }

  // NGO Assistant Logic
  if (user.role === 'ngo') {
    const ngo = state.ngos.find((n) => n.id === user.entityId);
    const pendingOffers = state.offers.filter(
      (o) => o.ngoId === user.entityId && o.status === 'pending'
    );
    const activePickups = state.allocations.filter(
      (a) => a.ngoId === user.entityId && a.status === 'accepted'
    );
    const cap = ngo
      ? getNgoCapacityUsage(ngo, state.allocations)
      : { remainingCapacity: 0, usedMeals: 0, dailyCapacity: 0 };

    // Block direct hotel food solicitation
    if (
      /\b(request|ask|order from|demand)\b/.test(lower) &&
      /\b(hotel|restaurant|donor)\b/.test(lower) &&
      pendingOffers.length === 0
    ) {
      return {
        type: 'reply',
        text: 'ShareAplate follows a donor-initiated workflow: NGOs cannot directly request food from hotels. Whenever a nearby hotel lists surplus matching your preferences and capacity, I will notify you here immediately so you can accept.',
      };
    }

    // Check accept / partial accept command: e.g. "accept 40", "take 25", "accept"
    const acceptMatch = lower.match(/\b(?:accept|take|claim|yes)\b(?:\s+(\d+))?/);
    if (acceptMatch) {
      const targetOffer = pendingOffers[0];
      if (!targetOffer) {
        return {
          type: 'reply',
          text: 'You have no pending donation offers right now. I will alert you as soon as a nearby hotel lists surplus food.',
        };
      }
      const listing = state.listings.find((l) => l.id === targetOffer.listingId);
      const q = listing
        ? getListingQuantities(listing, state.allocations)
        : { remainingQty: targetOffer.suggestedQuantity };
      const qtyNum = acceptMatch[1] ? Number(acceptMatch[1]) : null;

      if (qtyNum !== null) {
        return {
          type: 'action_respond_offer',
          offerId: targetOffer.id,
          action: qtyNum < q.remainingQty ? 'partial' : 'accept',
          quantity: qtyNum,
          listingTitle: listing?.title || 'this offer',
        };
      }
      return {
        type: 'action_respond_offer',
        offerId: targetOffer.id,
        action: 'accept',
        quantity: Math.min(targetOffer.suggestedQuantity, q.remainingQty),
        listingTitle: listing?.title || 'this offer',
      };
    }

    // Check decline / reject command
    if (/\b(decline|reject|skip|no)\b/.test(lower)) {
      const targetOffer = pendingOffers[0];
      if (!targetOffer) {
        return {
          type: 'reply',
          text: 'There are no pending offers to decline right now.',
        };
      }
      const listing = state.listings.find((l) => l.id === targetOffer.listingId);
      return {
        type: 'action_respond_offer',
        offerId: targetOffer.id,
        action: 'reject',
        rejectionReason: 'Declined via ShareAplate Assistant',
        listingTitle: listing?.title || 'this offer',
      };
    }

    if (/\b(offer|offers|available|food|hotel|notify|new)\b/.test(lower)) {
      if (pendingOffers.length === 0) {
        return {
          type: 'reply',
          text: `No pending hotel offers for ${ngo?.name || 'your NGO'} right now. Your remaining daily capacity is ${cap.remainingCapacity} meals.`,
        };
      }
      const lines = pendingOffers.slice(0, 3).map((o, idx) => {
        const l = state.listings.find((x) => x.id === o.listingId);
        const h = state.hotels.find((x) => x.id === o.hotelId);
        const q = l ? getListingQuantities(l, state.allocations) : { remainingQty: o.suggestedQuantity };
        return `${idx + 1}. ${h?.name || 'Hotel'} — "${l?.title}" (${q.remainingQty} meals open, ${o.distanceKm} km away, deadline ${formatDisplayTime(l?.collectionDeadline)})`;
      });
      return {
        type: 'reply',
        offerId: pendingOffers[0].id,
        text: `Active offers for you:\n${lines.join('\n')}\n\nYou can click Accept / Decline below or type "accept 40".`,
      };
    }

    if (/\b(capacity|limit|quota)\b/.test(lower)) {
      return {
        type: 'reply',
        text: `${ngo?.name || 'Your NGO'} has used ${cap.usedMeals}/${cap.dailyCapacity} meals today, leaving ${cap.remainingCapacity} meals of receiving capacity (daily target: ${ngo?.dailyRequirement || 0} meals).`,
      };
    }

    if (/\b(pickup|pickups|collect|confirmed)\b/.test(lower)) {
      if (activePickups.length === 0) {
        return {
          type: 'reply',
          text: 'You have no active pickups awaiting collection right now.',
        };
      }
      const lines = activePickups.map((a) => {
        const l = state.listings.find((x) => x.id === a.listingId);
        const h = state.hotels.find((x) => x.id === a.hotelId);
        return `• ${a.quantity} meals from ${h?.name || 'Hotel'} (${l?.location}) — ${l?.actualConfirmed ? 'Cleared for pickup' : 'Waiting hotel actual count'}`;
      });
      return {
        type: 'reply',
        text: `Your active pickups:\n${lines.join('\n')}`,
      };
    }

    return {
      type: 'reply',
      text: `I watch for nearby hotel surplus offers for ${ngo?.name || 'your NGO'}. Currently you have ${pendingOffers.length} pending offer(s) and ${cap.remainingCapacity} meals of remaining daily capacity. Try "show offers", "accept 40", "pickups", or "capacity".`,
    };
  }

  // Hotel Assistant Logic
  if (user.role === 'hotel') {
    const myListings = state.listings.filter((l) => l.hotelId === user.entityId);
    const pendingConfirm = myListings.filter(
      (l) => !l.actualConfirmed && !['unclaimed', 'collected'].includes(l.status)
    );

    if (/\b(confirm|actual)\b/.test(lower)) {
      if (pendingConfirm.length === 0) {
        return {
          type: 'reply',
          text: 'All of your active surplus listings already have actual quantities confirmed.',
        };
      }
      const target = pendingConfirm[0];
      const numMatch = lower.match(/\b(\d+)\b/);
      if (numMatch) {
        return {
          type: 'action_confirm_actual',
          listingId: target.id,
          actualQuantity: Number(numMatch[1]),
          listingTitle: target.title,
        };
      }
      return {
        type: 'reply',
        text: `"${target.title}" is awaiting actual quantity confirmation (expected ${target.expectedQuantity} meals). Click "Confirm Actual Quantity" on the card or type e.g. "confirm ${target.expectedQuantity}".`,
      };
    }

    if (/\b(status|listing|listings|ngo|offer|matches)\b/.test(lower)) {
      if (myListings.length === 0) {
        return {
          type: 'reply',
          text: 'You have not listed any surplus food yet. Click "Add Surplus Food" to notify matched NGOs automatically.',
        };
      }
      const lines = myListings.slice(0, 4).map((l) => {
        const q = getListingQuantities(l, state.allocations);
        return `• "${l.title}" — ${q.collectedQty} collected, ${q.reservedQty} reserved, ${q.remainingQty} open (${l.status})`;
      });
      return {
        type: 'reply',
        text: `Your latest surplus listings:\n${lines.join('\n')}`,
      };
    }

    return {
      type: 'reply',
      text: `I track NGO acceptances and pickup confirmations for your hotel. You currently have ${myListings.length} listing(s) (${pendingConfirm.length} awaiting actual kitchen confirmation). Try "status" or "confirm 100".`,
    };
  }

  // Admin Assistant Logic
  const totalMeals = state.listings.reduce(
    (sum, l) => sum + getListingQuantities(l, state.allocations).baseAvailable,
    0
  );
  const collected = state.allocations
    .filter((a) => a.status === 'collected')
    .reduce((sum, a) => sum + a.quantity, 0);
  const reserved = state.allocations
    .filter((a) => a.status === 'accepted')
    .reduce((sum, a) => sum + a.quantity, 0);
  const unclaimed = state.listings
    .filter((l) => l.status === 'unclaimed' || l.unallocatedExpired)
    .reduce((sum, l) => sum + getListingQuantities(l, state.allocations).remainingQty, 0);

  return {
    type: 'reply',
    text: `Platform snapshot across ${state.hotels.length} hotels & ${state.ngos.length} NGOs: ${totalMeals} total surplus meals (${collected} collected, ${reserved} reserved for pickup, ${unclaimed} unclaimed).`,
  };
}
