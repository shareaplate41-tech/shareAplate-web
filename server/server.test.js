import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './server.js';

const tempDirs = [];

function createTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shareaplate-api-'));
  tempDirs.push(dir);
  const dbPath = path.join(dir, 'db.json');
  const { app } = createApp({ dbPath, enableBackgroundClock: false });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        dbPath,
        baseUrl: `http://127.0.0.1:${port}`,
      });
    });
  });
}

afterEach(() => {
  while (tempDirs.length) {
    const d = tempDirs.pop();
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {}
  }
});

describe('ShareAplate Full-Stack Express API', () => {
  it('supports real multi-user hotel & NGO registration, role guards, live matching, partial allocation, and persistence', async () => {
    const { server, dbPath, baseUrl } = await createTestServer();

    try {
      // 1. Register a brand-new Hotel in Koramangala
      const hotelReg = await fetch(`${baseUrl}/api/auth/register/hotel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'kitchen@kora-bistro.org',
          password: 'password123',
          name: 'Koramangala Green Bistro',
          neighborhood: 'Koramangala',
          address: '10 80ft Road, Koramangala',
          contactName: 'Chef Arjun',
          phone: '+91 98450 12345',
          closingTime: '23:00',
          coordinates: { lat: 12.938, lng: 77.624 },
        }),
      }).then((r) => r.json());
      expect(hotelReg.ok).toBe(true);
      expect(hotelReg.user.role).toBe('hotel');

      // 2. Register a brand-new NGO nearby in Koramangala
      const ngoReg = await fetch(`${baseUrl}/api/auth/register/ngo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'team@kora-relief.org',
          password: 'password123',
          name: 'Koramangala Relief Kitchen',
          neighborhood: 'Koramangala',
          address: '22 4th Block, Koramangala',
          contactName: 'Anita',
          phone: '+91 99001 55555',
          dailyCapacity: 100,
          dailyRequirement: 90,
          foodPreferences: ['Prepared Meals'],
          coordinates: { lat: 12.939, lng: 77.625 },
        }),
      }).then((r) => r.json());
      expect(ngoReg.ok).toBe(true);
      expect(ngoReg.user.role).toBe('ngo');

      // 3. NGO cannot create hotel listings (403 role enforcement)
      const forbiddenRes = await fetch(`${baseUrl}/api/hotel/listings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ngoReg.token}`,
        },
        body: JSON.stringify({ title: 'Unauthorized', expectedQuantity: 10, foodCategory: 'Prepared Meals' }),
      });
      expect(forbiddenRes.status).toBe(403);

      // 4. Hotel creates a surplus listing with a photo
      const createdListing = await fetch(`${baseUrl}/api/hotel/listings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${hotelReg.token}`,
        },
        body: JSON.stringify({
          title: 'Evening Veg Biryani Trays',
          foodCategory: 'Prepared Meals',
          expectedQuantity: 60,
          preparedTime: '19:30',
          availableFrom: '20:15',
          closingTime: '23:00',
          collectionDeadline: '22:30',
          location: '10 80ft Road, Koramangala',
          photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        }),
      }).then((r) => r.json());
      expect(createdListing.ok).toBe(true);

      // 5. Newly registered NGO polls /api/state and sees the matched offer + photo
      const ngoStateRes = await fetch(`${baseUrl}/api/state`, {
        headers: { Authorization: `Bearer ${ngoReg.token}` },
      }).then((r) => r.json());
      expect(ngoStateRes.ok).toBe(true);
      const offer = ngoStateRes.state.offers.find(
        (o) => o.listingId === createdListing.listingId && o.status === 'pending'
      );
      expect(offer).toBeTruthy();
      const matchedListing = ngoStateRes.state.listings.find(
        (l) => l.id === createdListing.listingId
      );
      expect(matchedListing.photoUrl).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRg==');

      // 6. NGO partially accepts 40 meals
      const acceptRes = await fetch(`${baseUrl}/api/ngo/offers/${offer.id}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ngoReg.token}`,
        },
        body: JSON.stringify({ action: 'partial', quantity: 40 }),
      }).then((r) => r.json());
      expect(acceptRes.ok).toBe(true);
      expect(acceptRes.remainingAfter).toBe(20);

      // 7. Re-using the same offer fails (conflict 409)
      const dupRes = await fetch(`${baseUrl}/api/ngo/offers/${offer.id}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ngoReg.token}`,
        },
        body: JSON.stringify({ action: 'accept' }),
      });
      expect(dupRes.status).toBe(409);

      // 8. Hotel confirms actual available quantity (60)
      const confirmRes = await fetch(
        `${baseUrl}/api/hotel/listings/${createdListing.listingId}/confirm-actual`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${hotelReg.token}`,
          },
          body: JSON.stringify({ actualQuantity: 60 }),
        }
      ).then((r) => r.json());
      expect(confirmRes.ok).toBe(true);

      // 8.5 NGO shares live pickup GPS location and Hotel sees liveLocation on allocation
      const locRes = await fetch(
        `${baseUrl}/api/ngo/allocations/${acceptRes.allocation.id}/location`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ngoReg.token}`,
          },
          body: JSON.stringify({ lat: 12.941, lng: 77.626, active: true }),
        }
      ).then((r) => r.json());
      expect(locRes.ok).toBe(true);

      const hotelLiveState = await fetch(`${baseUrl}/api/state`, {
        headers: { Authorization: `Bearer ${hotelReg.token}` },
      }).then((r) => r.json());
      const trackedAlloc = hotelLiveState.state.allocations.find(
        (a) => a.id === acceptRes.allocation.id
      );
      expect(trackedAlloc.liveLocation?.active).toBe(true);
      expect(trackedAlloc.liveLocation?.lat).toBe(12.941);

      // 9. NGO confirms collection with independent safety checklist (also clears liveLocation)
      const collectRes = await fetch(
        `${baseUrl}/api/ngo/allocations/${acceptRes.allocation.id}/collect`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ngoReg.token}`,
          },
          body: JSON.stringify({
            safetyInspection: {
              temperatureOk: true,
              hygieneOk: true,
              packagingOk: true,
              sensoryCheckOk: true,
            },
          }),
        }
      ).then((r) => r.json());
      expect(collectRes.ok).toBe(true);
    } finally {
      server.close();
    }

    // 10. Verify data persisted to disk across server restart
    const { app: app2 } = createApp({ dbPath, enableBackgroundClock: false });
    const server2 = await new Promise((resolve) => {
      const s = app2.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const port2 = server2.address().port;
      const login2 = await fetch(`http://127.0.0.1:${port2}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'team@kora-relief.org', password: 'password123' }),
      }).then((r) => r.json());
      expect(login2.ok).toBe(true);

      const state2 = await fetch(`http://127.0.0.1:${port2}/api/state`, {
        headers: { Authorization: `Bearer ${login2.token}` },
      }).then((r) => r.json());
      expect(state2.state.allocations.some((a) => a.status === 'collected' && a.quantity === 40)).toBe(true);
    } finally {
      server2.close();
    }
  });
});
