// Pure promotion maths (backend/p3.js applyPromotions) — no database needed,
// so this file runs even on a VM without PostgreSQL:
//   node --test test/promotions-pure.test.js
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { applyPromotions } = require('../p3');

const TODAY = '2026-12-07';
const lines = [
  { id: 1, price: 100, qty: 3, category: 'Food' },
  { id: 2, price: 200, qty: 2, category: 'Drink' },
];

describe('applyPromotions', () => {
  test('buy 2 get 1: 3 units -> 1 free', () => {
    const r = applyPromotions(lines, [{ id: 1, name: 'B2G1', type: 'buy_x_get_y', product_id: 1, buy_qty: 2, get_qty: 1, active: 1 }], TODAY);
    assert.equal(r.subtotal, 700);
    assert.equal(r.discount, 100);
    assert.equal(r.details.length, 1);
  });
  test('buy 2 get 1: 5 units -> 1 free (not 2)', () => {
    const r = applyPromotions([{ id: 1, price: 100, qty: 5, category: 'Food' }],
      [{ id: 1, name: 'B2G1', type: 'buy_x_get_y', product_id: 1, buy_qty: 2, get_qty: 1, active: 1 }], TODAY);
    assert.equal(r.discount, 100);
  });
  test('buy 2 get 1: 6 units -> 2 free', () => {
    const r = applyPromotions([{ id: 1, price: 100, qty: 6, category: 'Food' }],
      [{ id: 1, name: 'B2G1', type: 'buy_x_get_y', product_id: 1, buy_qty: 2, get_qty: 1, active: 1 }], TODAY);
    assert.equal(r.discount, 200);
  });
  test('category percent applies only to that category', () => {
    const r = applyPromotions(lines, [{ id: 2, name: 'Drink 10%', type: 'category_percent', category: 'Drink', value: 10, active: 1 }], TODAY);
    assert.equal(r.discount, 40); // 10% of 2x200, Food untouched
  });
  test('inactive, expired and not-yet-started promotions are ignored', () => {
    const promos = [
      { id: 1, name: 'off', type: 'category_percent', category: 'Drink', value: 50, active: 0 },
      { id: 2, name: 'old', type: 'category_percent', category: 'Drink', value: 50, active: 1, ends_at: '2026-01-01' },
      { id: 3, name: 'future', type: 'category_percent', category: 'Drink', value: 50, active: 1, starts_at: '2027-01-01' },
      { id: 4, name: 'live', type: 'category_percent', category: 'Drink', value: 10, active: 1, starts_at: '2026-12-01', ends_at: '2026-12-31' },
    ];
    const r = applyPromotions(lines, promos, TODAY);
    assert.equal(r.discount, 40);
    assert.deepEqual(r.details.map(d => d.promotionId), [4]);
  });
  test('discount never exceeds the subtotal', () => {
    const r = applyPromotions([{ id: 1, price: 100, qty: 1, category: 'Food' }],
      [{ id: 1, name: 'all', type: 'category_percent', category: 'Food', value: 100, active: 1 }], TODAY);
    assert.equal(r.discount, 100);
    assert.equal(r.discount <= r.subtotal, true);
  });
  test('no matching promotion -> zero discount', () => {
    const r = applyPromotions(lines, [{ id: 9, name: 'Other', type: 'category_percent', category: 'Nope', value: 25, active: 1 }], TODAY);
    assert.equal(r.discount, 0);
    assert.deepEqual(r.details, []);
  });
});
