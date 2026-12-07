// Pure, unit-testable Sell maths (extracted from Sell.jsx so Vitest can cover it
// without rendering React). Mirrors backend rounding.js / frontend rounding.js
// and vat.js exactly — keep all three in sync when changing a rule.
import { roundingFor } from './rounding.js';
import { vatRate } from './vat.js';

export const r2 = n => Math.round(n * 100) / 100;

/** Totals for a cart. lines: [{price, qty, id}], opts: {disc, couponDisc, loyaltyDiscount, vatRule, roundRule, method, gift, creditBalance, voucherBalance} */
export function calcTotals(lines, opts = {}) {
  const sub = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const disc = Math.max(0, Number(opts.disc) || 0);
  const cd = Math.max(0, Number(opts.couponDisc) || 0);
  const loyaltyDiscount = Math.max(0, Number(opts.loyaltyDiscount) || 0);
  const base = Math.max(0, sub - disc - cd - loyaltyDiscount);
  const f = sub ? base / sub : 0;
  const vat = lines.reduce((a, l) => a + r2(l.price * l.qty * vatRate(opts.vatRule || { enabled: false, rate: 0, exempt: [] }, l.id) / 100 * f), 0);
  const exact = r2(base + vat);
  const roundBy = roundingFor(exact, opts.roundRule || { enabled: false }, opts.method || 'cash');
  const total = r2(exact + roundBy);
  const giftUse = Math.min(Number(opts.gift) || 0, total);
  const creditUse = Math.min(Number(opts.creditBalance) || Number(opts.voucherBalance) || 0, total - giftUse);
  return { sub: r2(sub), base: r2(base), vat: r2(vat), exact, roundBy, total, giftUse, creditUse, due: r2(total - giftUse - creditUse) };
}

/** Cashier manual-discount cap: 10% of subtotal; manager/admin: whole subtotal. */
export function discountCap(sub, isCashier) { return isCashier ? r2(sub * 0.10) : r2(sub); }

/** Change to return for a cash payment. */
export function changeFor(given, due) { return Math.max(0, r2(Number(given || 0) - due)); }

export function clampQty(n, stock) { return Math.max(0, Math.min(Math.floor(Number(n) || 0), stock)); }

/** True when a stale completed-sale banner may be dropped: the cart is empty
 * (a genuinely new sale is starting) and msg is a payment-success message —
 * not an error, and carrying change/due (msg.change != null). Error messages
 * and other notices are never dropped by this predicate. */
export function shouldDropStaleSale(cart, msg) {
  return !Object.keys(cart || {}).length && !!msg && !msg.err && msg.change != null;
}
