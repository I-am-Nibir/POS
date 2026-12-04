const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, PASSWORD } = require('./helper');

const SUPER = 'super-secret-pass';
const DAY = 864e5;

describe('Subscription ও manual payment', () => {
  let s, t, su, plan, product, beta, betaToken;
  const sget = url => s.get(url, su);
  const info = (token = t.admin) => s.get('/api/subscription', token);
  const setExpiry = (sql, code = 'main') => s.db(d => d.prepare(`update platform.shops set expires_at=${sql} where code=?`).run(code));
  const pay = (token, extra = {}) => s.call('POST', '/api/subscription/payments', { token, body: { planId: plan, amount: 500, method: 'bkash', sender: '01712345678', trxId: 'TRX000001', ...extra } });
  const lastPayment = async () => (await info()).payments[0];

  before(async () => {
    s = await start({ SUPER_ADMIN_USER: 'boss', SUPER_ADMIN_PASSWORD: SUPER });
    t = await s.users();
    su = (await s.call('POST', '/api/super/login', { body: { username: 'boss', password: SUPER } })).body.token;
    product = await s.product({ stock: 100 });
  });
  after(() => s?.stop());

  test('নতুন দোকান ১৪ দিনের trial পায়', async () => {
    const i = await info();
    assert.equal(i.trial, true);
    assert.equal(i.expired, false);
    assert.equal(i.daysLeft, 14);
    assert.ok(Math.abs(new Date(i.expiresAt) - Date.now() - 14 * DAY) < 120000);
  });

  test('দাম ও payment তথ্য শুধু admin দেখে', async () => {
    for (const role of ['manager', 'cashier']) {
      const i = await info(t[role]);
      assert.deepEqual(Object.keys(i).sort(), ['daysLeft', 'expired', 'expiresAt', 'trial']);
      assert.equal((await pay(t[role])).status, 403);
    }
    assert.equal((await s.call('GET', '/api/subscription')).status, 401);
  });

  test('Super Admin ছাড়া plan, নম্বর, payment ও মেয়াদে হাত দেওয়া যায় না', async () => {
    for (const [method, url] of [['GET', '/api/super/plans'], ['POST', '/api/super/plans'], ['PUT', '/api/super/plans/1'], ['GET', '/api/super/billing'], ['PUT', '/api/super/billing'],
      ['GET', '/api/super/payments'], ['POST', '/api/super/payments/1/approve'], ['POST', '/api/super/payments/1/reject'], ['PUT', '/api/super/shops/1/subscription']]) {
      assert.equal((await s.call(method, url, { body: method === 'GET' ? undefined : {} })).status, 401, url);
      assert.equal((await s.call(method, url, { body: method === 'GET' ? undefined : {}, token: t.admin })).status, 401, url);
    }
  });

  test('plan ও bKash/Nagad নম্বর বসানো', async () => {
    plan = (await s.post('/api/super/plans', { name: 'মাসিক', price: 500, days: 30 }, su)).id;
    for (const bad of [{ name: '', price: 1, days: 1 }, { name: 'x', price: 0, days: 30 }, { name: 'x', price: 10, days: 0 }, { name: 'x', price: 10.001, days: 30 }, { name: 'x', price: 10, days: 30, extra: 1 }])
      await s.expect(400, 'POST', '/api/super/plans', { body: bad, token: su });
    // নম্বর না বসানো পর্যন্ত টাকা জমা নেওয়া হয় না
    assert.equal((await pay(t.admin)).body.error, 'This payment method is not available');
    await s.expect(400, 'PUT', '/api/super/billing', { body: { bkash: '12345', nagad: '', note: '' }, token: su });
    await s.put('/api/super/billing', { bkash: '01811111111', nagad: '', note: 'Send Money করুন' }, su);
    const i = await info();
    assert.deepEqual(i.plans, [{ id: plan, name: 'মাসিক', price: 500, days: 30 }]);
    assert.deepEqual(i.billing, { bkash: '01811111111', nagad: '', note: 'Send Money করুন' });
    assert.equal((await pay(t.admin, { method: 'nagad' })).status, 400);
  });

  test('ভুল payment তথ্য বাতিল হয়', async () => {
    for (const bad of [{ sender: '12345' }, { sender: '01212345678' }, { trxId: 'ab' }, { trxId: 'abc def 123' }, { method: 'cash' }, { amount: -1 }, { planId: 'x' }])
      assert.equal((await pay(t.admin, bad)).status, 400, JSON.stringify(bad));
    assert.equal((await pay(t.admin, { planId: 9999 })).status, 400);
    assert.equal((await pay(t.admin, { amount: 400 })).status, 409);
  });

  test('মেয়াদ শেষে দোকান read-only', async () => {
    const sale = await s.sell([[product, 1]]);
    await s.post('/api/shifts/open', { opening: 100 }, t.cashier);
    await setExpiry("now() - interval '1 hour'");
    const i = await info();
    assert.equal(i.expired, true);
    assert.equal(i.daysLeft, 0);
    // পড়া চলে, লগইনও চলে
    for (const url of ['/api/products', '/api/sales', '/api/reports/daily', `/api/sales/${sale.id}/receipt`, '/api/export/sales'])
      await s.expect(200, 'GET', url, { token: t.admin });
    assert.equal((await s.login('cashier')).status, 200);
    // লেখা বন্ধ
    const blocked = [['POST', '/api/sales', s.saleBody([[product, 1]])], ['POST', '/api/products', { name: 'n', sku: 'n1', price: 1 }], ['PUT', `/api/products/${product.id}`, { price: 1 }],
      ['DELETE', `/api/products/${product.id}`], ['POST', '/api/customers', { name: 'c' }], ['POST', '/api/users', { username: 'new', password: PASSWORD, role: 'cashier' }],
      ['PUT', '/api/receipt-settings', { name: 'x' }], ['POST', '/api/shifts/open', { opening: 0 }], ['POST', '/api/demo/seed', {}]];
    for (const [method, url, body] of blocked) {
      const r = await s.call(method, url, { token: t.admin, body });
      assert.equal(r.status, 402, `${method} ${url}`);
    }
    assert.equal(await s.stock(product.id), 99);
    // খোলা শিফট বন্ধ করা যায়
    await s.post('/api/shifts/close', { closing: 100 }, t.cashier);
  });

  test('মেয়াদ থাকতে করা offline বিক্রি পরে sync হয়, পরে করা বিক্রি হয় না', async () => {
    const before = new Date(Date.now() - 2 * 3600e3).toISOString(), afterEnd = new Date(Date.now() - 60e3).toISOString();
    await s.expect(402, 'POST', '/api/sales', { token: t.admin, body: s.saleBody([[product, 1]], { at: afterEnd }) });
    await s.expect(402, 'POST', '/api/sales', { token: t.admin, body: s.saleBody([[product, 1]], { at: 'garbage' }) });
    await s.expect(400, 'POST', '/api/sales', { token: t.admin, body: s.saleBody([[product, 1]], { at: new Date(Date.now() - 8 * DAY).toISOString() }) });
    await s.expect(200, 'POST', '/api/sales', { token: t.admin, body: s.saleBody([[product, 1]], { at: before }) });
    assert.equal(await s.stock(product.id), 98);
    // অন্য কোনো কাজ at দিয়ে খোলে না
    await s.expect(402, 'POST', '/api/customers', { token: t.admin, body: { name: 'c', at: before } });
  });

  test('অনুমোদনের আগে মেয়াদ বাড়ে না; অনুমোদনে আজ থেকে বাড়ে', async () => {
    await setExpiry("now() - interval '10 days'");
    assert.equal((await pay(t.admin, { trxId: ' trx000001 ' })).status, 200);
    assert.equal((await info()).expired, true);
    const p = await lastPayment();
    assert.deepEqual([p.status, p.trx_id, p.amount, p.days, p.plan_name], ['pending', 'TRX000001', 500, 30, 'মাসিক']);
    assert.equal((await pay(t.admin, { trxId: 'TRX000002' })).body.error, 'A payment is already waiting for approval');
    const all = await sget('/api/super/payments');
    assert.equal(all[0].shop, 'main');
    // plan পরে বদলালেও জমা দেওয়ার সময়ের দিন ও টাকা থাকে
    await s.put(`/api/super/plans/${plan}`, { days: 90, price: 900 }, su);
    await s.post(`/api/super/payments/${p.id}/approve`, {}, su);
    await s.put(`/api/super/plans/${plan}`, { days: 30, price: 500 }, su);
    const i = await info();
    assert.equal(i.expired, false);
    assert.equal(i.trial, false);
    assert.equal(i.daysLeft, 30);
    await s.sell([[product, 1]]);
    // একই অনুরোধ দুবার সিদ্ধান্ত হয় না
    await s.expect(409, 'POST', `/api/super/payments/${p.id}/approve`, { token: su, body: {} });
    await s.expect(409, 'POST', `/api/super/payments/${p.id}/reject`, { token: su, body: {} });
    await s.expect(404, 'POST', '/api/super/payments/9999/approve', { token: su, body: {} });
    assert.equal((await info()).daysLeft, 30);
  });

  test('আগেভাগে নবায়নে বাকি দিন যোগ হয়; একই সাথে দুবার অনুমোদনেও একবার', async () => {
    assert.equal((await pay(t.admin, { trxId: 'TRX000003' })).status, 200);
    const p = await lastPayment();
    const results = await Promise.all([1, 2, 3].map(() => s.call('POST', `/api/super/payments/${p.id}/approve`, { token: su, body: {} })));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409, 409]);
    assert.equal((await info()).daysLeft, 60);
  });

  test('বাতিল করলে মেয়াদ বাড়ে না, কারণ দেখা যায়, আবার পাঠানো যায়', async () => {
    assert.equal((await pay(t.admin, { trxId: 'TRX000004' })).status, 200);
    const p = await lastPayment();
    await s.post(`/api/super/payments/${p.id}/reject`, { note: 'টাকা পাইনি' }, su);
    assert.deepEqual([(await lastPayment()).status, (await lastPayment()).note], ['rejected', 'টাকা পাইনি']);
    assert.equal((await info()).daysLeft, 60);
    assert.equal((await pay(t.admin, { trxId: 'TRX000004' })).status, 200);
    await s.post(`/api/super/payments/${(await lastPayment()).id}/reject`, {}, su);
  });

  test('এক দোকানের payment অন্য দোকান দেখে না, একই Transaction ID-ও দিতে পারে না', async () => {
    await s.post('/api/super/shops', { shop: 'beta', shopName: 'Beta', username: 'owner', password: PASSWORD }, su);
    betaToken = (await s.login('owner', PASSWORD, 'beta')).body.token;
    const i = await info(betaToken);
    assert.equal(i.trial, true);
    assert.deepEqual(i.payments, []);
    assert.equal((await pay(betaToken, { trxId: 'trx000001' })).body.error, 'This transaction ID has already been used');
    assert.equal((await pay(betaToken, { trxId: 'BETA00001' })).status, 200);
    // এক দোকানের অপেক্ষমাণ payment অন্য দোকানকে আটকায় না
    assert.equal((await pay(t.admin, { trxId: 'TRX000005' })).status, 200);
    const mainDays = (await info()).daysLeft;
    beta = (await sget('/api/super/payments')).find(p => p.shop === 'beta');
    await s.post(`/api/super/payments/${beta.id}/approve`, {}, su);
    assert.equal((await info(betaToken)).daysLeft, 44); // ১৪ দিনের trial + ৩০
    assert.equal((await info()).daysLeft, mainDays);
  });

  test('বন্ধ করা plan কেনা যায় না', async () => {
    await s.put(`/api/super/plans/${plan}`, { active: false }, su);
    assert.deepEqual((await info(betaToken)).plans, []);
    assert.equal((await pay(betaToken, { trxId: 'BETA00002' })).status, 400);
    await s.expect(404, 'PUT', '/api/super/plans/9999', { token: su, body: { active: true } });
  });

  test('Super Admin হাতে মেয়াদ ঠিক করতে পারে', async () => {
    const set = expiresOn => s.call('PUT', '/api/super/shops/1/subscription', { token: su, body: { expiresOn } });
    assert.equal((await set('2020-01-01')).status, 200);
    assert.equal((await info()).expired, true);
    assert.equal((await set('2099-03-05')).status, 200);
    // ওই দিনের শেষ (ঢাকা) = UTC 18:00
    assert.equal(new Date((await info()).expiresAt).toISOString(), '2099-03-05T18:00:00.000Z');
    assert.equal((await set(null)).status, 200);
    const i = await info();
    assert.deepEqual([i.expiresAt, i.expired, i.daysLeft], [null, false, null]);
    // আজীবন দোকান payment অনুমোদনেও আজীবন থাকে
    const pending = (await sget('/api/super/payments')).find(p => p.status === 'pending' && p.shop === 'main');
    await s.post(`/api/super/payments/${pending.id}/approve`, {}, su);
    assert.equal((await info()).expiresAt, null);
    for (const bad of ['2026-02-30', 'tomorrow', '', 5]) assert.equal((await set(bad)).status, 400, String(bad));
    await s.expect(404, 'PUT', '/api/super/shops/999/subscription', { token: su, body: { expiresOn: null } });
    const shops = await sget('/api/super/shops');
    assert.deepEqual([shops[0].expires_at, shops[0].expired, shops[1].expired], [null, false, false]);
    const actions = (await sget('/api/super/audit')).map(a => a.action);
    for (const a of ['plan_create', 'plan_update', 'billing_update', 'payment_approved', 'payment_rejected', 'subscription_set']) assert.ok(actions.includes(a), a);
  });
});

describe('Subscription: পুরনো দোকানের upgrade', () => {
  test('আগে থেকে থাকা দোকান upgrade-এ ১৪ দিনের trial পায়', async () => {
    const { migrate } = require('../db');
    const { createDb } = require('../db/client');
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const old = fs.mkdtempSync(path.join(os.tmpdir(), 'dokan-platform-'));
    const dir = path.join(__dirname, '..', 'db', 'platform');
    for (const f of ['001_shops.js', '002_audit.js']) fs.copyFileSync(path.join(dir, f), path.join(old, f));
    const s = await start({}, { prepare: async url => {
      const db = createDb({ connectionString: url, max: 1 });
      await migrate(db.pool, { dir: old, schema: 'platform' });
      await db.pool.query("insert into platform.shops(code,name,created_at) values('old','Old', now() - interval '1 year')");
      await migrate(db.pool, { schema: 'shop_1' });
      await db.close();
    } });
    try {
      const row = await s.db(d => d.prepare("select trial,extract(epoch from expires_at-now())/86400 days from platform.shops where code='old'").get());
      assert.equal(row.trial, 1);
      assert.ok(row.days > 13.9 && row.days <= 14);
    } finally {
      await s.stop();
      fs.rmSync(old, { recursive: true, force: true });
    }
  });
});
