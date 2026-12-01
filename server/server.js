import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createDbManager, getScopedStateForUser } from './db.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  requireRole,
} from './auth.js';
import {
  registerHotelAction,
  updateHotelProfileAction,
  registerNgoAction,
  updateNgoProfileAction,
  createSurplusListingAction,
  respondToOfferAction,
  confirmActualQuantityAction,
  confirmCollectionAction,
  expandRadiusManuallyAction,
  advanceSimulationTimeAction,
  testDoubleAllocationGuardAction,
} from '../src/store/storeActions.js';

export function createApp({ dbPath, enableBackgroundClock = true } = {}) {
  const app = express();
  const dbManager = createDbManager(dbPath);

  app.use(express.json({ limit: '4mb' }));

  // Health endpoint for Render & monitoring
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'shareaplate-api' });
  });

  // Non-sensitive aggregate stats for public landing page
  app.get('/api/public/stats', (_req, res) => {
    const db = dbManager.getDb();
    const totalCollectedMeals = db.allocations
      .filter((a) => a.status === 'collected')
      .reduce((sum, a) => sum + a.quantity, 0);
    const totalReservedMeals = db.allocations
      .filter((a) => a.status === 'accepted')
      .reduce((sum, a) => sum + a.quantity, 0);

    res.json({
      partnerHotels: db.hotels.length,
      verifiedNgos: db.ngos.length,
      totalCollectedMeals,
      totalReservedMeals,
      demoAccounts: db.users.map((u) => ({
        email: u.email,
        role: u.role,
        displayName: u.displayName,
      })),
    });
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return res.status(400).json({ ok: false, message: 'Email and password are required.' });
    }
    const db = dbManager.getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ ok: false, message: 'Invalid email or password.' });
    }
    const safeUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      entityId: user.entityId,
      displayName: user.displayName,
    };
    const token = signToken(safeUser);
    res.json({ ok: true, token, user: safeUser });
  });

  // Register new Hotel / Donor account
  app.post('/api/auth/register/hotel', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !email.includes('@') || password.length < 6) {
      return res.status(400).json({
        ok: false,
        message: 'Valid email and password (at least 6 characters) are required.',
      });
    }

    const out = await dbManager.mutate((prev) => {
      if (prev.users.some((u) => u.email.toLowerCase() === email)) {
        return { ok: false, status: 409, message: 'An account with this email already exists.' };
      }
      const reg = registerHotelAction(prev, req.body);
      if (!reg.ok) {
        return { ok: false, status: 400, message: reg.message };
      }
      const newUser = {
        id: `user-${reg.hotel.id}`,
        email,
        passwordHash: hashPassword(password),
        role: 'hotel',
        entityId: reg.hotel.id,
        displayName: reg.hotel.name,
      };
      return {
        ok: true,
        user: newUser,
        db: {
          ...reg.state,
          users: [...reg.state.users, newUser],
        },
      };
    });

    if (!out.ok) {
      return res.status(out.status || 400).json({ ok: false, message: out.message });
    }
    const safeUser = {
      id: out.user.id,
      email: out.user.email,
      role: out.user.role,
      entityId: out.user.entityId,
      displayName: out.user.displayName,
    };
    const token = signToken(safeUser);
    res.status(201).json({ ok: true, token, user: safeUser });
  });

  // Register new NGO / Receiver account
  app.post('/api/auth/register/ngo', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !email.includes('@') || password.length < 6) {
      return res.status(400).json({
        ok: false,
        message: 'Valid email and password (at least 6 characters) are required.',
      });
    }

    const out = await dbManager.mutate((prev) => {
      if (prev.users.some((u) => u.email.toLowerCase() === email)) {
        return { ok: false, status: 409, message: 'An account with this email already exists.' };
      }
      const reg = registerNgoAction(prev, req.body);
      if (!reg.ok) {
        return { ok: false, status: 400, message: reg.message };
      }
      const newUser = {
        id: `user-${reg.ngo.id}`,
        email,
        passwordHash: hashPassword(password),
        role: 'ngo',
        entityId: reg.ngo.id,
        displayName: reg.ngo.name,
      };
      return {
        ok: true,
        user: newUser,
        db: {
          ...reg.state,
          users: [...reg.state.users, newUser],
        },
      };
    });

    if (!out.ok) {
      return res.status(out.status || 400).json({ ok: false, message: out.message });
    }
    const safeUser = {
      id: out.user.id,
      email: out.user.email,
      role: out.user.role,
      entityId: out.user.entityId,
      displayName: out.user.displayName,
    };
    const token = signToken(safeUser);
    res.status(201).json({ ok: true, token, user: safeUser });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ ok: true, user: req.user });
  });

  // Role-scoped state sync
  app.get('/api/state', requireAuth, (req, res) => {
    const db = dbManager.getDb();
    const scoped = getScopedStateForUser(db, req.user);
    res.json({ ok: true, state: scoped, user: req.user });
  });

  // Hotel endpoints
  app.patch('/api/hotel/profile', requireAuth, requireRole('hotel'), async (req, res) => {
    const out = await dbManager.mutate((prev) => {
      const nextState = updateHotelProfileAction(prev, req.user.entityId, req.body || {});
      return { ok: true, db: nextState };
    });
    res.json({ ok: out.ok, state: getScopedStateForUser(dbManager.getDb(), req.user) });
  });

  app.post('/api/hotel/listings', requireAuth, requireRole('hotel'), async (req, res) => {
    const out = await dbManager.mutate((prev) => {
      const created = createSurplusListingAction(prev, {
        ...req.body,
        hotelId: req.user.entityId,
      });
      if (!created.ok) return { ok: false, message: created.message };
      return { ok: true, listingId: created.listingId, db: created.state };
    });
    if (!out.ok) return res.status(400).json({ ok: false, message: out.message });
    res.status(201).json({
      ok: true,
      listingId: out.listingId,
      state: getScopedStateForUser(dbManager.getDb(), req.user),
    });
  });

  app.post('/api/hotel/listings/:id/confirm-actual', requireAuth, requireRole('hotel'), async (req, res) => {
    const out = await dbManager.mutate((prev) => {
      const listing = prev.listings.find((l) => l.id === req.params.id);
      if (!listing || listing.hotelId !== req.user.entityId) {
        return { ok: false, status: 404, message: 'Listing not found for your hotel.' };
      }
      const resConfirm = confirmActualQuantityAction(
        prev,
        req.params.id,
        req.body?.actualQuantity,
        req.body?.safetyChecklist
      );
      if (!resConfirm.ok) return { ok: false, status: 400, message: resConfirm.message };
      return {
        ok: true,
        quantities: resConfirm.quantities,
        hadShortfall: resConfirm.hadShortfall,
        db: resConfirm.state,
      };
    });
    if (!out.ok) return res.status(out.status || 400).json({ ok: false, message: out.message });
    res.json({
      ok: true,
      quantities: out.quantities,
      hadShortfall: out.hadShortfall,
      state: getScopedStateForUser(dbManager.getDb(), req.user),
    });
  });

  app.post('/api/hotel/listings/:id/expand-radius', requireAuth, requireRole('hotel'), async (req, res) => {
    const out = await dbManager.mutate((prev) => {
      const listing = prev.listings.find((l) => l.id === req.params.id);
      if (!listing || listing.hotelId !== req.user.entityId) {
        return { ok: false, status: 404, message: 'Listing not found for your hotel.' };
      }
      const exp = expandRadiusManuallyAction(prev, req.params.id);
      if (!exp.ok) return { ok: false, status: 400, message: exp.message };
      return { ok: true, nextRadius: exp.nextRadius, db: exp.state };
    });
    if (!out.ok) return res.status(out.status || 400).json({ ok: false, message: out.message });
    res.json({
      ok: true,
      nextRadius: out.nextRadius,
      state: getScopedStateForUser(dbManager.getDb(), req.user),
    });
  });

  // NGO endpoints (strictly cannot create listings or solicit hotels)
  app.patch('/api/ngo/profile', requireAuth, requireRole('ngo'), async (req, res) => {
    const out = await dbManager.mutate((prev) => {
      const nextState = updateNgoProfileAction(prev, req.user.entityId, req.body || {});
      return { ok: true, db: nextState };
    });
    res.json({ ok: out.ok, state: getScopedStateForUser(dbManager.getDb(), req.user) });
  });

  app.post('/api/ngo/offers/:id/respond', requireAuth, requireRole('ngo'), async (req, res) => {
    const { action, quantity, rejectionReason } = req.body || {};
    const out = await dbManager.mutate((prev) => {
      const offer = prev.offers.find((o) => o.id === req.params.id);
      if (!offer || offer.ngoId !== req.user.entityId) {
        return { ok: false, status: 404, message: 'Offer not found for your NGO.' };
      }
      const resResp = respondToOfferAction(prev, req.params.id, action, {
        quantity,
        rejectionReason,
      });
      return {
        ...resResp,
        db: resResp.state,
      };
    });
    if (!out.ok) {
      return res.status(out.status || 409).json({
        ok: false,
        errorType: out.errorType,
        message: out.message,
        state: getScopedStateForUser(dbManager.getDb(), req.user),
      });
    }
    res.json({
      ok: true,
      allocation: out.allocation,
      remainingAfter: out.remainingAfter,
      message: out.message,
      state: getScopedStateForUser(dbManager.getDb(), req.user),
    });
  });

  app.post('/api/ngo/allocations/:id/collect', requireAuth, requireRole('ngo'), async (req, res) => {
    const out = await dbManager.mutate((prev) => {
      const alloc = prev.allocations.find((a) => a.id === req.params.id);
      if (!alloc || alloc.ngoId !== req.user.entityId) {
        return { ok: false, status: 404, message: 'Allocation not found for your NGO.' };
      }
      const resCol = confirmCollectionAction(prev, req.params.id, req.body?.safetyInspection);
      if (!resCol.ok) return { ...resCol, status: 400 };
      return { ...resCol, db: resCol.state };
    });
    if (!out.ok) return res.status(out.status || 400).json({ ok: false, message: out.message });
    res.json({
      ok: true,
      message: out.message,
      state: getScopedStateForUser(dbManager.getDb(), req.user),
    });
  });

  app.post('/api/ngo/allocations/:id/location', requireAuth, requireRole('ngo'), async (req, res) => {
    const { lat, lng, active = true } = req.body || {};
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (active && (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng))) {
      return res.status(400).json({ ok: false, message: 'Valid GPS coordinates (lat, lng) are required.' });
    }

    const out = await dbManager.mutate((prev) => {
      const alloc = prev.allocations.find((a) => a.id === req.params.id);
      if (!alloc || alloc.ngoId !== req.user.entityId) {
        return { ok: false, status: 404, message: 'Allocation not found for your NGO.' };
      }
      if (alloc.status !== 'accepted') {
        return { ok: false, status: 400, message: 'Live location sharing is only available for active pickups.' };
      }
      const nextLive = active
        ? {
            lat: parsedLat,
            lng: parsedLng,
            updatedAt: new Date().toISOString(),
            active: true,
          }
        : null;
      return {
        ok: true,
        db: {
          ...prev,
          allocations: prev.allocations.map((a) =>
            a.id === req.params.id ? { ...a, liveLocation: nextLive } : a
          ),
        },
      };
    });

    if (!out.ok) return res.status(out.status || 400).json({ ok: false, message: out.message });
    res.json({ ok: true, state: getScopedStateForUser(dbManager.getDb(), req.user) });
  });

  // Notifications
  app.post('/api/notifications/:id/read', requireAuth, async (req, res) => {
    await dbManager.mutate((prev) => ({
      ok: true,
      db: {
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === req.params.id ? { ...n, read: true } : n
        ),
      },
    }));
    res.json({ ok: true, state: getScopedStateForUser(dbManager.getDb(), req.user) });
  });

  app.post('/api/notifications/read-all', requireAuth, async (req, res) => {
    const { role, entityId } = req.user;
    await dbManager.mutate((prev) => ({
      ok: true,
      db: {
        ...prev,
        notifications: prev.notifications.map((n) => {
          if (role === 'admin' || n.targetRole === 'all') return { ...n, read: true };
          if (n.targetRole === role && (!entityId || !n.targetEntityId || n.targetEntityId === entityId)) {
            return { ...n, read: true };
          }
          return n;
        }),
      },
    }));
    res.json({ ok: true, state: getScopedStateForUser(dbManager.getDb(), req.user) });
  });

  // Admin / Judge controls
  app.post('/api/admin/advance-time', requireAuth, requireRole('admin'), async (req, res) => {
    const delta = Number(req.body?.deltaMinutes) || 15;
    await dbManager.mutate((prev) => ({
      ok: true,
      db: advanceSimulationTimeAction(prev, delta),
    }));
    res.json({ ok: true, state: getScopedStateForUser(dbManager.getDb(), req.user) });
  });

  app.post('/api/admin/reset-demo', requireAuth, requireRole('admin'), async (_req, res) => {
    await dbManager.resetToSeedPreservingCustomUsers(false);
    res.json({ ok: true, state: getScopedStateForUser(dbManager.getDb(), _req.user) });
  });

  app.post('/api/admin/test-conflict/:listingId', requireAuth, requireRole('admin'), async (req, res) => {
    const out = await dbManager.mutate((prev) => {
      const check = testDoubleAllocationGuardAction(prev, req.params.listingId);
      return { ...check, db: check.state };
    });
    res.json({
      ok: out.ok,
      errorType: out.errorType,
      message: out.message,
      state: getScopedStateForUser(dbManager.getDb(), req.user),
    });
  });

  // Server-side background coordination loop (ticks 1 min every 60s for live reminders/deadlines)
  if (enableBackgroundClock) {
    const timer = setInterval(() => {
      dbManager
        .mutate((prev) => ({
          ok: true,
          db: advanceSimulationTimeAction(prev, 1),
        }))
        .catch(() => {});
    }, 60 * 1000);
    timer.unref?.();
  }

  // Serve built React frontend when dist/ exists
  const distDir = path.resolve('dist');
  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return { app, dbManager };
}

// Start HTTP server when run directly
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  const PORT = Number(process.env.PORT) || 3001;
  const { app } = createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShareAplate server running on http://0.0.0.0:${PORT}`);
  });
}
