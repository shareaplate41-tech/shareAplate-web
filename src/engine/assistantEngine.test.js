import { describe, it, expect } from 'vitest';
import { createSeedState } from '../data/seedData.js';
import {
  buildProactiveOfferMessage,
  parseAssistantCommand,
} from './assistantEngine.js';

describe('ShareAplate Rule-Based Assistant Engine', () => {
  it('builds proactive offer notification with hotel name, food type, distance, and deadline', () => {
    const seed = createSeedState();
    const offer = seed.offers.find((o) => o.ngoId === 'ngo-c' && o.status === 'pending');
    const listing = seed.listings.find((l) => l.id === offer.listingId);
    const hotel = seed.hotels.find((h) => h.id === offer.hotelId);

    const msg = buildProactiveOfferMessage({ offer, listing, hotel, remainingQty: 20 });
    expect(msg.text).toContain(hotel.name);
    expect(msg.text).toContain(listing.foodCategory);
    expect(msg.text).toContain(`${offer.distanceKm} km`);
    expect(msg.offerId).toBe(offer.id);
    expect(msg.suggestedQty).toBe(20);
  });

  it('parses NGO accept, partial accept, decline, and blocks direct hotel solicitation', () => {
    const seed = createSeedState();

    // NGO C has a pending offer for 20 meals
    const ngoCUser = { role: 'ngo', entityId: 'ngo-c' };
    const acceptPartial = parseAssistantCommand({
      inputText: 'accept 15',
      user: ngoCUser,
      state: seed,
    });
    expect(acceptPartial.type).toBe('action_respond_offer');
    expect(acceptPartial.action).toBe('partial');
    expect(acceptPartial.quantity).toBe(15);

    const declineCmd = parseAssistantCommand({
      inputText: 'decline',
      user: ngoCUser,
      state: seed,
    });
    expect(declineCmd.type).toBe('action_respond_offer');
    expect(declineCmd.action).toBe('reject');

    // NGO A has 0 pending offers in seed -> requesting food from a hotel is blocked by policy
    const ngoAUser = { role: 'ngo', entityId: 'ngo-a' };
    const solicit = parseAssistantCommand({
      inputText: 'request food from hotel',
      user: ngoAUser,
      state: seed,
    });
    expect(solicit.type).toBe('reply');
    expect(solicit.text).toContain('donor-initiated');
  });

  it('parses Hotel confirm actual command and Admin platform summary', () => {
    const seed = createSeedState();
    const hotel5User = { role: 'hotel', entityId: 'hotel-5' };
    const confirmCmd = parseAssistantCommand({
      inputText: 'confirm 60',
      user: hotel5User,
      state: seed,
    });
    expect(confirmCmd.type).toBe('action_confirm_actual');
    expect(confirmCmd.actualQuantity).toBe(60);

    const adminReply = parseAssistantCommand({
      inputText: 'summary',
      user: { role: 'admin', entityId: null },
      state: seed,
    });
    expect(adminReply.type).toBe('reply');
    expect(adminReply.text).toContain('hotels');
  });
});
