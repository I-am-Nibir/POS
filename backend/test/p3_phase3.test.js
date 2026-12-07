// P3 (Phase 4): branches, stock transfers, promotions.
// Needs a running PostgreSQL (TEST_DATABASE_URL); this VM has none, so these
// tests could not be executed here — same situation as the P1 tests.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helper');

describe('branches ও stock transfers', () => {
  let s, t, p;
  before(async () => { s = await start(); t = await s.users(); p = await s.product({ price: 100, stock: 20 }); });
  after(() => s?.stop());

  test('প্রথম branch-ই default; transfer draft -> approve -> complete-এ stock সরে', async () => {
    const main = await s.post('/api/branches', { name: 'Main', code: 'MAIN' }, t.admin);
    assert.equal(main.isDefault, true);
    const other = await s.post('/api/branches', { name: 'Branch 2', code: 'B2' }, t.admin);
    assert.equal(other.isDefault, false);
    await s.expect(409, 'POST', '/api/branches', { token: t.admin, body: { name: 'Dup', code: 'MAIN' } });
    await s.expect(403, 'POST', '/api/branches', { token: t.cashier, body: { name: 'No', code: 'NO' } });
    const tr = await s.post('/api/stock-transfers', { fromBranchId: main.id, toBranchId: other.id, items: [{ productId: p.id, qty: 5 }] }, t.manager);
    assert.equal(tr.status, 'draft');
    // complete-এর আগে stock বদলায় না
    await s.expect(409, 'POST', `/api/stock-transfers/${tr.id}/complete`, { token: t.manager });
    await s.post(`/api/stock-transfers/${tr.id}/approve`, {}, t.manager);
    await s.post(`/api/stock-transfers/${tr.id}/complete`, {}, t.manager);
    assert.equal(await s.stock(p.id), 15); // default branch == products.stock
    const dest = await s.get(`/api/branches/${other.id}/stock`, t.manager);
    assert.equal(dest.find(r => r.id === p.id).qty, 5);
    // আবার complete করলে 409
    await s.expect(409, 'POST', `/api/stock-transfers/${tr.id}/complete`, { token: t.manager });
  });

  test('source-এ stock না থাকলে complete 409; cancel করা transfer stock বদলায় না', async () => {
    const branches = await s.get('/api/branches', t.admin);
    const main = branches.find(b => b.is_default), other = branches.find(b => !b.is_default);
    const big = await s.post('/api/stock-transfers', { fromBranchId: main.id, toBranchId: other.id, items: [{ productId: p.id, qty: 9999 }] }, t.manager);
    await s.post(`/api/stock-transfers/${big.id}/approve`, {}, t.manager);
    await s.expect(409, 'POST', `/api/stock-transfers/${big.id}/complete`, { token: t.manager });
    assert.equal(await s.stock(p.id), 15);
    const tr = await s.post('/api/stock-transfers', { fromBranchId: main.id, toBranchId: other.id, items: [{ productId: p.id, qty: 2 }] }, t.manager);
    await s.post(`/api/stock-transfers/${tr.id}/cancel`, {}, t.manager);
    await s.expect(409, 'POST', `/api/stock-transfers/${tr.id}/approve`, { token: t.manager });
    assert.equal(await s.stock(p.id), 15);
    await s.expect(400, 'POST', '/api/stock-transfers', { token: t.manager, body: { fromBranchId: main.id, toBranchId: main.id, items: [{ productId: p.id, qty: 1 }] } });
  });
});

describe('promotions', () => {
  let s, t, p, q;
  before(async () => { s = await start(); t = await s.users(); p = await s.product({ price: 100, stock: 50, category: 'Food' }); q = await s.product({ price: 200, stock: 50, category: 'Drink' }); });
  after(() => s?.stop());

  test('buy-X-get-Y ও category discount preview; বন্ধ promotion ধরা হয় না', async () => {
    await s.post('/api/promotions', { name: 'Buy 2 get 1', type: 'buy_x_get_y', productId: p.id, buyQty: 2, getQty: 1 }, t.manager);
    await s.post('/api/promotions', { name: 'Drink 10%', type: 'category_percent', category: 'Drink', value: 10 }, t.manager);
    const bad = await s.expect(400, 'POST', '/api/promotions', { token: t.manager, body: { name: 'Bad', type: 'category_percent', category: 'Drink', value: 150 } });
    assert.ok(bad);
    // 3 x 100 (1 free = 100 off) + 1 x 200 Drink 10% = 20 off
    const prev = await s.post('/api/promotions/preview', { items: [{ id: p.id, qty: 3 }, { id: q.id, qty: 1 }] }, t.cashier);
    assert.equal(prev.subtotal, 500);
    assert.equal(prev.discount, 120);
    assert.equal(prev.details.length, 2);
    // promotion বন্ধ করলে preview-এ আর আসে না
    const list = await s.get('/api/promotions', t.manager);
    const drink = list.find(r => r.name === 'Drink 10%');
    await s.put(`/api/promotions/${drink.id}/toggle`, {}, t.manager);
    const prev2 = await s.post('/api/promotions/preview', { items: [{ id: p.id, qty: 3 }, { id: q.id, qty: 1 }] }, t.cashier);
    assert.equal(prev2.discount, 100);
  });
});
