// Phase 2 (P1) tests: purchase orders, customer merge, VAT report, stocktake,
// due ageing, pagination, exchange receipt, supplier ledger, batch/expiry,
// gateway + notify scaffolds. Follows test/helper.js patterns.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helper');

describe('Phase 2 P1', () => {
  let s, t;
  before(async () => { s = await start(); t = await s.users(); });
  after(() => s?.stop());

  test('P1-1: purchase order lifecycle + receive writes stock, purchase and supplier due', async () => {
    const sup = await s.post('/api/suppliers', { name: 'PO Supplier', phone: '01700000001' }, t.manager);
    const p = await s.product({ price: 100, cost: 60, stock: 20 });
    const po = await s.post('/api/purchase-orders', { supplierId: sup.id, items: [{ id: p.id, qty: 10, cost: 70 }] }, t.manager);
    assert.equal(po.total, 700);
    assert.ok(po.poNumber.startsWith('PO-'));
    const list = await s.get('/api/purchase-orders', t.manager);
    assert.ok(list.some(x => x.id === po.id && x.status === 'draft'));
    await s.expect(409, 'POST', `/api/purchase-orders/${po.id}/receive`, { token: t.manager, body: {} }); // draft: receive নয়
    await s.expect(400, 'PUT', `/api/purchase-orders/${po.id}/status`, { token: t.manager, body: { status: 'received' } });
    await s.put(`/api/purchase-orders/${po.id}/status`, { status: 'ordered' }, t.manager);
    const r = await s.post(`/api/purchase-orders/${po.id}/receive`, {}, t.manager);
    assert.deepEqual([r.total, r.status], [700, 'received']);
    assert.equal(await s.stock(p.id), 30);
    assert.equal((await s.db(d => d.prepare('select cost from products where id=?').get(p.id))).cost, 70);
    assert.equal((await s.db(d => d.prepare('select count(*) n from purchases where supplier_id=?').get(sup.id))).n, 1);
    assert.equal((await s.db(d => d.prepare('select due from suppliers where id=?').get(sup.id))).due, 700);
    await s.expect(409, 'POST', `/api/purchase-orders/${po.id}/receive`, { token: t.manager, body: {} });
    await s.expect(403, 'POST', '/api/purchase-orders', { token: t.cashier, body: { supplierId: sup.id, items: [{ id: p.id, qty: 1, cost: 1 }] } });
  });

  test('P1-1: supplier edit, ledger, delete blocked while due remains', async () => {
    const sup = await s.post('/api/suppliers', { name: 'Ledger Supplier', phone: '01700000002' }, t.manager);
    const p = await s.product({ price: 50, cost: 30, stock: 5 });
    await s.put(`/api/suppliers/${sup.id}`, { name: 'Ledger Supplier Ltd', address: 'Dhaka' }, t.manager);
    await s.post('/api/purchases', { supplierId: sup.id, paid: 0, items: [{ id: p.id, qty: 2, cost: 50 }] }, t.manager);
    const led = await s.get(`/api/suppliers/${sup.id}/ledger`, t.manager);
    assert.deepEqual([led.due, led.totals.purchased, led.purchases.length], [100, 100, 1]);
    assert.equal(led.purchases[0].items[0].qty, 2);
    await s.expect(409, 'DELETE', `/api/suppliers/${sup.id}`, { token: t.manager });
    await s.post(`/api/suppliers/${sup.id}/pay`, { amount: 100, method: 'cash' }, t.manager);
    const led2 = await s.get(`/api/suppliers/${sup.id}/ledger`, t.manager);
    assert.deepEqual([led2.due, led2.payments.length], [0, 1]);
    const del = await s.call('DELETE', `/api/suppliers/${sup.id}`, { token: t.manager });
    assert.equal(del.status, 200);
    const e = await s.post('/api/expenses', { title: 'P1 Expense', amount: 55, category: 'Other' }, t.manager);
    assert.equal(e.ok, 1);
    const exp = (await s.get('/api/expenses?q=P1', t.manager))[0];
    await s.put(`/api/expenses/${exp.id}`, { title: 'P1 Expense Edited', amount: 60 }, t.manager);
    assert.equal((await s.get('/api/expenses?q=Edited', t.manager))[0].amount, 60);
  });

  test('P1-2: customer merge moves due + points; delete is soft and blocked while due/points remain', async () => {
    const p = await s.product({ price: 100, cost: 60, stock: 10 });
    const from = await s.customer('Merge From'), to = await s.customer('Merge To');
    await s.sell([[p, 2]], { method: 'due', customerId: from, paid: 0 });
    { const r = await s.customerRow(from); assert.deepEqual([r.due, r.points], [200, 2]); }
    await s.expect(400, 'POST', '/api/customers/merge', { token: t.manager, body: { fromId: from, toId: from } });
    const m = await s.post('/api/customers/merge', { fromId: from, toId: to }, t.manager);
    assert.deepEqual([m.dueMoved, m.pointsMoved], [200, 2]);
    { const r = await s.customerRow(to); assert.deepEqual([r.due, r.points], [200, 2]); }
    assert.equal((await s.customerRow(from)).active, 0);
    assert.ok(!(await s.get('/api/customers', t.admin)).some(c => c.id === from));
    const det = await s.get(`/api/customers/${to}/detail`, t.manager);
    assert.equal(det.customer.id, to);
    assert.equal(det.sales.length, 1);
    assert.equal(det.dueAgeing.buckets['0-30'], 200);
    assert.equal(det.pointsLedger.length, 1);
    await s.expect(409, 'DELETE', `/api/customers/${to}`, { token: t.manager });
    await s.post(`/api/customers/${to}/pay`, { amount: 200 }, t.admin);
    await s.expect(409, 'DELETE', `/api/customers/${to}`, { token: t.manager }); // পয়েন্ট এখনো আছে
    await s.put(`/api/customers/${to}`, { address: 'Chattogram', note: 'VIP' }, t.admin);
    assert.equal((await s.get(`/api/customers/${to}/detail`, t.manager)).customer.address, 'Chattogram');
  });

  test('P1-3: VAT report, BIN field, receipt showBin toggle', async () => {
    const saved = await s.put('/api/vat-settings', { enabled: true, rate: 10, exemptSkus: [], bin: '12345678901', inclusive: false }, t.admin);
    assert.equal(saved.bin, '12345678901');
    const p = await s.product({ price: 100, cost: 60, stock: 10 });
    const before = await s.get('/api/reports/vat', t.manager);
    const sale = await s.sell([[p, 1]]);
    assert.equal(sale.total, 110);
    const v = await s.get('/api/reports/vat', t.manager);
    assert.deepEqual([v.totalSales - before.totalSales, v.taxable - before.taxable, v.exempt - before.exempt, v.outputVat - before.outputVat, v.netVat - before.netVat], [110, 100, 0, 10, 10]);
    const bucket = v.byRate.find(b => b.rate === 10);
    assert.ok(bucket && bucket.base - (before.byRate.find(b => b.rate === 10)?.base || 0) === 100);
    const ex = await s.exchange(sale, p, p);
    assert.equal(ex.status, 200, JSON.stringify(ex.body));
    const v2 = await s.get('/api/reports/vat', t.manager);
    assert.equal(v2.exchangeReturnedVat - before.exchangeReturnedVat, 10);
    assert.equal(v2.netVat - before.netVat, 0);
    await s.put('/api/receipt-settings', { showBin: true }, t.admin);
    assert.equal((await s.get('/api/receipt-settings', t.admin)).showBin, true);
    // inclusive টগল শুধু সংরক্ষিত হয়; গণনা আগের মতো exclusive
    await s.put('/api/vat-settings', { inclusive: true }, t.admin);
    assert.equal((await s.sell([[p, 1]])).total, 110);
    await s.put('/api/vat-settings', { enabled: false, rate: 10, exemptSkus: [], inclusive: false }, t.admin);
  });

  test('P1-4: stocktake counts, completes, adjusts stock and audits', async () => {
    const p = await s.product({ price: 100, cost: 60, stock: 20 });
    const st = await s.post('/api/stocktakes', { note: 'P1 count' }, t.manager);
    assert.equal(st.status, 'open');
    const c = await s.post(`/api/stocktakes/${st.id}/count`, { productId: p.id, countedQty: 18 }, t.manager);
    assert.deepEqual([c.systemQty, c.difference], [20, -2]);
    const done = await s.post(`/api/stocktakes/${st.id}/complete`, {}, t.manager);
    assert.deepEqual([done.items, done.adjusted], [1, 1]);
    assert.equal(await s.stock(p.id), 18);
    await s.expect(409, 'POST', `/api/stocktakes/${st.id}/count`, { token: t.manager, body: { productId: p.id, countedQty: 18 } });
    const audit = await s.get('/api/audit?action=stocktake_adjust', t.admin);
    assert.ok(audit.some(a => JSON.parse(a.detail).stocktakeId === st.id));
  });

  test('P1-4: batch/expiry, expiring + stock valuation reports', async () => {
    const p = await s.product({ price: 100, cost: 40, stock: 5 });
    const in10 = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    await s.post(`/api/products/${p.id}/batch`, { batchNo: 'B-1', expiryDate: in10 }, t.manager);
    const exp = await s.get('/api/reports/expiring?days=30', t.manager);
    const row = exp.products.find(x => x.id === p.id);
    const expectedDays = Math.round((new Date(in10 + 'T00:00:00Z') - new Date(exp.today + 'T00:00:00Z')) / 86400000);
    assert.ok(row && row.batch_no === 'B-1' && row.daysLeft === expectedDays);
    const val = await s.get('/api/reports/stock-valuation', t.manager);
    assert.ok(val.total >= 200 && val.products.some(x => x.id === p.id && x.value === 200));
    const dead = await s.get('/api/reports/dead-stock?days=90', t.manager);
    assert.ok(dead.some(x => x.id === p.id)); // কখনো বিক্রি হয়নি
    const fast = await s.get('/api/reports/fast-moving', t.manager);
    assert.ok(Array.isArray(fast));
  });

  test('P1-5: due ageing buckets 0-30 and 90+', async () => {
    const p = await s.product({ price: 100, cost: 60, stock: 10 });
    const old = await s.customer('Ageing Old'), fresh = await s.customer('Ageing Fresh');
    const sale = await s.sell([[p, 1]], { method: 'due', customerId: old, paid: 0 });
    await s.db(d => d.prepare("update sales set created_at=utc_now() - interval '100 days' where id=?").run(sale.id));
    await s.sell([[p, 1]], { method: 'due', customerId: fresh, paid: 0 });
    const age = await s.get('/api/reports/due-ageing', t.manager);
    const o = age.customers.find(c => c.id === old), f = age.customers.find(c => c.id === fresh);
    assert.equal(o.buckets['90+'], 100);
    assert.equal(f.buckets['0-30'], 100);
    const det = await s.get(`/api/reports/due-ageing/${old}`, t.manager);
    assert.equal(det.sales[0].bucket, '90+');
    assert.equal(det.sales[0].remaining, 100);
    const sup = await s.get('/api/reports/due-ageing?type=supplier', t.manager);
    assert.equal(sup.type, 'supplier');
    assert.ok(Array.isArray(sup.suppliers));
  });

  test('P1-6: server-side search + pagination with X-Total-Count', async () => {
    for (const n of ['Alpha', 'Beta', 'Gamma']) await s.product({ name: `PageTest ${n}`, price: 10, cost: 5, stock: 1 });
    const page1 = await s.call('GET', '/api/products?q=PageTest&limit=2&offset=0', { token: t.admin });
    assert.equal(page1.status, 200);
    assert.equal(page1.body.length, 2);
    assert.equal(page1.headers.get('x-total-count'), '3');
    const page2 = await s.call('GET', '/api/products?q=PageTest&limit=2&offset=2', { token: t.admin });
    assert.equal(page2.body.length, 1);
    assert.notEqual(page1.body[0].id, page2.body[0].id);
    const none = await s.call('GET', '/api/products?q=PageTestNoSuch', { token: t.admin });
    assert.deepEqual([none.body.length, none.headers.get('x-total-count')], [0, '0']);
    const sales = await s.call('GET', '/api/sales?limit=1', { token: t.manager });
    assert.equal(sales.body.length, 1);
    assert.ok(Number(sales.headers.get('x-total-count')) >= 1);
    const cust = await s.call('GET', '/api/customers?q=Ageing&limit=1', { token: t.admin });
    assert.equal(cust.body.length, 1);
    assert.equal(cust.headers.get('x-total-count'), '2');
  });

  test('P1-7: exchange receipt shape', async () => {
    const p = await s.product({ price: 100, cost: 60, stock: 10 });
    const sale = await s.sell([[p, 1]]);
    const ex = await s.exchange(sale, p, p);
    assert.equal(ex.status, 200, JSON.stringify(ex.body));
    const r = await s.get(`/api/exchange/${ex.body.id}/receipt`, t.manager);
    assert.equal(r.exchange.code, ex.body.code);
    assert.equal(r.sale.invoice, sale.invoice);
    assert.equal(r.returnedItems.length, 1);
    assert.equal(r.returnedItems[0].name, p.name);
    assert.equal(r.replacements.length, 1);
    assert.equal(r.totals.returnedValue, r.totals.replacementValue);
    assert.deepEqual([r.topUp.extraPaid, r.credit.mode, r.dueAdjusted], [0, 'none', 0]);
    await s.expect(404, 'GET', '/api/exchange/999999/receipt', { token: t.manager });
  });

  test('P1-8/9: gateway disabled by default; due-reminder dry-run previews only', async () => {
    await s.expect(503, 'POST', '/api/payments/initiate', { token: t.manager, body: { provider: 'bkash', amount: 100 } });
    const attempts = await s.get('/api/payments/attempts', t.manager);
    assert.ok(attempts.some(a => a.provider === 'bkash' && a.status === 'failed'));
    const p = await s.product({ price: 100, cost: 60, stock: 5 });
    const c = await s.customer('Notify Me');
    await s.sell([[p, 1]], { method: 'due', customerId: c, paid: 0 });
    const r = await s.post('/api/notify/due-reminder', { dryRun: true }, t.admin);
    assert.equal(r.enabled, false);
    assert.equal(r.sent, 0);
    assert.ok(r.preview.some(x => x.customerId === c && x.message.includes('100.00')));
    await s.expect(403, 'POST', '/api/notify/due-reminder', { token: t.manager, body: { dryRun: true } });
  });
});
