import fs from 'node:fs';
import path from 'node:path';
import { createSeedState } from '../src/data/seedData.js';
import { hashPassword } from './auth.js';
import { filterNotificationsForView } from '../src/engine/notificationEngine.js';

const DEFAULT_DB_PATH = path.resolve('server/data/db.json');

export function createSeedUsers(seed) {
  const defaultPassHash = hashPassword('shareaplate123', 'seed-salt-v1');
  const hotelUsers = seed.hotels.map((h) => ({
    id: `user-${h.id}`,
    email: `${h.id}@shareaplate.org`,
    passwordHash: defaultPassHash,
    role: 'hotel',
    entityId: h.id,
    displayName: h.name,
  }));
  const ngoUsers = seed.ngos.map((n) => ({
    id: `user-${n.id}`,
    email: `${n.id}@shareaplate.org`,
    passwordHash: defaultPassHash,
    role: 'ngo',
    entityId: n.id,
    displayName: n.name,
  }));
  const adminUser = {
    id: 'user-admin',
    email: 'admin@shareaplate.org',
    passwordHash: defaultPassHash,
    role: 'admin',
    entityId: null,
    displayName: 'ShareAplate Operations Admin',
  };
  return [adminUser, ...hotelUsers, ...ngoUsers];
}

export function createInitialDb() {
  const seed = createSeedState();
  return {
    ...seed,
    users: createSeedUsers(seed),
  };
}

export function createDbManager(dbPath = process.env.DATA_FILE || DEFAULT_DB_PATH) {
  let mutex = Promise.resolve();

  function loadSync() {
    try {
      if (fs.existsSync(dbPath)) {
        const raw = fs.readFileSync(dbPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          Array.isArray(parsed.hotels) &&
          Array.isArray(parsed.ngos) &&
          Array.isArray(parsed.listings) &&
          Array.isArray(parsed.users)
        ) {
          return parsed;
        }
      }
    } catch {
      // Recover with fresh initial DB if file is unreadable/corrupted
    }
    const fresh = createInitialDb();
    saveSync(fresh);
    return fresh;
  }

  function saveSync(data) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const tmp = `${dbPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, dbPath);
  }

  let currentDb = loadSync();

  return {
    getDb() {
      return currentDb;
    },
    async mutate(mutatorFn) {
      let result;
      const run = mutex.then(async () => {
        result = await mutatorFn(currentDb);
        if (result && result.db) {
          currentDb = result.db;
          saveSync(currentDb);
        }
      });
      mutex = run.catch(() => {});
      await run;
      return result;
    },
    async resetToSeedPreservingCustomUsers(keepCustomUsers = false) {
      return this.mutate((prev) => {
        const fresh = createInitialDb();
        if (keepCustomUsers && Array.isArray(prev.users)) {
          const seedEmails = new Set(fresh.users.map((u) => u.email));
          const extraUsers = prev.users.filter((u) => !seedEmails.has(u.email));
          fresh.users = [...fresh.users, ...extraUsers];
        }
        return { db: fresh, ok: true };
      });
    },
  };
}

/**
 * Strip sensitive user credentials and scope state strictly to the authenticated role/entity.
 */
export function getScopedStateForUser(db, user) {
  if (!user) return null;

  if (user.role === 'admin') {
    return {
      simMinutes: db.simMinutes,
      hotels: db.hotels,
      ngos: db.ngos,
      listings: db.listings,
      offers: db.offers,
      allocations: db.allocations,
      notifications: db.notifications,
      engineLogs: db.engineLogs,
    };
  }

  if (user.role === 'hotel') {
    const myHotel = db.hotels.filter((h) => h.id === user.entityId);
    const myListings = db.listings.filter((l) => l.hotelId === user.entityId);
    const myListingIds = new Set(myListings.map((l) => l.id));
    const myOffers = db.offers.filter((o) => myListingIds.has(o.listingId));
    const myAllocs = db.allocations.filter((a) => myListingIds.has(a.listingId));
    // Expose non-sensitive NGO capacity info for matching breakdown & allocation display
    const ngoDirectory = db.ngos.map((n) => ({
      id: n.id,
      name: n.name,
      neighborhood: n.neighborhood,
      dailyCapacity: n.dailyCapacity,
      dailyRequirement: n.dailyRequirement,
      foodPreferences: n.foodPreferences,
      coordinates: n.coordinates,
    }));
    // Include all NGO allocations only as aggregate counts via matching? Keep matching accurate by passing NGO allocations needed for capacity calculation without leaking donor details.
    const ngoCapacityAllocs = db.allocations.map((a) =>
      myListingIds.has(a.listingId)
        ? a
        : { id: a.id, listingId: a.listingId, ngoId: a.ngoId, quantity: a.quantity, status: a.status }
    );
    return {
      simMinutes: db.simMinutes,
      hotels: myHotel,
      ngos: ngoDirectory,
      listings: myListings,
      offers: myOffers,
      allocations: ngoCapacityAllocs,
      notifications: filterNotificationsForView(db.notifications, 'hotel', user.entityId),
      engineLogs: [],
    };
  }

  if (user.role === 'ngo') {
    const myNgo = db.ngos.filter((n) => n.id === user.entityId);
    const myOffers = db.offers.filter((o) => o.ngoId === user.entityId);
    const myAllocs = db.allocations.filter((a) => a.ngoId === user.entityId);
    const relevantListingIds = new Set([
      ...myOffers.map((o) => o.listingId),
      ...myAllocs.map((a) => a.listingId),
    ]);
    const relevantListings = db.listings.filter((l) => relevantListingIds.has(l.id));
    const relevantHotelIds = new Set(relevantListings.map((l) => l.hotelId));
    const relevantHotels = db.hotels
      .filter((h) => relevantHotelIds.has(h.id))
      .map((h) => ({
        id: h.id,
        name: h.name,
        neighborhood: h.neighborhood,
        address: h.address,
        contactName: h.contactName,
        phone: h.phone,
        closingTime: h.closingTime,
      }));
    // Include listing allocations needed for accurate remainingQty calculation
    const relevantAllocs = db.allocations.filter((a) =>
      relevantListingIds.has(a.listingId)
    );
    return {
      simMinutes: db.simMinutes,
      hotels: relevantHotels,
      ngos: myNgo,
      listings: relevantListings,
      offers: myOffers,
      allocations: relevantAllocs,
      notifications: filterNotificationsForView(db.notifications, 'ngo', user.entityId),
      engineLogs: [],
    };
  }

  return null;
}
