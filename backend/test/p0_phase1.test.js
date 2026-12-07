// Phase 1 (P0) tests: exchange returns in reports/series, historical cost snapshot,
// audit filters. Existing patterns from test/helper.js are followed.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helper');

describe('Phase 1 P0: exchange returns, historical cost, audit filters', () => {
  let s, t;
  before(async () => { s = await start(); t = await s.users(); });
  after(() => s?.stop());
  const seriesSum = async k => (await s.get('/api/reports/series?group=day', t.manager)).reduce((a, x) => a + x[k], 0);

  test('P0-1: reports/series returns এক্সচেঞ্জের returned_value থেকে আসে', async () => {
    const p = await s.product({ price: 100, cost: 60, stock: 10 });
    const sale = await s.sell([[p, 2]]); // revenue 200
    assert.equal(await seriesSum('returns'), 0);
    const r = await s.exchange(sale, p, p); // একই দামে বদল: ১টি ফেরত, returned 100
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.returned, 100);
    assert.equal(await seriesSum('returns'), 100);
    const rows = await s.get('/api/reports/series?group=day', t.manager);
    const sum = k => rows.reduce((a, x) => a + x[k], 0);
    assert.equal(sum('profit'), sum('revenue') - sum('returns') - sum('cogs') - sum('expenses'));
  });

  test('P0-2: cost বদলালেও পুরনো বিক্রির COGS স্ন্যাপশট অনুযায়ী থাকে', async () => {
    const p = await s.product({ price: 100, cost: 60, stock: 10 });
    await s.sell([[p, 2]]);
    const row = await s.db(d => d.prepare('select cost_at_sale from sale_items where product_id=?').get(p.id));
    assert.equal(row.cost_at_sale, 60);
    const cogsBefore = await seriesSum('cogs');
    await s.put(`/api/products/${p.id}`, { price: 100, cost: 90 }, t.admin);
    assert.equal(await seriesSum('cogs'), cogsBefore); // পুরনো বিক্রির COGS বদলায়নি
    await s.sell([[p, 1]]); // নতুন বিক্রি নতুন cost-এ
    assert.equal(await seriesSum('cogs'), cogsBefore + 90);
  });

  test('P0-2 fallback: cost_at_sale NULL হলে products.cost ব্যবহার হয়', async () => {
    const p = await s.product({ price: 100, cost: 70, stock: 5 });
    const sale = await s.sell([[p, 1]]);
    const cogsBefore = await seriesSum('cogs');
    await s.db(async d => { await d.prepare('update sale_items set cost_at_sale=null where sale_id=?').run(sale.id); });
    assert.equal(await seriesSum('cogs'), cogsBefore); // NULL হলেও আগের cost-এই হিসাব
    await s.put(`/api/products/${p.id}`, { price: 100, cost: 80 }, t.admin);
    assert.equal(await seriesSum('cogs'), cogsBefore + 10); // ফলব্যাক এখন বর্তমান cost ধরে
  });

  test('audit: user/action/date ফিল্টার ও limit/offset pagination', async () => {
    const p = await s.product({ price: 100, cost: 60, stock: 5 });
    const all = await s.get('/api/audit', t.admin);
    assert.ok(Array.isArray(all) && all.length > 0);
    const byAction = await s.get('/api/audit?action=product_create&limit=5', t.admin);
    assert.ok(byAction.length >= 1 && byAction.length <= 5);
    assert.ok(byAction.every(a => a.action === 'product_create'));
    const byUser = await s.get('/api/audit?user=1&action=setup', t.admin);
    assert.ok(byUser.length >= 1 && byUser.every(a => a.user_id === 1));
    assert.equal((await s.get('/api/audit?user=99999', t.admin)).length, 0);
    const utcToday = new Date().toISOString().slice(0, 10);
    const byDate = await s.get(`/api/audit?from=${utcToday}&to=${utcToday}`, t.admin);
    assert.ok(byDate.length >= 1);
    assert.equal((await s.get('/api/audit?from=2000-01-01&to=2000-01-02', t.admin)).length, 0);
    await s.expect(400, 'GET', '/api/audit?from=bad-date', { token: t.admin });
    await s.expect(400, 'GET', '/api/audit?user=abc', { token: t.admin });
    const page1 = await s.call('GET', '/api/audit?limit=2&offset=0', { token: t.admin });
    const page2 = await s.call('GET', '/api/audit?limit=2&offset=2', { token: t.admin });
    assert.equal(page1.status, 200);
    assert.equal(page1.body.length, 2);
    assert.ok(Number(page1.headers.get('x-total-count')) >= all.length);
    assert.notEqual(page1.body[0].id, page2.body[0].id);
    assert.ok(p.id > 0);
  });
});
