# Phase 2 (P1) API — backend

All routes are under `/api`, need a JWT (`Authorization: Bearer <token>`), and
return JSON. Roles: **admin**, **manager**, **cashier** (cashier = any signed-in
user where noted as `any`). Errors are `{error: "..."}` with HTTP 400/401/403/
404/409/503 as appropriate. Money is a number with 2 decimals; dates are
`YYYY-MM-DD`; timestamps are UTC `YYYY-MM-DD HH:MM:SS`.

Migrations added: `006_purchase_orders` (purchase_orders,
purchase_order_items, supplier_payments, suppliers.address),
`007_stocktake_batch` (products.batch_no/expiry_date,
customers.address/note/active, stocktakes, stocktake_items),
`008_payments` (payment_attempts, sales.reconciliation_status).
Old migrations were not changed. `render.yaml` and the DB provider are untouched.

## Pagination + search (all list endpoints below)

Query params: `q` (search text), `limit` (default per endpoint, max 1000),
`offset` (default 0). The body stays a JSON **array** (old frontend compatible);
the total count is in the `X-Total-Count` response header.

| Endpoint | Default limit | `q` searches |
|---|---|---|
| `GET /api/products` | 1000 | name, sku, barcode |
| `GET /api/customers` | 500 | name, phone |
| `GET /api/sales` | 100 | invoice, customer name |
| `GET /api/suppliers` | 500 | name, phone |
| `GET /api/coupons` | 500 | code |
| `GET /api/giftcards` | 200 | code |
| `GET /api/expenses` | 500 | title, category (plus `from`/`to` date filters as before) |

Notes for the frontend agent:

- The Sell screen still slices the fetched product list to 300 rows client-side
  (`Sell.jsx`). That 300 cap is a **display** cap only: when the user types a
  search term, call `GET /api/products?q=...` and the server returns matching
  rows (up to `limit`, default 1000), so the cap no longer hides search results.
  To show more than 300 unsorted rows, page with `limit`/`offset`.
- `GET /api/customers` now excludes soft-deleted customers (`active=0`).
- `GET /api/products` now also returns `batch_no` and `expiry_date` per product.

## 1. Purchase orders

- `POST /api/purchase-orders` (admin/manager)
  Body: `{supplierId, items: [{id, qty, cost, batchNo?, expiryDate?}], note?, expectedDate?}`
  → `{id, poNumber, total}`. Status starts `draft`.
- `GET /api/purchase-orders?q=&limit=&offset=` (admin/manager) — paginated, `X-Total-Count`.
  Row: `{id, po_number, supplier_id, supplier_name, status, total, note, expected_date, created_at, received_at}`.
- `GET /api/purchase-orders/:id` (admin/manager) — order + `items: [{id, product_id, product_name, sku, qty, received_qty, cost, batch_no, expiry_date}]` + supplier name/phone.
- `PUT /api/purchase-orders/:id/status` (admin/manager) — Body `{status}`.
  Allowed: `draft → ordered | cancelled`, `ordered → cancelled`.
  `received` is **not** set here (409/400); use the receive endpoint.
- `POST /api/purchase-orders/:id/receive` (admin/manager) — PO must be `ordered`.
  Body: `{paid?: number, items?: [{productId, qty, cost?, batchNo?, expiryDate?}]}`.
  Omitting `items` receives everything still outstanding at the PO cost.
  Effects (one transaction): stock += qty, `products.cost` = latest cost,
  `products.batch_no`/`expiry_date` updated when given, a legacy
  `purchases` + `purchase_items` row is written (so old purchase reports keep
  working), `suppliers.due += total - paid`. Status becomes `received`
  (with `received_at`) when nothing is left outstanding, otherwise stays
  `ordered`. → `{id (purchase id), poId, total, paid, status}`.

## 2. Suppliers

- `PUT /api/suppliers/:id` (admin/manager) — Body `{name?, phone? (null clears), address? (null clears)}` → `{ok:1}`.
- `GET /api/suppliers/:id/ledger` (admin/manager) →
  `{supplier, due, totals: {purchased, paid, due}, purchases: [{id, total, paid, created_at, items: [{product_id, product_name, qty, cost}]}], payments: [{id, amount, method, note, paid_by, paid_by_name, created_at}]}`.
  `POST /api/suppliers/:id/pay` now also records a `supplier_payments` row
  (optional `method` cash/card/bkash/nagad/bank, `note`).
- `DELETE /api/suppliers/:id` (admin/manager) — 409 while `due > 0` or an open
  purchase order (`draft`/`ordered`) exists. Past purchases keep working
  (their `supplier_id` becomes NULL).

## 3. Expenses

- `PUT /api/expenses/:id` (admin/manager) — Body `{title?, amount?, category?, date?}` → `{ok:1}`.

## 4. Customers

- `PUT /api/customers/:id` (any signed-in user) — Body
  `{name?, phone? (null clears, unique → 409), address? (null clears), note? (null clears)}` → `{ok:1}`.
- `DELETE /api/customers/:id` (admin/manager) — **Soft delete** (`active=0`).
  409 while `due > 0`, `points > 0`, or store-credit balance `> 0`.
  Decision: hard delete is impossible whenever financial history exists
  (`due_payments`, `points_ledger`, `credit_ledger` are `ON DELETE RESTRICT`),
  so the row is kept and hidden from lists instead. The customer stays
  usable in old sales history.
- `POST /api/customers/merge` (admin/manager) — Body `{fromId, toId}`.
  Moves due, points, sales, due_payments, points_ledger, credit_ledger,
  store_credits and exchange_vouchers from `from` to `to` in one transaction,
  then soft-deletes `from`. → `{ok:1, from, to, dueMoved, pointsMoved}`.
  Note: `credit_ledger.balance_after` values are historical snapshots and are
  not rewritten.
- `GET /api/customers/:id/detail` (admin/manager) →
  `{customer, sales (latest 50), dueAgeing: {buckets, sales}, pointsLedger (100), creditLedger (100), duePayments (100)}`.

## 5. NBR VAT

- `GET /api/vat-settings` / `PUT /api/vat-settings` (admin for PUT) — now also
  `{bin: string (max 30, default ''), inclusive: boolean (default false)}`.
  `bin` is the shop's NBR BIN number. `inclusive` is stored only: the
  calculation is still exclusive (VAT added on top of price), exactly as
  before. Partial updates work; unknown keys still 400.
- `GET /api/receipt-settings` / `PUT /api/receipt-settings` (admin for PUT) —
  new boolean `showBin` (default `false`). The receipt itself renders the BIN
  when `showBin` is true and a BIN is set; the BIN value comes from
  `GET /api/vat-settings` → `bin`. Frontend: show the BIN line in the receipt
  header (see `receipt.js` contract below) and add a `showBin` checkbox plus a
  BIN field in the VAT settings screen.
- `GET /api/reports/vat?from=YYYY-MM-DD&to=YYYY-MM-DD` (admin/manager) →
  `{from, to, totalSales, taxable, exempt, outputVat, exchangeReturnedValue, exchangeReturnedVat, netVat, byRate: [{rate, base, vat}]}`.
  - `taxable`/`exempt`: line bases (`price × qty`, discount-adjusted) split by
    whether the line carried VAT; `outputVat` = sum of sale VAT.
  - `exchangeReturnedVat`: pro-rata VAT slice of exchanged lines
    (`sale_items.vat × returnedQty / soldQty`); `netVat = outputVat − exchangeReturnedVat`.
  - `byRate` groups taxable lines by their implied rate (the shop has one VAT
    rate, so normally a single bucket).

## 6. Stocktake, batch, expiry

- `POST /api/products/:id/batch` (admin/manager) — Body
  `{batchNo?, expiryDate? (YYYY-MM-DD, null clears)}` → `{ok:1}`.
  `POST /api/purchases` items also accept `batchNo`/`expiryDate` per item.
- `POST /api/stocktakes` (admin/manager) — Body `{note?}` → `{id, status:'open'}`.
- `POST /api/stocktakes/:id/count` (admin/manager) — Body
  `{productId, countedQty}` → `{ok:1, systemQty, countedQty, difference}`.
  `systemQty` is snapshotted from current stock at count time; recounting the
  same product overwrites the earlier count.
- `POST /api/stocktakes/:id/complete` (admin/manager) — applies every
  difference to stock, writes one `stocktake_adjust` audit entry per changed
  product, marks the stocktake `completed`. → `{ok:1, items, adjusted}`.
  Completing or counting a non-open stocktake is 409.
- `GET /api/stocktakes` (admin/manager) — paginated, `X-Total-Count`;
  row includes `items` (count) and `started_by_name`.
- `GET /api/stocktakes/:id` (admin/manager) — stocktake +
  `items: [{product_id, product_name, sku, system_qty, counted_qty}]`.
- `GET /api/reports/stock-valuation` (admin/manager) →
  `{total, products: [{id, name, sku, barcode, stock, cost, value (= stock×cost), batch_no, expiry_date, category}]}`.
- `GET /api/reports/expiring?days=30` (admin/manager, 1–365) →
  `{days, today, products: [{id, name, sku, stock, cost, batch_no, expiry_date, daysLeft}]}` (negative `daysLeft` = already expired).
- `GET /api/reports/dead-stock?days=90` (admin/manager, 1–3650) — products with
  `stock > 0` and no completed sale in the last N days (never-sold included).
  Row: `{id, name, sku, stock, cost, value, category}`.
- `GET /api/reports/fast-moving?from=&to=&limit=20` (admin/manager; default
  last 30 days) — `[{product_id, name, qty, revenue}]` by quantity sold.

## 7. Due ageing

- `GET /api/reports/due-ageing?type=customer` (admin/manager, default) →
  `{type:'customer', totals: {0-30, 31-60, 61-90, 90+}, customers: [{id, name, phone, due, buckets, unaged, oldestSale}]}`.
- `GET /api/reports/due-ageing?type=supplier` (admin/manager) →
  `{type:'supplier', totals, suppliers: [{id, name, phone, due, buckets, unaged}]}`.
- `GET /api/reports/due-ageing/:customerId` (admin/manager) →
  `{customer, due, buckets, sales: [{saleId, invoice, date, total, paidAtSale, remaining, ageDays, bucket}], payments}`.
- Method: per due sale (`method='due'`, oldest first), remaining =
  `total − paid at sale`, with `due_payments` allocated FIFO against the
  oldest sales. `unaged` is due that has no due-sale row left to age (folded
  into the `90+` bucket and reported separately).

## 8. Exchange receipt

- `GET /api/exchange/:id/receipt` (admin/manager) →
  ```json
  {
    "exchange": {"id": 1, "code": "EX-...", "createdAt": "…", "processedBy": "admin", "reason": null},
    "sale": {"id": 1, "invoice": "INV-…", "customer": "Karim", "customerId": 3, "total": 110, "createdAt": "…"},
    "returnedItems": [{"saleItemId": 1, "productId": 5, "name": "Soap", "qty": 1, "unitValue": 110, "condition": "unused_original"}],
    "replacements": [{"productId": 6, "name": "Shampoo", "qty": 1, "unitPrice": 100}],
    "totals": {"returnedValue": 110, "replacementValue": 110, "rounding": 0},
    "topUp": {"extraPaid": 0},
    "credit": {"mode": "store_credit|voucher|no_credit|none", "value": 0, "code": "SC-…|EX-…|null", "balance": 0, "expiresAt": "…|null"},
    "dueAdjusted": 0
  }
  ```
  Frontend (`receipt.js`, next phase): render this like a sale receipt —
  header from receipt settings, returned items as negative lines, replacements
  as positive lines, then `topUp.extraPaid` (cash collected), `credit` (code +
  value, when `mode` is `store_credit`/`voucher`), and `dueAdjusted` (amount
  taken off the customer's due) as footer lines. `credit.balance` is the
  remaining balance of the issued credit/voucher at read time.

## 9. Payment gateway (scaffold — no live integration)

`backend/gateway.js`: `config()` reads `GATEWAY_PROVIDER` (`bkash`|`nagad`|`none`),
`GATEWAY_ENABLED` (`1` = on), `GATEWAY_SANDBOX` (`0` = production). Default:
off. `initiatePayment()` and `handleCallback()` return `{ok:false, error}`
until a provider is configured **and** its integration point is implemented
(signature verification in `verifySignature()` always returns `false` until a
signing secret is configured). Manual bKash/Nagad sales are unchanged.

- `POST /api/payments/initiate` (admin/manager) — Body
  `{provider?: 'bkash'|'nagad', amount, saleId?, orderRef?}`. Records a
  `payment_attempts` row, then 503 while the gateway is disabled.
- `POST /api/payments/webhook/:provider` (**no auth** — providers cannot sign
  in; trust comes only from the signature check) → 503 while disabled.
- `GET /api/payments/attempts` (admin/manager) — paginated, `X-Total-Count`.
  Row: `{id, sale_id, invoice, provider, amount, status, reference, detail, created_at}`.
- `POST /api/sales/:id/reconcile` (admin/manager) — Body
  `{status: 'pending'|'verified'|'manual'|'failed'}` → `{ok:1, status}`.
- `sales.reconciliation_status` is set at sale time: `'manual'` for
  `bkash`/`nagad` (manual MFS), `'pending'` otherwise.

Credentials needed to go live (see README, "Phase 2 (v15 P1)" section):
bKash username/password/app key/app secret; Nagad merchant ID/key.

## 10. Notifications (scaffold — sending off by default)

`backend/notify.js`: templates `due_reminder`, `offer`, `digital_receipt`
(`render(template, vars)`), `send()` returns `{sent:false, reason}` until
`NOTIFY_ENABLED=1` **and** a provider is configured. No provider key is
hardcoded anywhere.

- `POST /api/notify/due-reminder` (admin only) — Body
  `{customerId?, dryRun? (default true), channel?: 'sms'|'whatsapp'}` →
  `{enabled, dryRun, channel, sent, preview: [{customerId, name, phone, due, message}], note?}`.
  With `dryRun: true` (or when disabled) nothing is sent; `preview` shows
  exactly what would be sent. Customers without a phone number are skipped.
  Only customers with `due > 0` are included.

## What is NOT done / known gaps

- No frontend screens were built for any of this (next phase). The only
  frontend change is `frontend/src/vat.js`: `vatDefaults` gained `bin: ''` and
  `inclusive: false` so the existing backend/frontend VAT-defaults test keeps
  passing.
- VAT `inclusive: true` does not change any calculation yet (stored only).
- Soft-deleted customers can still be selected by id in the old sale flow
  (`POST /api/sales` does not check `customers.active`); the list hides them.
- Due ageing is FIFO by due sale; a due balance with no surviving due-sale row
  is reported as `unaged` (folded into `90+`).
- Tests need a running PostgreSQL (`TEST_DATABASE_URL`); this VM has none,
  so the new tests could not be executed here (see report).
