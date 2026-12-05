const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helper');
const { roundingFor, defaults } = require('../rounding');

describe('Rounding-এর নিয়ম', () => {
  test('৭০ পয়সার বেশি হলে উপরে, নাহলে নিচে', () => {
    for (const [amount, adjust] of [[100, 0], [100.01, -0.01], [100.5, -0.5], [100.69, -0.69], [100.7, -0.7], [100.71, 0.29], [100.99, 0.01], [0.75, 0.25], [1234567.7, -0.7], [8.2 + 0.5, -0.7]])
      assert.equal(roundingFor(amount, defaults, 'cash'), adjust, String(amount));
  });
  test('বন্ধ, শুধু ক্যাশ, আর অন্য সীমা', () => {
    assert.equal(roundingFor(10.9, { ...defaults, enabled: false }, 'cash'), 0);
    assert.equal(roundingFor(10.9, { ...defaults, apply: 'cash' }, 'bkash'), 0);
    assert.equal(roundingFor(10.9, { ...defaults, apply: 'cash' }, 'cash'), 0.1);
    assert.equal(roundingFor(10.01, { ...defaults, threshold: 0 }, 'card'), 0.99);
    assert.equal(roundingFor(10.99, { ...defaults, threshold: 99 }, 'card'), -0.99);
  });
  test('frontend আর backend-এর হিসাব একই', async () => {
    const front = await import('../../frontend/src/rounding.js');
    assert.deepEqual(front.roundingDefaults, defaults);
    for (const rule of [defaults, { enabled: true, threshold: 49, apply: 'cash' }, { enabled: false, threshold: 0, apply: 'all' }])
      for (let p = 0; p < 400; p++) for (const m of ['cash', 'card'])
        assert.equal(front.roundingFor(p / 100, rule, m), roundingFor(p / 100, rule, m));
  });
});

describe('বিক্রি ও exchange-এ rounding', () => {
  let s, t, low, high;
  before(async () => {
    s = await start();
    t = await s.users();
    low = await s.product({ price: 100.7, stock: 100 });
    high = await s.product({ price: 100.75, stock: 100 });
  });
  after(() => s?.stop());
  const row = id => s.db(d => d.prepare('select total,paid,rounding,cash_received from sales where id=?').get(id));
  const set = rule => s.put('/api/rounding-settings', { ...defaults, ...rule }, t.admin);

  test('নিয়ম সবাই পড়ে, শুধু admin বদলায়, ভুল মান বাতিল', async () => {
    assert.deepEqual(await s.get('/api/rounding-settings', t.cashier), defaults);
    for (const role of ['manager', 'cashier']) await s.expect(403, 'PUT', '/api/rounding-settings', { token: t[role], body: defaults });
    for (const bad of [{ threshold: 100 }, { threshold: -1 }, { threshold: 0.5 }, { apply: 'card' }, { enabled: 'yes' }, { extra: 1 }])
      await s.expect(400, 'PUT', '/api/rounding-settings', { token: t.admin, body: { ...defaults, ...bad } });
    await s.expect(400, 'PUT', '/api/rounding-settings', { token: t.admin, body: {} });
  });

  test('দোকান বহন করে: ৳100.70 -> ৳100', async () => {
    const r = await s.sell([[low, 1]], { paid: 100 }, t.cashier);
    assert.deepEqual([r.total, r.rounding, r.change, r.due], [100, -0.7, 0, 0]);
    assert.deepEqual(await row(r.id), { total: 100, paid: 100, rounding: -0.7, cash_received: 100 });
    const receipt = await s.get(`/api/sales/${r.id}/receipt`, t.admin);
    assert.equal(receipt.sale.rounding, -0.7);
  });

  test('customer দেয়: ৳100.75 -> ৳101; কম দিলে বিক্রি হয় না', async () => {
    const short = await s.call('POST', '/api/sales', { token: t.admin, body: s.saleBody([[high, 1]], { paid: 100.75 }) });
    assert.equal(short.status, 400);
    const r = await s.sell([[high, 1]], { paid: 200 });
    assert.deepEqual([r.total, r.rounding, r.change], [101, 0.25, 99]);
    assert.equal((await row(r.id)).cash_received, 101);
  });

  test('বাকি বিক্রিতে round করা অঙ্কই বাকি হয়', async () => {
    const c = await s.customer();
    const r = await s.sell([[high, 1]], { method: 'due', paid: 1, customerId: c });
    assert.equal(r.due, 100);
    assert.equal((await s.customerRow(c)).due, 100);
  });

  test('admin নিয়ম বদলালে বা বন্ধ করলে নতুন বিক্রিতে খাটে', async () => {
    await set({ enabled: false });
    assert.equal((await s.sell([[high, 1]])).total, 100.75);
    await set({ apply: 'cash' });
    assert.equal((await s.sell([[high, 1]], { method: 'bkash', paid: 100.75 })).total, 100.75);
    assert.equal((await s.sell([[high, 1]])).total, 101);
    await set({ threshold: 80 });
    assert.equal((await s.sell([[high, 1]])).total, 100);
    await set({});
  });

  test('অফলাইন বিক্রি বিক্রির সময়ের নিয়মে হিসাব হয়', async () => {
    const at = new Date(Date.now() - 3600e3).toISOString();
    // rounding আসার আগে queue-তে থাকা বিক্রি
    assert.equal((await s.sell([[high, 1]], { at, paid: 100.75 })).total, 100.75);
    assert.equal((await s.sell([[high, 1]], { at, paid: 100, roundRule: { ...defaults, threshold: 90 } })).total, 100);
    // অনলাইন বিক্রিতে পাঠানো নিয়ম উপেক্ষা করা হয়
    assert.equal((await s.sell([[high, 1]], { roundRule: { ...defaults, threshold: 99 } })).total, 101);
  });

  test('report ও dashboard-এ rounding-এর যোগফল', async () => {
    const expected = (await s.db(d => d.prepare('select sum(rounding) v from sales').get())).v;
    assert.equal((await s.get('/api/reports/daily', t.admin)).summary.rounding, expected);
    const methods = (await s.get('/api/reports/detail', t.admin)).byMethod;
    assert.equal(Math.round(methods.reduce((a, m) => a + m.rounding, 0) * 100) / 100, expected);
  });

  test('exchange: ফেরত মূল্য আসলে দেওয়া টাকার সমান, বাড়তি টাকা round হয়, shift মেলে', async () => {
    const cheap = await s.product({ price: 100.7, stock: 10 }), dear = await s.product({ price: 150.9, stock: 10 });
    const sale = await s.sell([[cheap, 1]], { paid: 100 }, t.admin);
    await s.post('/api/shifts/open', { opening: 0 }, t.manager);
    // 150.90 - 100.00 = 50.90 -> 51
    const less = await s.exchange(sale, cheap, dear, { extraPaid: 50.9 });
    assert.equal(less.status, 400);
    const info = await s.get(`/api/exchange/invoice/${sale.invoice}`, t.manager);
    const done = await s.call('POST', '/api/exchange', { token: t.manager, body: { invoice: sale.invoice, items: [{ saleItemId: info.lines[0].sale_item_id, qty: 1, condition: 'unused_original' }], replacements: [{ productId: dear.id, qty: 1 }], extraPaid: 51 } });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.returned, 100);
    assert.equal((await s.db(d => d.prepare('select rounding from exchanges where id=?').get(done.body.id))).rounding, 0.1);
    const closed = await s.post('/api/shifts/close', { closing: 51 }, t.manager);
    assert.equal(closed.expected, 51);
  });
});
