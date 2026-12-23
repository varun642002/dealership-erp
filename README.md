# Dealership ERP

Integrated Business Management and Demand Forecasting System for Agricultural Machinery Dealerships. BCA final-year project.

A web ERP for a tractor / farm-implement dealer: customers and enquiries, machinery catalogue with chassis-level tracking, quotation to invoice to payment to delivery, stock and spares, purchasing, service job cards and warranties, accounts, reports, and a demand forecast that feeds a reorder recommendation. Everything runs from one Next.js app and one SQLite file.

Further reading: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (tables, request flow, business flows) and [docs/FORECASTING.md](docs/FORECASTING.md) (models, evaluation, reorder formula).

## Modules

The sidebar groups pages into the 10 modules below (numbers match `NAV` in `src/lib/permissions.ts`). The Accounts group is a separate, unnumbered sidebar group.

| # | Module | What it does | Routes |
|---|---|---|---|
| 1 | User & Role Management | Create/deactivate users, assign one of 6 roles, reset passwords, edit dealer settings, append-only audit log, change own password | `/login`, `/account/password`, `/admin/users`, `/admin/audit`, `/admin/settings` |
| 2 | Customer & CRM | Customer records (village, district, land acres, crops, farmer type), enquiry pipeline (new, contacted, quoted, won, lost), follow-up reminders, CSV export | `/customers`, `/customers/new`, `/customers/[id]`, `/customers/[id]/edit`, `/customers/export`, `/enquiries`, `/enquiries/new`, `/enquiries/[id]`, `/enquiries/[id]/edit`, `/followups` |
| 3 | Machinery & Products | Product catalogue (machines and spare parts), GST rate/HSN, warranty months, lead time, safety stock, supplier; serialized machine units (chassis/engine numbers); categories | `/products`, `/products/new`, `/products/[id]`, `/products/categories` |
| 4 | Sales & Invoicing | Quotations, sales orders (reserve machine units), GST invoices (CGST/SGST or IGST), cash/credit/finance sale types, subsidy fields, payments, delivery, cancellation, printable documents | `/sales/quotations` (+`/new`, `/[id]`, `/[id]/edit`), `/sales/orders` (+`/[id]`), `/sales/invoices` (+`/new`, `/[id]`, `/export`), `/sales/payments` |
| 5 | Inventory & Spares | Stock list, per-product stock ledger, low-stock list, manual adjustments, transfers between locations, customer sales returns, CSV export | `/inventory/stock` (+`/[productId]`, `/export`), `/inventory/low-stock`, `/inventory/adjustments`, `/inventory/transfers`, `/inventory/returns` |
| 6 | Procurement & Suppliers | Suppliers and the products they supply, purchase orders (draft, ordered, received, cancelled), goods receipt (adds stock, creates machine units), supplier invoices and payments | `/procurement/suppliers` (+`/new`, `/[id]`, `/[id]/edit`), `/procurement/orders` (+`/new`, `/[id]`), `/procurement/invoices` |
| 7 | Service & Job Cards | Job cards with status workflow, inspection notes, labour, spare parts (deduct stock), technician assignment, warranty check, printable job card, warranty register, service-due list | `/service/jobs` (+`/new`, `/[id]`, `/[id]/print`), `/service/warranties`, `/service/due` |
| 8 | Demand Forecasting | Monthly unit-sales history per category or product, five models compared on hold-out data, best model chosen, forecast for 1 to 12 months, runs can be saved | `/forecasting` |
| 9 | Reorder & Decisions | Per-product reorder quantity and traffic light from the forecast, lead time, safety stock and incoming orders; create draft purchase orders per supplier | `/reorder` |
| 10 | Dashboard & Reports | Role-aware dashboard; sales, inventory, service, forecast and financial reports, each with a CSV export | `/dashboard`, `/reports/sales`, `/reports/inventory`, `/reports/service`, `/reports/forecast`, `/reports/financial` (each has `/export`) |
| - | Accounts (sidebar group) | Cash book, expenses, receivables, payables | `/accounts/cash-book` (+`/export`), `/accounts/expenses`, `/accounts/receivables`, `/accounts/payables` |

## Tech stack

| Part | Choice | Why |
|---|---|---|
| Framework | Next.js 16.5.3 (App Router), React 19 | Server components read the database directly; server actions handle writes, so there is no separate API layer. |
| Language | TypeScript | Types shared between pages, actions and queries. |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`), lucide-react icons | No component library to learn. |
| Database | `node:sqlite` (built into Node 24) | Zero setup: no database server, no native build step, no driver package. The database is one file, `data/erp.db`. |
| Validation | zod | One schema per action, field errors returned to the form. |
| Passwords / sessions | bcryptjs (cost 10) and an HMAC-signed cookie | Pure JavaScript hashing (no native build); no session table or auth library. |
| Forecasting | Written from scratch in `src/lib/forecasting` | No statistics library; every formula is readable code. See the forecasting doc. |
| Tests | `node --test` (Node's built-in runner) | No test framework dependency. |

Money is stored as integer paise everywhere. Dates are ISO text.

## Quick start

Requires Node 24 or newer (`node:sqlite`; the tests and `scripts/smoke.mjs` were run on Node 24.18).

```bash
npm install
npm run dev
```

Open http://localhost:3000 (the default `next dev` port) and sign in.

On first start the server creates `data/erp.db`, applies `src/lib/db/schema.sql` (and adds any missing columns to an older database), and, if the `users` table is empty and demo mode is on (see below), seeds demo data in one transaction: users, dealer settings, catalogue, suppliers, customers, enquiries, 36 months of synthetic invoices (2024-01 to 2026-12), service jobs, expenses and payments. To start again from scratch, stop the server and run `npm run db:reset`; the next start re-seeds.

### Demo mode

Demo mode is on whenever `NODE_ENV` is not `production` (`npm run dev`), and in production only when `ERP_SEED_DEMO=1`. In demo mode the first start seeds the six demo users and sample data, and the login page shows the one-click fill panel. The demo password is only sent to the browser in demo mode. To run `npm run build && npm start` as a demo, copy `.env.example` to `.env.local` (it sets `ERP_SEED_DEMO=1`).

For a real deployment remove `ERP_SEED_DEMO` and set `ERP_ADMIN_EMAIL` and `ERP_ADMIN_PASSWORD` before the first start. Only dealer settings and one administrator (who must change the password at first sign-in) are created; no sample catalogue, customers or transactions. If those two variables are unset, no user is created and a one-line instruction is logged. The variables are only read while the `users` table is empty.

### Demo logins

All six seeded users (demo mode only) share the password `Demo@123`.

| Role | Email | Name |
|---|---|---|
| Administrator | admin@demo.in | Arun Kumar |
| Dealer/Manager | manager@demo.in | Meenakshi Sundaram |
| Sales staff | sales@demo.in | Karthik Rajan |
| Inventory staff | inventory@demo.in | Ravi Shankar |
| Service staff | service@demo.in | Senthil Murugan |
| Accounts staff | accounts@demo.in | Lakshmi Priya |

Five failed sign-ins lock an account for 5 minutes (the attempt is counted before the password is checked, so parallel guesses cannot outrun the lock), and each email address, known or not, is also throttled to 10 attempts per 15 minutes per server process. Wrong password, unknown email and locked account all show the same message. Sessions last 12 hours; signing out, changing your own password, an admin password reset and deactivating a user invalidate that user's existing sessions on all devices (`users.session_version`). Users created or reset by an admin must change their password at first sign-in; the seeded demo users do not.

### Environment

| Variable | Default | Effect |
|---|---|---|
| `AUTH_SECRET` | none | Cookie signing key, 16+ characters. If unset, in every mode a random 32-byte key is generated once and saved to `data/.auth-key` (owner-only file) and reused. |
| `ERP_SEED_DEMO` | unset | `1` turns demo mode on in production (demo users, sample data, login quick-fill). Outside production demo mode is always on. Remove for a real deployment. |
| `ERP_ADMIN_EMAIL`, `ERP_ADMIN_PASSWORD` | unset | Real deployment (demo mode off): the first administrator, created on first start with a forced password change. |
| `ERP_DB_PATH` | `data/erp.db` | Path of the SQLite file. The tests set it to a temp file; `scripts/smoke.mjs` reads it too. |
| `ERP_INSECURE_COOKIES` | unset | Set to `1` to drop the `Secure` cookie flag when running `npm start` over plain http. |

## Scripts

From `package.json`:

| Command | Does |
|---|---|
| `npm run dev` | `next dev` |
| `npm run build` | `next build` |
| `npm start` | `next start` (needs a build first) |
| `npm run lint` | `eslint .` |
| `npm test` | `node --test "tests/**/*.test.ts"` |
| `npm run db:reset` | Deletes `data/erp.db`, `data/erp.db-wal` and `data/erp.db-shm` |
| `node scripts/smoke.mjs [baseUrl]` | HTTP smoke test (not an npm script); see Testing |

## Project structure

```
erp/
  scripts/smoke.mjs          HTTP smoke test against a running server
  tests/                     node:test suites (one per area, plus e2e-flow)
  src/
    proxy.ts                 redirects to /login when the session cookie is absent (not the security check)
    instrumentation.ts       opens, migrates and seeds the database at server start
    app/
      login/                 sign-in page
      (app)/                 every signed-in page; each folder = one module area
        <area>/page.tsx      server component, starts with requirePerm(...)
        <area>/actions.ts    server actions built with defineAction
        <area>/export/route.ts   CSV downloads
    components/              UI by module (sales, inventory, forecasting, dashboard, ...)
    lib/
      permissions.ts         roles, permission matrix, sidebar NAV
      auth.ts, auth-actions.ts   session cookie, requirePerm, login/logout, lockout
      action.ts              defineAction: auth -> permission -> zod -> transaction -> audit
      audit.ts               append-only audit rows, secrets redacted
      db/                    node:sqlite wrapper, schema.sql, stock.ts, seed/
      sales/ crm/ products/ inventory/ procurement/ service/ accounts/ reports/ dashboard/
      forecasting/           models, evaluation, series extraction, store
      reorder/               formula, recommendations, draft-PO creation
      gst.ts, money.ts, numbering.ts   tax maths, paise formatting, document numbers (e.g. INV-2026-0001)
```

## Permissions

Defined in `PERMISSIONS` in `src/lib/permissions.ts`. Every page and route handler calls `requirePerm(...)` first (signed out goes to `/login`, wrong role gets a 403 page). `defineAction` repeats the check for every write. x = allowed.

| Permission | admin | manager | sales | inventory | service | accounts |
|---|---|---|---|---|---|---|
| `users.manage` | x | | | | | |
| `settings.edit` | x | | | | | |
| `audit.view` | x | x | | | | |
| `catalog.view` | x | x | x | x | x | x |
| `catalog.edit` | x | x | | x | | |
| `stock.adjust` | x | x | | x | | |
| `purchases.manage` | x | x | | x | | |
| `suppliers.manage` | x | x | | x | | |
| `customers.view` | x | x | x | x | x | x |
| `customers.edit` | x | x | x | | x | |
| `enquiries.manage` | x | x | x | | | |
| `sales.view` | x | x | x | x | | x |
| `sales.create` | x | x | x | | | |
| `payments.record` | x | x | | | | x |
| `expenses.manage` | x | x | | | | x |
| `service.manage` | x | x | | | x | |
| `service.view` | x | x | x | x | x | |
| `reports.sales` | x | x | x | | | x |
| `reports.stock` | x | x | | x | | |
| `reports.service` | x | x | | | x | |
| `reports.financial` | x | x | | | | x |
| `forecast.view` | x | x | x | x | | x |
| `forecast.run` | x | x | | x | | |
| `reorder.view` | x | x | | x | | |
| `reorder.createpo` | x | x | | x | | |

Pages using a permission (for orientation): `sales.view` gates quotation/order/invoice pages, `/inventory/returns`, the customers CSV export and the money figures on customer pages; `sales.create` gates creating quotations and invoices and the order/delivery/cancel actions; `payments.record` gates `/sales/payments`, `/accounts/receivables` and recording a customer payment; `expenses.manage` gates cash book, expenses and payables; `stock.adjust` also gates recording a sales return and transfers (the transfers page itself needs `catalog.view`). The dashboard needs only a signed-in user and shows the sections the role may see.

## Testing

Unit and integration tests (no server needed; each suite uses its own temp database):

```bash
npm test
```

At the last run: 120 tests, all passing. Suites: `auth` (session cookie format, migration, demo seeding), `crm`, `e2e-flow` (quotation to order to invoice to payment to delivery to warranty to service job; low stock to reorder to draft PO to received), `forecasting` (models, metrics, fold planning, model selection), `gst`, `login-guard` (safe redirect, throttle), `procurement`, `products`, `reorder` (formula, worked example, traffic light, forecast basis), `sales`, `seed-sales`, `service`.

HTTP smoke test: signs in as each of the 6 roles with a self-signed session cookie and requests every page and CSV export under `src/app/(app)`. It checks that the response is 200 or 403 as `requirePerm(...)` in that page's source says, that sidebar links never lead to a 403, and fails on any 5xx. It needs a running server and an already created database.

```bash
npm run dev -- -p 3100
# in a second terminal, from erp/
node scripts/smoke.mjs                 # default http://localhost:3100
node scripts/smoke.mjs http://localhost:3100 --verbose
```

Run it from `erp/` with the same `AUTH_SECRET` as the server, or with none: it then reads the server's key from `data/.auth-key`, so start the server once first. The cookies it signs include each user's `session_version`. It exits 1 on any problem.

## Known limitations

- The dashboard monthly-revenue KPI and the CRM outstanding figures (customer list, customer page, customers CSV) are not netted for sales returns; the sales report and receivables are.
- Stock transfers are log-only: they do not move quantities between locations.
- The login throttle is in memory, per server process and reset on restart; the account lockout is stored in the database.
- Forecasting: ARIMA and SARIMA are simplified (conditional sum of squares, small order grid), not a port of statsmodels or R. No prediction intervals. The seeded sales history is synthetic. Details in [docs/FORECASTING.md](docs/FORECASTING.md).
- The forecast uses only the dealer's own invoiced units per month. Rainfall, crop prices, subsidy announcements or promotions are not inputs.
- Stock is one pool per product (`products.stock_qty`). A stock transfer between locations is logged but does not change per-location quantities, because locations are not stored.
- Quotation "expired" is a display state derived from `valid_until`; nothing writes it to the database.
- Service-due is date based (180-day interval); no engine-hour data is stored.
- A cancelled invoice is only possible when it has no payment and is not delivered; after delivery use a sales return.
- Single dealer (one set of settings), no multi-branch accounting, no online payments, no email/SMS.
- The database is one SQLite file with one shared synchronous connection. Fine for a demo or small dealer; not designed for many concurrent users.
- Seed dates are fixed to 22 Dec 2026. If you run the app on a later date without recording new invoices, the forecast series is padded with zero months up to the last complete month, which lowers forecasts.
- `npm run build` and `npm run lint` are provided but were not run while writing this documentation.
