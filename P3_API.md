# Phase 4 (v15 P3) — branches / stock transfers / promotions (safe part only)

New migration: `009_branches_promotions` (runs automatically per shop schema
on server start, like the others). No new environment variable. No UI was
built for any of this; it is API + data model only.

## 1. Branches (multi-branch base model)

`branches` table: `id, name, code (unique), address, phone, is_default,
active, created_at`. The **first** branch created becomes the default
automatically; there is at most one default branch.

- `GET /api/branches` (any signed-in user) → all branches, each with
  `stock_units` (sum of its `branch_stock`).
- `POST /api/branches` (admin) — Body
  `{name, code, address?, phone?, isDefault?}` → `{id, isDefault}`.
  Duplicate `code` → 409. Cashier/manager → 403.
- `GET /api/branches/:id/stock` (any signed-in user) — paginated
  (`q`, `limit`, `offset`; total in `X-Total-Count`).
  Row: `{qty, id, name, sku, price, category}`.

**Single-stock rule (unchanged):** `POST /api/sales` still reads and writes
`products.stock` only. For the **default** branch, `branch_stock` is kept
exactly equal to `products.stock` (see `adjustBranch` in `backend/p3.js`),
so a transfer out of / into the default branch moves the selling stock too.
Stock in a **non-default** branch is tracked in `branch_stock` but is **not**
sold from yet — per-branch selling is remaining work.

## 2. Stock transfers

`stock_transfers` (`transfer_no` unique, `from_branch_id`, `to_branch_id`,
`status`: `draft → approved → completed`, or `cancelled`) +
`stock_transfer_items` (`product_id`, `qty > 0`).

- `POST /api/stock-transfers` (admin/manager) — Body
  `{fromBranchId, toBranchId, note?, items: [{productId, qty}]}` →
  `{id, transferNo, status: 'draft'}`. Same branch for both ends → 400;
  unknown product → 400; deactivated branch → 409.
- `GET /api/stock-transfers` (admin/manager) — paginated, optional
  `?status=draft|approved|completed|cancelled`. Rows include
  `from_name`, `to_name`.
- `GET /api/stock-transfers/:id` (admin/manager) — transfer + `items`
  (with `product_name`, `sku`).
- `POST /api/stock-transfers/:id/approve` (admin/manager) — draft → approved.
- `POST /api/stock-transfers/:id/complete` (admin/manager) — approved →
  completed. **This is the only step that moves stock**, in one transaction:
  the source branch loses the qty first (409 if it does not have it — for the
  default branch this is checked against `products.stock`), then the
  destination gains it. Completing twice → 409.
- `POST /api/stock-transfers/:id/cancel` (admin/manager) — draft/approved →
  cancelled; completed/cancelled → 409. Cancelling moves no stock.

## 3. Promotions (two simple rules)

`promotions` table: `id, name, type ('buy_x_get_y' | 'category_percent'),
product_id, category, buy_qty, get_qty, value (percent), active,
starts_at, ends_at, created_by, created_at`.

- `GET /api/promotions` (any signed-in user) — all promotions, with
  `product_name` for buy-X-get-Y rows.
- `POST /api/promotions` (admin/manager) — Body
  - buy-X-get-Y: `{name, type: 'buy_x_get_y', productId, buyQty, getQty,
    startsAt?, endsAt?}` — for every `(buyQty + getQty)` units of that
    product, `getQty` are free.
  - category discount: `{name, type: 'category_percent', category, value,
    startsAt?, endsAt?}` — `value`% off every line in that category.
  - Wrong/missing fields for the chosen type → 400; `value > 100` → 400;
    `startsAt > endsAt` → 400; unknown `productId` → 400.
- `PUT /api/promotions/:id/toggle` (admin/manager) → `{ok: 1, active}`.
- `POST /api/promotions/preview` (any signed-in user) — Body
  `{items: [{id, qty}]}` → `{subtotal, discount, details: [{promotionId,
  name, type, discount}]}`. Preview only: it changes no sale, coupon or
  stock. Inactive or out-of-window promotions are ignored; the discount
  never exceeds the subtotal. Pure maths lives in `applyPromotions()` in
  `backend/p3.js` (unit-tested without a database:
  `backend/test/promotions-pure.test.js`, 7 tests).

## 4. Sale-time hook point (NOT wired yet — remaining work)

Promotions are **not** applied in `POST /api/sales`. The hook point is
`backend/server.js`, in the sale handler, right after the coupon line:

```js
if (d.coupon) d.discount = r2(d.discount + await app.locals.coupon(d.coupon, sub - d.discount));
```

The rule to enforce there (same mutual-exclusion idea as store credit /
voucher): **if a sale uses a coupon, promotions are skipped entirely**; a
promotion discount must also be added to the `combinedDiscount` / cashier-10%
checks and to the VAT scaling factor `f`, exactly like the coupon discount
is today. Until that is wired and tested against a live PostgreSQL, do not
assume a promotion reduces a real bill — use `/api/promotions/preview` only.

## What is NOT done / known gaps

- No frontend screens for branches, transfers or promotions.
- Non-default branches cannot sell yet; only their `branch_stock` is tracked.
- Promotion dates are compared against the shop date (`TZ_OFFSET`, default
  Asia/Dhaka +6h); a promotion starting/ending near midnight is evaluated on
  that shop date.
- The `GET /api/sales` method/user/from/to filters added in Phase 3 were not
  verified against a live database here (no PostgreSQL on this VM).
- The Reports cashier filter depends on the admin-scoped `/api/users`
  endpoint (known Phase 3 gap, unchanged).
