const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helper');
const { vatRate, defaults } = require('../vat');

describe('দোকানের ভ্যাট', () => {
  let s, t, a, b;
  before(async () => {
    s = await start(); t = await s.users();
    a = await s.product({ price: 200, stock: 100, vat_rate: 15 }); // পুরনো পণ্যভিত্তিক হার আর খাটে না
    b = await s.product({ price: 100, stock: 100 });
  });
  after(() => s?.stop());
  const set = (body, token = t.admin) => s.put('/api/vat-settings', { enabled: true, rate: 7.5, exemptSkus: [], ...body }, token);

  test('শুরুতে বন্ধ: কোনো বিলে ভ্যাট নেই', async () => {
    assert.deepEqual(await s.get('/api/vat-settings', t.cashier), { ...defaults, items: [] });
    const r = await s.sell([[a, 1]], { paid: 200 });
    assert.deepEqual([r.total, r.change], [200, 0]);
  });
  test('শুধু admin বদলায়; ভুল মান ও অজানা SKU বাতিল', async () => {
    const ok = { enabled: true, rate: 5, exemptSkus: [] };
    for (const role of ['manager', 'cashier']) await s.expect(403, 'PUT', '/api/vat-settings', { token: t[role], body: ok });
    for (const bad of [{ rate: -1 }, { rate: 101 }, { rate: '5' }, { rate: 0 }, { enabled: 'yes' }, { exempt: [1] }, { exemptSkus: ['NOPE'] }])
      await s.expect(400, 'PUT', '/api/vat-settings', { token: t.admin, body: { ...ok, ...bad } });
    assert.equal((await s.get('/api/vat-settings', t.admin)).enabled, false);
  });
  test('চালু করলে হার খাটে, SKU দিয়ে বাদ দেওয়া পণ্যে খাটে না', async () => {
    const saved = await set({ exemptSkus: [b.sku.toLowerCase(), b.sku] });
    assert.deepEqual(saved.exempt, [b.id]);
    assert.equal(saved.items[0].sku, b.sku);
    const r = await s.sell([[a, 1], [b, 2]], { paid: 415 }); // ৪০০ + a-র ৭.৫% = ১৫
    assert.equal(r.total, 415);
    assert.equal((await s.db(d => d.prepare('select vat from sales where id=?').get(r.id))).vat, 15);
  });
  test('SKU বদলালেও ব্যতিক্রম থাকে', async () => {
    await s.put(`/api/products/${b.id}`, { sku: 'RENAMED-1' }, t.admin);
    assert.equal((await s.get('/api/vat-settings', t.admin)).items[0].sku, 'RENAMED-1');
  });
  test('অফলাইন বিক্রি বিক্রির সময়ের নিয়মে; অনলাইনে পাঠানো নিয়ম মানা হয় না', async () => {
    const vatRule = { enabled: false, rate: 0, exempt: [] };
    const off = await s.sell([[a, 1]], { paid: 200, at: new Date().toISOString(), vatRule });
    assert.equal(off.total, 200);
    const online = await s.sell([[a, 1]], { paid: 215, vatRule });
    assert.equal(online.total, 215);
  });
  test('পণ্য বদল: একই পণ্য বদলালে বাড়তি টাকা লাগে না; বাদের পণ্যে ভ্যাট নেই', async () => {
    const sale = await s.sell([[a, 2]], { customerId: await s.customer() });
    const same = await s.exchange(sale, a, a);
    assert.equal(same.status, 200, JSON.stringify(same.body));
    assert.deepEqual([same.body.returned, same.body.replacement], [215, 215]);
    const exempt = await s.exchange(sale, a, b);
    assert.equal(exempt.status, 200, JSON.stringify(exempt.body));
    assert.deepEqual([exempt.body.returned, exempt.body.replacement], [215, 100]);
  });
  test('বন্ধ করলে আবার ভ্যাট ছাড়া; পুরোনো বিল অক্ষত', async () => {
    await set({ enabled: false });
    assert.equal((await s.sell([[a, 1]], { paid: 200 })).total, 200);
    assert.ok((await s.db(d => d.prepare('select count(*) n from sales where vat=15').get())).n >= 1);
  });
  test('frontend আর backend-এর হিসাব একই', async () => {
    const front = await import('../../frontend/src/vat.js');
    assert.deepEqual(front.vatDefaults, defaults);
    for (const rule of [defaults, { enabled: true, rate: 7.5, exempt: [2] }]) for (const id of [1, 2]) assert.equal(front.vatRate(rule, id), vatRate(rule, id));
  });
});

describe('রসিদের setting ও পুরনো দোকানের upgrade', () => {
  let s, t;
  before(async () => { s = await start(); t = await s.users(); });
  after(() => s?.stop());
  test('লোগো ও নামের মাপ; ডিফল্টে বড় লোগো, ছোট নাম; বাড়তি ধন্যবাদ লাইন নেই', async () => {
    const d = await s.get('/api/receipt-settings', t.cashier);
    assert.deepEqual([d.logoSize, d.nameSize, d.exchangeClosingText], ['large', 'small', '']);
    await s.put('/api/receipt-settings', { logoSize: 'medium', nameSize: 'large', showThankYou: false }, t.admin);
    const n = await s.get('/api/receipt-settings', t.admin);
    assert.deepEqual([n.logoSize, n.nameSize, n.showThankYou], ['medium', 'large', false]);
    await s.expect(400, 'PUT', '/api/receipt-settings', { token: t.admin, body: { logoSize: 'huge' } });
  });
  test('migration: না-বদলানো ইংরেজি লাইন সরে, নিজের লেখা থাকে', async () => {
    const { up } = require('../db/migrations/003_receipt_closing');
    const run = async text => s.db(async d => {
      await d.prepare("update app_settings set value=? where key='receipt'").run(JSON.stringify({ name: 'x', exchangeClosingText: text }));
      await d.transaction(() => up({ query: sql => d.prepare(sql).run() }))();
      return JSON.parse((await d.prepare("select value from app_settings where key='receipt'").get()).value);
    });
    assert.deepEqual(await run('Thank you for shopping with us.'), { name: 'x', exchangeClosingText: '' });
    assert.deepEqual(await run('আবার আসবেন'), { name: 'x', exchangeClosingText: 'আবার আসবেন' });
  });
});
