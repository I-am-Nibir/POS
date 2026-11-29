// এক দোকানের data অন্য দোকান থেকে দেখা, বদলানো বা ব্যবহার করা যায় না
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const jwt = require('jsonwebtoken');
const { start, PASSWORD } = require('./helper');
const { createDb } = require('../db/client');
const { migrate } = require('../db');

const KEY = 'open-sesame';

describe('অনেক দোকান', () => {
  let s, a, b, alpha = {};
  const shopBody = (shop, extra = {}) => ({ shop, shopName: `Name of ${shop}`, username: 'admin', password: PASSWORD, key: KEY, ...extra });
  before(async () => {
    s = await start({ SETUP_KEY: KEY, DB_POOL_MAX: '3' });
    a = (await s.post('/api/setup', shopBody('alpha'))).token;
    b = (await s.post('/api/setup', shopBody('beta'))).token;
    // alpha দোকানের প্রতিটা জিনিসে "ALPHA" চিহ্ন
    alpha.product = (await s.post('/api/products', { name: 'ALPHA Soap', sku: 'SAME-1', barcode: '111', price: 100, cost: 60, stock: 50, category: 'ALPHA' }, a)).id;
    alpha.customer = (await s.post('/api/customers', { name: 'ALPHA Karim', phone: '01700000000' }, a)).id;
    alpha.supplier = (await s.post('/api/suppliers', { name: 'ALPHA Supplier' }, a)).id;
    await s.post('/api/expenses', { title: 'ALPHA rent', amount: 500, category: 'ALPHA' }, a);
    await s.post('/api/coupons', { code: 'ALPHA10', type: 'percent', value: 10 }, a);
    alpha.gift = (await s.post('/api/giftcards', { amount: 200 }, a)).code;
    alpha.sale = await s.post('/api/sales', { items: [{ id: alpha.product, qty: 2 }], method: 'due', paid: 50, customerId: alpha.customer, key: 'shared-key-0001' }, a);
    await s.post(`/api/customers/${alpha.customer}/pay`, { amount: 20 }, a);
    await s.put('/api/loyalty-settings', { earnAmount: 777 }, a);
    await s.post('/api/users', { username: 'alphacashier', password: PASSWORD, role: 'cashier' }, a);
  });
  after(() => s?.stop());

  const LISTS = ['/api/products', '/api/products/manage', '/api/customers', '/api/suppliers', '/api/sales', '/api/expenses', '/api/coupons', '/api/giftcards',
    '/api/users', '/api/audit', '/api/due-payments', '/api/exchange/history', '/api/reports/daily', '/api/reports/series', '/api/reports/detail',
    '/api/receipt-settings', '/api/loyalty-settings', '/api/demo/status'];

  test('নতুন দোকান খালি; কোনো list-এ অন্য দোকানের কিছু নেই', async () => {
    for (const url of LISTS) {
      const text = JSON.stringify(await s.get(url, b));
      assert.doesNotMatch(text, /ALPHA|alphacashier|Name of alpha|777/i, url);
      assert.ok(!text.includes(alpha.sale.invoice) && !text.includes(alpha.gift), url);
    }
    assert.match(JSON.stringify(await s.get('/api/products', a)), /ALPHA Soap/);
    assert.equal((await s.get('/api/receipt-settings', b)).name, 'Name of beta');
    for (const type of ['sales', 'expenses', 'products']) {
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(await s.get(`/api/export/${type}`, b));
      assert.equal(book.worksheets[0].actualRowCount <= 1, true, type);
    }
  });
  test('অন্য দোকানের id, invoice বা code দিয়ে কিছু করা যায় না', async () => {
    const id = alpha.product, c = alpha.customer;
    await s.expect(404, 'GET', `/api/sales/${alpha.sale.id}/receipt`, { token: b });
    await s.expect(404, 'GET', `/api/sales/by-invoice/${alpha.sale.invoice}/receipt`, { token: b });
    await s.expect(404, 'GET', `/api/exchange/invoice/${alpha.sale.invoice}`, { token: b });
    await s.expect(404, 'GET', `/api/giftcards/${alpha.gift}`, { token: b });
    await s.expect(404, 'GET', `/api/customers/${c}/points-ledger`, { token: b });
    await s.expect(404, 'PUT', `/api/products/${id}`, { token: b, body: { name: 'hacked' } });
    await s.expect(404, 'POST', `/api/customers/${c}/pay`, { token: b, body: { amount: 1 } });
    assert.notEqual((await s.call('POST', '/api/sales', { token: b, body: { items: [{ id, qty: 1 }], method: 'cash', paid: 1000, key: 'beta-sale-0001' } })).status, 200);
    assert.equal((await s.call('GET', '/api/coupons/check?code=ALPHA10&base=900', { token: b })).status >= 400, true);
    await s.call('DELETE', `/api/products/${id}`, { token: b });
    assert.equal((await s.get('/api/products', a)).find(p => p.id === id).name, 'ALPHA Soap');
  });
  test('একই SKU, ফোন, username ও বিক্রির key দুই দোকানে আলাদাভাবে চলে', async () => {
    const p = (await s.post('/api/products', { name: 'Beta Soap', sku: 'SAME-1', price: 30, stock: 5 }, b)).id;
    const c = (await s.post('/api/customers', { name: 'Beta Karim', phone: '01700000000' }, b)).id;
    await s.post('/api/users', { username: 'alphacashier', password: 'Other-pass-999', role: 'cashier' }, b);
    const sale = await s.post('/api/sales', { items: [{ id: p, qty: 1 }], method: 'cash', paid: 100, customerId: c, key: 'shared-key-0001' }, b);
    assert.equal(sale.total, 30);
    assert.equal((await s.get('/api/products', b))[0].stock, 4);
    assert.equal((await s.get('/api/products', a))[0].stock, 48);
  });
  test('login শুধু নিজের দোকানের code দিয়ে; বড় হাতের code-ও চলে', async () => {
    assert.equal((await s.login('alphacashier', PASSWORD, 'alpha')).status, 200);
    assert.equal((await s.login('alphacashier', PASSWORD, ' ALPHA ')).status, 200);
    assert.equal((await s.login('alphacashier', PASSWORD, 'beta')).status, 401);
    const missing = await s.login('admin', PASSWORD, 'nowhere');
    assert.equal(missing.status, 401);
    assert.deepEqual(missing.body, (await s.login('admin', 'wrong-password', 'alpha')).body); // দোকান আছে কি না বোঝা যায় না
    await s.expect(400, 'POST', '/api/login', { body: { username: 'admin', password: PASSWORD }, headers: { 'x-forwarded-for': '198.51.100.7' } });
    const r = await s.login('admin', PASSWORD, 'beta');
    assert.deepEqual(r.body.user.shop, { code: 'beta', name: 'Name of beta' });
  });
  test('দোকান ছাড়া, ভুল দোকানের বা নকল token বাতিল', async () => {
    const claims = jwt.decode(a), sign = (c, secret = 'test-secret') => jwt.sign(c, secret);
    const user = { id: claims.id };
    for (const token of [sign(user), sign({ ...user, shop: 99, code: 'alpha' }), sign({ ...user, shop: 2, code: 'alpha' }),
      sign({ ...user, shop: '1; drop schema shop_1', code: 'alpha' }), sign({ ...user, shop: 1, code: 'alpha' }, 'wrong-secret')])
      await s.expect(401, 'GET', '/api/products', { token });
  });
  test('নতুন দোকান: key লাগে, code নিয়মমতো ও অনন্য হতে হয়', async () => {
    await s.expect(403, 'POST', '/api/setup', { body: shopBody('gamma', { key: 'wrong' }) });
    for (const shop of ['a', 'has space', 'x;drop', '-start', 'বাংলা', 'y'.repeat(31)])
      assert.equal((await s.call('POST', '/api/setup', { body: shopBody(shop), headers: { 'x-forwarded-for': `203.0.113.${shop.length}` } })).status, 400, shop);
    const taken = await s.call('POST', '/api/setup', { body: shopBody('ALPHA'), headers: { 'x-forwarded-for': '203.0.113.200' } });
    assert.equal(taken.status, 409);
    assert.equal((await s.db(d => d.prepare("select count(*) n from pg_namespace where nspname like 'shop!_%' escape '!'").get())).n, 2);
  });
  test('দুই দোকানে একসাথে অনেক request এলেও কিছু মেশে না', async () => {
    const results = await Promise.all(Array.from({ length: 60 }, async (_, i) => {
      const [token, mine, other] = i % 2 ? [a, /ALPHA/, /Beta /] : [b, /Beta /, /ALPHA/];
      const text = JSON.stringify(await s.get(['/api/products', '/api/customers', '/api/reports/detail'][i % 3], token));
      return mine.test(text) && !other.test(text);
    }));
    assert.deepEqual(results.filter(x => !x), []);
  });
  test('বন্ধ করা দোকানের login ও পুরোনো token চলে না, অন্যটা চলে', async () => {
    await s.db(d => d.prepare("update platform.shops set active=0 where code='beta'").run());
    await s.expect(401, 'GET', '/api/products', { token: b });
    assert.equal((await s.login('admin', PASSWORD, 'beta')).status, 403);
    assert.equal((await s.login('admin', 'wrong-password', 'beta')).status, 401);
    await s.expect(200, 'GET', '/api/products', { token: a });
  });
});

describe('SETUP_KEY ছাড়া', () => {
  let s;
  before(async () => { s = await start(); await s.users(); });
  after(() => s?.stop());
  test('প্রথম দোকানের পর অন্য কেউ নতুন দোকান খুলতে পারে না', async () => {
    await s.expect(409, 'POST', '/api/setup', { body: s.setupBody({ shop: 'stranger' }) });
    assert.deepEqual(await s.get('/api/setup/status'), { needed: false, keyRequired: false });
  });
});

describe('আগের এক-দোকানের data', () => {
  let s;
  // আগের version যেভাবে বানাত: সব table public schema-তে
  const oldVersion = async url => {
    const db = createDb({ connectionString: url, max: 1 });
    await migrate(db.pool);
    const bcrypt = require('bcryptjs');
    await db.prepare("insert into users(username,pass_hash,role) values('owner',?,'admin')").run(bcrypt.hashSync(PASSWORD, 4));
    await db.prepare("insert into products(name,sku,price,stock) values('Old product','OLD-1',10,7)").run();
    await db.close();
  };
  before(async () => { s = await start({}, { prepare: oldVersion }); });
  after(() => s?.stop());

  test('"main" দোকান হয়ে যায়; login, data ও নতুন লেখা ঠিক থাকে', async () => {
    assert.equal((await s.get('/api/setup/status')).needed, false);
    const r = await s.login('owner');
    assert.equal(r.status, 200);
    const token = r.body.token;
    const [old] = await s.get('/api/products', token);
    assert.equal(old.name, 'Old product');
    const added = (await s.post('/api/products', { name: 'New', sku: 'NEW-1', price: 5, stock: 1 }, token)).id;
    assert.ok(added > old.id);
    await s.post('/api/sales', { items: [{ id: old.id, qty: 2 }], method: 'cash', paid: 100, key: 'upgrade-sale-1' }, token);
    assert.equal(await s.stock(old.id), 5);
    const left = await s.db(d => d.prepare("select tablename from pg_tables where schemaname='public'").all());
    assert.deepEqual(left, []);
  });
  test('আবার চালু করলেও একই থাকে', async () => {
    const { prepareDatabase } = require('../db');
    const db = createDb({ connectionString: s.databaseUrl, max: 2 });
    await prepareDatabase(db.pool);
    assert.equal((await db.prepare('select count(*) n from platform.shops').get()).n, 1);
    await db.close();
  });
});
