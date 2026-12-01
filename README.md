# ShareAplate — FoodBridge AI

**ShareAplate** (powered by the **FoodBridge AI** coordination engine) is an intelligent surplus food redistribution platform connecting hotels, restaurants, and food donors with verified NGOs before closing time.

## Features

- **Role Portals (Demo Role Switcher)**:
  - **Hotel / Donor**: Register/manage hotel profiles, list expected surplus with preparation/closing/pickup times, confirm actual available kitchen quantities before collection, inspect explainable NGO match scores, and track allocations.
  - **NGO / Receiver**: Register/manage receiving capacity, daily requirements, and food preferences; accept, partially accept, or decline donor-initiated offers; confirm pickup with an independent food safety checklist; view donation history. (NGOs cannot directly solicit hotels.)
  - **Admin Control Tower**: Monitor city-wide surplus (pending, reserved, collected, unclaimed), inspect category allocation charts, review engine audit logs, and view clearly labelled heuristic demand/surplus estimates.
- **Explainable Rule-Based Coordination Engine**:
  - 100-point transparent scoring (proximity, food category preference, remaining capacity fit, daily unmet need).
  - Atomic double-allocation prevention & NGO daily capacity enforcement.
  - Multi-NGO partial fulfillment, automatic redistribution on decline, radius expansion (`5 → 10 → 20 → 35 km`), periodic reminders, approaching-deadline warnings, and deadline unclaimed closure.
  - Independent food safety verification (never uses AI/images to certify food edibility).
- **Interactive 10-Step Demo Walkthrough**: Built-in `Demo Guide` drawer and simulation clock controls (`+15m`, `+30m`, reset).

## Tech Stack

- React 18 + Vite
- Tailwind CSS v4
- Lucide Icons + Recharts
- Vitest + LocalStorage persistence

## Getting Started

```bash
npm install
npm run dev
```

## Testing & Build

```bash
npm test
npm run build
```
