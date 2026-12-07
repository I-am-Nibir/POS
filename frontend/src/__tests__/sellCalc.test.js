// Unit tests for Sell maths (sellCalc.js) + the shared rounding / VAT rules.
// Run: npm test   (vitest, node environment — no DOM needed for these pure fns)
import { describe, it, expect } from 'vitest';
import { r2, calcTotals, discountCap, changeFor, clampQty, shouldDropStaleSale } from '../sellCalc.js';
import { roundingFor } from '../rounding.js';
import { vatRate } from '../vat.js';

const vatRule = { enabled: true, rate: 15, exempt: [] };
const roundRule = { enabled: true, threshold: 70, apply: 'all' };

describe('r2', () => {
  it('rounds to 2 decimals', () => {
    expect(r2(10.005)).toBe(10.01);
    expect(r2(0.1 + 0.2)).toBe(0.3);
  });
});

describe('calcTotals', () => {
  it('sums subtotal, VAT and total with no discounts', () => {
    const t = calcTotals([{ id: 1, price: 100, qty: 2 }], { vatRule, roundRule: { enabled: false } });
    expect(t.sub).toBe(200);
    expect(t.vat).toBe(30);
    expect(t.total).toBe(230);
    expect(t.due).toBe(230);
  });
  it('scales VAT down proportionally with a discount', () => {
    const t = calcTotals([{ id: 1, price: 100, qty: 1 }], { vatRule, disc: 50, roundRule: { enabled: false } });
    expect(t.base).toBe(50);
    expect(t.vat).toBe(7.5);
    expect(t.total).toBe(57.5);
  });
  it('applies rounding and gift/credit use', () => {
    const t = calcTotals([{ id: 1, price: 99, qty: 1 }], { vatRule: { enabled: false, rate: 0, exempt: [] }, roundRule, gift: 50, creditBalance: 100 });
    // exact 99.00 -> no rounding; gift 50 used, credit covers the remaining 49
    expect(t.roundBy).toBe(0);
    expect(t.giftUse).toBe(50);
    expect(t.creditUse).toBe(49);
    expect(t.due).toBe(0);
  });
  it('rounds 100.80 up to 101 with the 70-poisha threshold', () => {
    const t = calcTotals([{ id: 1, price: 100.8, qty: 1 }], { vatRule: { enabled: false, rate: 0, exempt: [] }, roundRule });
    expect(t.roundBy).toBe(0.2);
    expect(t.total).toBe(101);
  });
  it('rounds 100.40 down to 100', () => {
    const t = calcTotals([{ id: 1, price: 100.4, qty: 1 }], { vatRule: { enabled: false, rate: 0, exempt: [] }, roundRule });
    expect(t.roundBy).toBe(-0.4);
    expect(t.total).toBe(100);
  });
  it('never goes negative', () => {
    const t = calcTotals([{ id: 1, price: 10, qty: 1 }], { disc: 999, roundRule: { enabled: false } });
    expect(t.base).toBe(0);
    expect(t.total).toBe(0);
  });
});

describe('discountCap', () => {
  it('caps cashiers at 10% and managers at the whole subtotal', () => {
    expect(discountCap(1000, true)).toBe(100);
    expect(discountCap(1000, false)).toBe(1000);
  });
});

describe('changeFor', () => {
  it('returns change, never negative', () => {
    expect(changeFor(500, 230)).toBe(270);
    expect(changeFor(100, 230)).toBe(0);
  });
});

describe('clampQty', () => {
  it('clamps to stock and floors', () => {
    expect(clampQty(5, 3)).toBe(3);
    expect(clampQty(2.9, 10)).toBe(2);
    expect(clampQty(-1, 10)).toBe(0);
  });
});

describe('roundingFor (shared rule)', () => {
  it('is off for non-cash when apply=cash', () => {
    expect(roundingFor(100.8, { enabled: true, threshold: 70, apply: 'cash' }, 'card')).toBe(0);
    expect(roundingFor(100.8, { enabled: true, threshold: 70, apply: 'cash' }, 'cash')).toBe(0.2);
  });
  it('threshold edge: 70 poisha stays down, 71 goes up', () => {
    expect(roundingFor(100.7, roundRule, 'cash')).toBe(-0.7);
    expect(roundingFor(100.71, roundRule, 'cash')).toBe(0.29);
  });
  it('threshold 0 always rounds up, 99 always rounds down; whole amounts never move', () => {
    expect(roundingFor(100.01, { enabled: true, threshold: 0, apply: 'all' }, 'cash')).toBe(0.99);
    expect(roundingFor(100.99, { enabled: true, threshold: 99, apply: 'all' }, 'cash')).toBe(-0.99);
    expect(roundingFor(100, roundRule, 'cash')).toBe(0);
    expect(roundingFor(100.8, { enabled: false, threshold: 70, apply: 'all' }, 'cash')).toBe(0);
  });
});

describe('calcTotals (rounding / VAT edges, Phase 4)', () => {
  it('charges VAT only on non-exempt lines', () => {
    const t = calcTotals([{ id: 1, price: 100, qty: 1 }, { id: 2, price: 100, qty: 1 }],
      { vatRule: { enabled: true, rate: 15, exempt: [2] }, roundRule: { enabled: false } });
    expect(t.vat).toBe(15);
    expect(t.total).toBe(215);
  });
  it('coupon + loyalty discounts both shrink the VAT base', () => {
    const t = calcTotals([{ id: 1, price: 200, qty: 1 }],
      { vatRule, couponDisc: 50, loyaltyDiscount: 50, roundRule: { enabled: false } });
    expect(t.base).toBe(100);
    expect(t.vat).toBe(15);
    expect(t.total).toBe(115);
  });
  it('gift use is capped at the total; voucher balance is the credit fallback', () => {
    const t = calcTotals([{ id: 1, price: 100, qty: 1 }],
      { vatRule: { enabled: false, rate: 0, exempt: [] }, roundRule: { enabled: false }, gift: 500 });
    expect(t.giftUse).toBe(100);
    expect(t.due).toBe(0);
    const u = calcTotals([{ id: 1, price: 100, qty: 1 }],
      { vatRule: { enabled: false, rate: 0, exempt: [] }, roundRule: { enabled: false }, voucherBalance: 30 });
    expect(u.creditUse).toBe(30);
    expect(u.due).toBe(70);
  });
  it('clampQty treats non-numbers as 0', () => {
    expect(clampQty('abc', 10)).toBe(0);
    expect(clampQty(undefined, 10)).toBe(0);
  });
});

describe('shouldDropStaleSale (v15.4 Bug 2)', () => {
  const success = { t: 'Sale completed INV-1', change: 400, due: 0 };
  it('drops only a payment-success msg when the cart is empty', () => {
    expect(shouldDropStaleSale({}, success)).toBe(true);
  });
  it('never drops an error msg', () => {
    expect(shouldDropStaleSale({}, { t: 'Out of stock', err: 1 })).toBe(false);
    expect(shouldDropStaleSale({}, { t: 'Out of stock', err: 1, change: 0 })).toBe(false);
  });
  it('never drops a msg without change/due (e.g. hold / sync notices)', () => {
    expect(shouldDropStaleSale({}, { t: 'Bill held' })).toBe(false);
    expect(shouldDropStaleSale({}, null)).toBe(false);
  });
  it('never drops anything while the cart still has items', () => {
    expect(shouldDropStaleSale({ 1: 2 }, success)).toBe(false);
  });
});

describe('vatRate (shared rule)', () => {
  it('is 0 when disabled or exempt', () => {
    expect(vatRate({ enabled: false, rate: 15, exempt: [] }, 1)).toBe(0);
    expect(vatRate({ enabled: true, rate: 15, exempt: [1] }, 1)).toBe(0);
    expect(vatRate(vatRule, 2)).toBe(15);
  });
});
