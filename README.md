# GRIINCOM ONE — interactive prototype

**Integrated Operations, Production & Resource Management Platform** for Griincom Innovate Ltd.
*One organisation. One system. Connected operations.*

A working, front-end-only prototype. It follows the whole chain from waste source to farmer: collection, weighing, raw stock, production batches, quality control, finished stock, orders, dispatch, beneficiary distribution and reports. Everything runs in the browser.

> **Demo data.** Every figure, price, ratio and quality parameter is illustrative and editable. None of it is a live company record. Payments are simulated (no M-Pesa or bank connection). Data is kept in this browser's `localStorage` (key `griincom-one-prototype-v1`). That is a demonstration store, not production security.

## Run it

Requires Node.js 20 or later.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and build a static site into `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run typecheck` | TypeScript, no output |
| `npm run lint` | ESLint |
| `npm test` | Vitest: workflow, data-integrity and persistence tests |

`dist/` is a plain static site with relative paths and hash routing. It can be hosted from any folder on any static host, with no server configuration.

## Using the prototype

- **Explore the Griincom ONE workflow** (on the Overview page or in the welcome dialog) starts a 12-step guided walkthrough. It goes from an incoming collection to the management reports.
- **Switch role** from your name in the top bar. Each role (Administrator, Management, Operations, Production, Quality, Stores, Field Officer) sees and can do only what its permissions allow. The service layer enforces the same permissions.
- **Reset demo data** is under *Administration › Demo data*, and in the Help panel. It asks for confirmation, then restores the original scenario. The same page downloads a JSON backup and restores one.

## How it is built

- React 19, TypeScript, Vite, Tailwind CSS 4, Zustand + Immer, Recharts, react-router (hash routing).
- `src/services/` holds the business rules as pure functions `(db, ctx, input)`. Every change runs inside one Immer transaction, so a failed action never leaves stock half-updated. Lot balances are derived from the stock-movement ledger, not stored separately.
- `src/store/persistence.ts` contains the storage adapter. It is the single place to swap `localStorage` for a real API later.
- `src/data/seed.ts` builds the Kenyan demonstration scenario by replaying it through the same services, so the seed obeys the same rules as user actions.
- `src/features/<module>/` holds the pages and forms for each module.
- `src/tests/` contains service-level workflow tests, store persistence/reset tests, and a seed consistency check.

## Before production

This is a prototype. A production system would need a real backend and database, authentication and audit-grade access control, real payment integration (if wanted), backups, and Griincom's own products, prices, quality specifications and process data in place of the demonstration values.
