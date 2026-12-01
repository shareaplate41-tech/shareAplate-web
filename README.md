# ShareAplate — FoodBridge AI

**ShareAplate** (powered by the **FoodBridge AI** coordination engine) is a full-stack surplus food redistribution platform connecting hotels, restaurants, and food donors with verified NGOs before closing time.

## Key Capabilities

- **Role-Based Portals & Real Multi-User Sync**:
  - **Hotel / Donor Portal**: Sign in or register a hotel/restaurant account, list expected surplus with optional food reference photos, confirm actual kitchen quantities before pickup, inspect explainable NGO match scores, and track live allocations.
  - **NGO / Receiver Portal**: Sign in or register an NGO account with daily capacity, preferences, and Bengaluru area zone; receive matched donor offers automatically; view donor reference photos; accept, partially accept, or decline offers; verify pickup safety independently. (NGOs cannot directly solicit hotels.)
  - **Operations Admin Control Tower**: Monitor city-wide surplus (pending, reserved, collected, unclaimed), inspect category charts, review engine audit logs, run conflict-guard checks, and view heuristic demand/surplus estimates (`Estimate Only`).
- **Explainable Rule-Based Coordination Engine**:
  - 100-point transparent scoring (proximity, food category preference, remaining capacity fit, daily unmet need).
  - Server-enforced atomic quantity locking, double-allocation prevention, and NGO daily capacity limits.
  - Multi-NGO partial fulfillment, automatic redistribution on decline, radius expansion (`5 → 10 → 20 → 35 km`), periodic reminders, approaching-deadline warnings, and deadline unclaimed closure.
  - Independent food safety verification (AI never certifies food edibility from photos).

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS v4, Lucide Icons, Recharts
- **Backend**: Node.js + Express (`server/server.js`), salted `scrypt` authentication, HMAC-SHA256 session tokens, persistent JSON store with atomic file writes & mutation mutex (`server/db.js`)
- **Tests**: Vitest (`src/engine/engine.test.js`, `src/store/storeActions.test.js`, `server/server.test.js`)

## Local Development

Run the backend API and frontend dev server in two terminals:

```bash
npm install
npm run dev:server
```

```bash
npm run dev
```

Or build and serve the production full-stack app in one process:

```bash
npm run build
npm start
```

## Testing

```bash
npm test
npm run build
```

## Render Deployment

Configured via `render.yaml` (`runtime: node`, `buildCommand: npm ci && npm run build`, `startCommand: npm start`, `healthCheckPath: /api/health`).
