# Architecture

Diagrams are Mermaid; they render on GitHub and in VS Code with a Mermaid preview extension.

## Overview

One Next.js 16 App Router application. Pages are server components that call query functions in `src/lib/*`; writes are server actions. Data lives in one SQLite file opened through Node's built-in `node:sqlite`.

- `src/lib/db/index.ts` keeps one cached connection (WAL mode, foreign keys on, 5 s busy timeout), applies `schema.sql` (every statement is `IF NOT EXISTS`) and seeds an empty database. `src/instrumentation.ts` triggers this at server start.
- `node:sqlite` is synchronous. Because of that, transaction handlers must not `await`, or another request's writes could land inside the open transaction. `defineAction` throws if a handler returns a Promise.
- Money is integer paise. Document numbers come from the `sequences` table, per name and year (`INV-2026-0001`).
- Stock is always changed through `moveStock` (`src/lib/db/stock.ts`), which updates `products.stock_qty`, appends a `stock_movements` row, and refuses to go below zero.

## Data model

Main tables only. Types are abbreviated; money columns are paise. Full definitions and CHECK constraints are in `src/lib/db/schema.sql`.

```mermaid
erDiagram
    users ||--o{ enquiries : "assigned_to"
    customers ||--o{ enquiries : has
    products |o--o{ enquiries : "interest"
    enquiries ||--o{ followups : has

    customers ||--o{ quotations : receives
    quotations ||--o{ quotation_items : has
    quotations |o--o{ sales_orders : "converted to"
    sales_orders ||--o{ sales_order_items : has
    customers ||--o{ invoices : billed
    sales_orders |o--o{ invoices : "invoiced as"
    quotations |o--o{ invoices : "optional link"
    invoices ||--o{ invoice_items : has
    invoices ||--o{ payments : "paid by"
    invoices ||--o{ sales_returns : "returned against"
    invoices |o--o{ warranties : starts

    categories ||--o{ products : groups
    suppliers |o--o{ products : "default supplier"
    products ||--o{ machine_units : "serialized units"
    products ||--o{ stock_movements : ledger
    products ||--o{ invoice_items : sold
    machine_units |o--o{ invoice_items : "chassis sold"
    machine_units ||--o{ warranties : covered

    suppliers ||--o{ purchase_orders : supplies
    purchase_orders ||--o{ purchase_items : has
    products ||--o{ purchase_items : ordered
    purchase_orders ||--o{ purchase_invoices : "billed by"
    purchase_orders ||--o{ supplier_payments : "paid by"

    customers ||--o{ service_jobs : requests
    machine_units |o--o{ service_jobs : "serviced"
    service_jobs ||--o{ service_parts : uses
    products ||--o{ service_parts : "part"

    forecast_runs ||--o{ forecast_results : "one row per model"

    users {
        int id PK
        text email UK
        text role "admin manager sales inventory service accounts"
        int active
        int must_change_pw
        int failed_logins
        text locked_until
    }
    customers {
        int id PK
        text name
        text phone
        text district
        text state
        real land_acres
        text farmer_type
    }
    enquiries {
        int id PK
        int customer_id FK
        int product_id FK
        text status "new contacted quoted won lost"
    }
    products {
        int id PK
        text sku UK
        int category_id FK
        int supplier_id FK
        int base_price
        real gst_rate
        int serialized
        int stock_qty
        int reorder_level
        int safety_stock
        int lead_time_days
        int purchase_price
        int warranty_months
    }
    machine_units {
        int id PK
        int product_id FK
        text chassis_no UK
        text status "in_stock reserved sold in_service"
    }
    quotations {
        int id PK
        text no UK
        int customer_id FK
        text status "draft sent accepted rejected expired converted"
        int total
    }
    sales_orders {
        int id PK
        text no UK
        int quotation_id FK
        text status "draft confirmed invoiced cancelled"
        int total
    }
    invoices {
        int id PK
        text no UK
        int customer_id FK
        int sales_order_id FK
        int total
        int paid
        text status "unpaid partial paid cancelled"
        text delivery_status
        text sale_type "cash credit finance"
        text district
    }
    invoice_items {
        int id PK
        int invoice_id FK
        int product_id FK
        int machine_unit_id FK
        int qty
        int rate
        real gst_rate
    }
    payments {
        int id PK
        int invoice_id FK
        int amount
        text mode "cash upi bank cheque finance"
    }
    warranties {
        int id PK
        int machine_unit_id FK
        int invoice_id FK
        text start
        text end
    }
    purchase_orders {
        int id PK
        text no UK
        int supplier_id FK
        text status "draft ordered received cancelled"
        text source "manual reorder_recommendation"
        int total
        int paid
    }
    purchase_items {
        int id PK
        int po_id FK
        int product_id FK
        int qty
        int unit_cost
    }
    stock_movements {
        int id PK
        int product_id FK
        int qty_delta
        text type "opening purchase sale transfer return adjustment service_use"
    }
    service_jobs {
        int id PK
        text job_no UK
        int customer_id FK
        int machine_unit_id FK
        text type "paid warranty free_service"
        text status "received inspection in_progress waiting_parts completed delivered"
    }
    forecast_runs {
        int id PK
        text scope_type "category product"
        int scope_id
        int horizon_months
        text selected_model
        text train_end_month
    }
    forecast_results {
        int id PK
        int run_id FK
        text model "ma ses holt_winters arima sarima"
        real mae
        real rmse
        real mape
        int is_selected
    }
```

Tables without a box: `settings` (key/value dealer details), `sequences` (document counters), `audit_log`, `supplier_products` (supplier to product, many-to-many), `stock_transfers`, `expenses`. `sales_returns`, `purchase_invoices` and `supplier_payments` appear only as links.

Notes:

- `audit_log` has no foreign key on `user_id` (it stores `user_name` too) and two triggers abort any UPDATE or DELETE, so it is append-only.
- `forecast_runs.scope_id` points to a category or a product depending on `scope_type`; it is not a foreign key.
- `invoices.district` is copied from the customer at invoice time so reports and forecasts can filter by region.

## Request flow

### Reading a page

```mermaid
flowchart LR
    B[Browser] --> P["proxy.ts<br/>no cookie: redirect to /login"]
    P --> PG["page.tsx (server component)"]
    PG --> RP["requirePerm(perm)<br/>auth.ts"]
    RP -->|no valid session| L["redirect /login"]
    RP -->|must change password| PW["redirect /account/password"]
    RP -->|role lacks perm| F["403 page"]
    RP -->|ok| Q["query functions<br/>src/lib/*/queries"]
    Q --> DB[("data/erp.db")]
    Q --> HTML["HTML to browser"]
```

`proxy.ts` is only a convenience redirect; it checks that the `erp_session` cookie exists, not that it is valid. The real check is `requirePerm()`, which verifies the HMAC signature and expiry, reloads the user from the database (so deactivation and role changes apply at once) and then tests `can(role, perm)`.

### Writing (server action)

Every mutation is built with `defineAction(perm, zodSchema, handler, options)` in `src/lib/action.ts`.

```mermaid
sequenceDiagram
    participant U as Browser form
    participant A as defineAction
    participant S as getSession
    participant D as SQLite
    U->>A: submit (FormData or object)
    A->>S: read cookie, load user
    S-->>A: user or null
    Note over A: no user: session expired. Pending password change: refused.<br/>can(role, perm) false: no permission
    A->>A: zod safeParse, field errors returned if invalid
    A->>D: BEGIN IMMEDIATE
    A->>A: handler(db, user, input, audit), synchronous
    A->>D: audit row (explicit audit() call, or a default row)
    A->>D: COMMIT
    A->>A: revalidatePath(...)
    A-->>U: ok + data, or error + fieldErrors
```

If the handler throws a `UserError` the transaction is rolled back and the message goes back to the form; any other error is logged and the user sees a generic message. Because the audit row is written inside the same transaction, a rolled-back change leaves no audit entry. Audit detail is JSON; keys that look sensitive are stored as `[redacted]` (`src/lib/audit.ts`).

Login/logout (`src/lib/auth-actions.ts`) and the CSV export route handlers do not use `defineAction`; route handlers call `requirePerm()` directly.

## Sales flow

```mermaid
flowchart LR
    E["Enquiry<br/>new / contacted"] -->|"quotation created from enquiry"| EQ["Enquiry: quoted"]
    EQ --> Q["Quotation<br/>draft, sent, accepted"]
    Q -->|convert| O["Sales order: draft"]
    O -->|"confirm: machine units reserved"| OC["Sales order: confirmed"]
    OC -->|"create invoice"| I["Invoice: unpaid<br/>stock out, units sold"]
    DI["Direct invoice<br/>(walk-in / cash sale)"] --> I
    I -->|"record payment"| PP["partial / paid"]
    I -->|"mark delivered"| DL["delivery_status: delivered"]
    DL --> W["Warranty rows<br/>one per serialized unit"]
    I -.->|"enquiry set to won"| EW["Enquiry: won"]
```

What each step does in `src/lib/sales/core.ts`:

| Step | Rules enforced |
|---|---|
| Quotation | GST computed per line; intra-state gives CGST + SGST (tax split in two, odd paise to SGST), inter-state gives IGST (customer state vs dealer state). Creating it from an enquiry moves an enquiry in `new` or `contacted` to `quoted`. Status moves: draft to sent/accepted/rejected, sent to accepted/rejected, accepted to rejected. |
| Convert to order | Allowed from draft, sent or accepted; only one non-cancelled order per quotation; copies the lines; quotation becomes `converted`. |
| Confirm order | Each machine unit on the order must be `in_stock`; it becomes `reserved`. |
| Cancel order | Draft or confirmed only. Reserved units go back to `in_stock`; a converted quotation goes back to `accepted`. |
| Create invoice | From a confirmed order (not yet invoiced) or directly. Each line sells its machine unit and moves stock out (`sale` movement); insufficient stock or an unavailable unit aborts the whole transaction. Finance sales need a provider and the loan cannot exceed the total; subsidy cannot exceed the total. The order becomes `invoiced`; the linked (or matching latest open) enquiry becomes `won`. |
| Payment | Amount in paise, more than 0, not above the balance; invoice status is recomputed as unpaid, partial or paid. Not allowed on a cancelled invoice. |
| Deliver | Date cannot precede the invoice date. For each serialized unit whose product has `warranty_months > 0`, a `warranties` row is created from the delivery date. |
| Cancel invoice | Only if nothing is paid and it is not delivered; restores stock and units, and puts the order back to `confirmed`. After delivery, a sales return is the route. |

## Procurement and reorder cycle

```mermaid
flowchart TD
    H["Sales history<br/>invoice_items by month"] --> FC["Forecast<br/>best of 5 models"]
    FC --> RF["Reorder formula<br/>per product"]
    ST["Stock + incoming<br/>(ordered POs)"] --> RF
    LT["Lead time + safety stock"] --> RF
    RF --> TL["Traffic light + recommended qty<br/>/reorder"]
    TL -->|"select rows, create POs"| DPO["Draft PO per supplier<br/>source = reorder_recommendation"]
    M["Manual PO"] --> DPO
    DPO -->|"mark ordered"| OPO["PO: ordered<br/>counts as incoming"]
    OPO -->|"receive goods<br/>chassis no. for serialized items"| RPO["PO: received<br/>stock + movement 'purchase'<br/>machine_units in_stock"]
    OPO --> PI["Supplier invoice recorded"]
    RPO --> PI
    PI --> SP["Supplier payment"]
    RPO --> ST
```

- Purchase order statuses: `draft`, `ordered`, `received`, `cancelled`. Cancelling is allowed for draft or ordered orders with no payment recorded.
- Receiving needs an `ordered` PO. For serialized products a unique chassis number is required for every unit; the status flip to `received` is guarded so a second receipt fails.
- Supplier invoices and payments can be recorded against ordered or received orders. A payment cannot exceed the billed amount minus what is paid; `refreshPoPayments` recomputes `paid` and each invoice's unpaid/partial/paid status, oldest first. Duplicate supplier invoice numbers for the same supplier are rejected.
- The reorder action (`reorder.createpo`) recomputes the recommendation on the server and does not trust browser values. It creates one draft PO per supplier at the product's `purchase_price`, with `expected_date` = today + the longest lead time among its lines. It refuses products with no supplier; the supplier is `products.supplier_id` or else the lowest supplier id in `supplier_products`.
- The formula, traffic-light rules and forecast inputs are in [FORECASTING.md](FORECASTING.md).

## Service flow

Job card status moves only forward: `received` to `inspection`; `inspection` to `in_progress` or `waiting_parts`; `in_progress` to `waiting_parts` or `completed`; `waiting_parts` back to `in_progress`; `completed` to `delivered`. Parts, labour and inspection notes can change only until the job is completed. Adding a part deducts stock (`service_use`); removing it restores stock. A job of type `warranty` is checked against the `warranties` table for the selected machine (`src/lib/service/constants.ts`, `jobs.ts`).

## Security model

- Stored credentials are hashed with bcryptjs (cost 10).
- The session cookie is named `erp_session` and holds `userId.sessionVersion.expiryMs.signature` (HMAC-SHA256, compared with `timingSafeEqual`). It is `httpOnly`, `sameSite=lax`, `secure` in production, and lasts 12 hours. `getSession` also compares the version with `users.session_version`, which is bumped on sign-out, on the user's own password change (the current browser gets a fresh cookie), on an admin password reset and on deactivation, so older cookies stop working everywhere. Cookies in the old three-part format fail verification (users sign in again). Older databases get the column from the idempotent migration in `migrate()` (`src/lib/db/index.ts`).
- Signing key: `AUTH_SECRET` if set, otherwise a random 32-byte key generated once and kept in `data/.auth-key` (all modes; nothing is derived from the working directory). `scripts/smoke.mjs` reads the same file.
- Demo mode (`src/lib/demo.ts`): on outside production, and in production only with `ERP_SEED_DEMO=1`. Off: only settings and one admin from `ERP_ADMIN_EMAIL` / `ERP_ADMIN_PASSWORD` (forced password change) are seeded, and the demo password and quick-fill list are never sent to the browser (`login/page.tsx` decides on the server).
- Login hardening (`src/lib/auth-actions.ts`, helpers in `src/lib/login-guard.ts`): the failed-attempt counter is incremented atomically in SQL before the password is checked; the 5th failure locks the account for 5 minutes and further parallel guesses are rejected without being checked. An in-memory throttle allows 10 attempts per 15 minutes per normalized email (unknown emails included, map size capped). Wrong password, unknown email and locked account return the same message. The post-login `next` redirect must be a same-origin path (`safeNext`).
- Audit hygiene: every string in audit detail is cut to 200 characters; a failed sign-in with an unknown email stores only the lowercased email (max 80 characters). Credential-looking keys are redacted.
- Authorization: `PERMISSIONS` in `src/lib/permissions.ts` is the only role matrix. Pages call `requirePerm`, actions go through `defineAction`, so a hidden sidebar link is never the only protection.
- Sales query helpers do not select purchase price or profit (comment in `src/lib/sales/queries.ts`). Machine-unit landed cost is only selected for roles with `catalog.edit` (`listUnits`).
- Price floor: roles without `catalog.edit` (sales staff) cannot sell a line more than `MAX_DISCOUNT_PCT_STAFF` (5%) below the product base price, in quotations (create and edit) and invoices; every role must use a rate above 0. The check is in `resolveLines` (`src/lib/sales/core.ts`); server actions always pass the acting user's role, direct library callers may omit it.
- Customers: the CSV export (`/customers/export`) needs `sales.view`, writes a `customers.export` audit row each time and only includes the Outstanding column for roles with `payments.record`. Outstanding, total billed and purchase history on the customer pages are shown only to roles with `sales.view`.
- CSV exports go through `toCsv`, which has a spreadsheet-formula guard (covered by `tests/e2e-flow.test.ts`).
