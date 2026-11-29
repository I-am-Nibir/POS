const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { start, PASSWORD } = require('./helper');

const SUPER = 'super-secret-pass';
const login = (s, password = SUPER, username = 'boss', ip = '192.0.2.1') =>
  s.call('POST', '/api/super/login', { body: { username, password }, headers: { 'x-forwarded-for': ip } });

describe('Super Admin', () => {
  let s, t, su, other;
  before(async () => {
    s = await start({ SUPER_ADMIN_USER: 'boss', SUPER_ADMIN_PASSWORD: SUPER });
    t = await s.users();
    su = (await login(s)).body.token;
  });
  after(() => s?.stop());
  const routes = [['GET', '/api/super/shops'], ['POST', '/api/super/shops'], ['PUT', '/api/super/shops/1'], ['GET', '/api/super/shops/1/users'],
    ['POST', '/api/super/shops/1/users/1/password'], ['GET', '/api/super/audit']];

  test('ঠিক login-এই token মেলে', async () => {
    assert.deepEqual(await s.get('/api/super/status'), { enabled: true });
    assert.ok(su);
    assert.equal((await login(s, 'wrong-password-1', 'boss', '192.0.2.2')).status, 401);
    assert.equal((await login(s, SUPER, 'admin', '192.0.2.3')).status, 401);
    assert.equal((await login(s, PASSWORD, 'admin', '192.0.2.4')).status, 401);
  });
  test('৫ বারের বেশি চেষ্টা আটকে যায়', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await login(s, 'nope', 'boss', '192.0.2.60')).status, 401);
    assert.equal((await login(s, SUPER, 'boss', '192.0.2.60')).status, 429);
  });
  test('token ছাড়া, দোকানের admin token বা নকল token দিয়ে কিছুই করা যায় না', async () => {
    const v = jwt.decode(su).v;
    for (const token of [undefined, t.admin, t.manager, jwt.sign({ v }, 'test-secret'), jwt.sign({ v: 'x' }, 'test-secret|super'), jwt.sign({}, 'test-secret|super')])
      for (const [method, url] of routes) await s.expect(401, method, url, { token, body: method === 'GET' ? undefined : {} });
  });
  test('Super Admin token দিয়ে দোকানের API চলে না', async () => {
    await s.expect(401, 'GET', '/api/products', { token: su });
    await s.expect(401, 'GET', '/api/users', { token: su });
  });
  test('দোকান তৈরি (SETUP_KEY ছাড়াই) ও তালিকা', async () => {
    const body = { shop: 'second', shopName: 'Second Shop', username: 'owner', password: PASSWORD };
    await s.post('/api/super/shops', body, su);
    await s.expect(409, 'POST', '/api/super/shops', { token: su, body });
    await s.expect(400, 'POST', '/api/super/shops', { token: su, body: { ...body, shop: 'bad code' } });
    other = (await s.login('owner', PASSWORD, 'second')).body.token;
    assert.ok(other);
    const p = await s.product({ stock: 5 });
    await s.post('/api/sales', s.saleBody([[p, 1]]), t.admin);
    const [first, second] = await s.get('/api/super/shops', su);
    assert.deepEqual([first.code, first.users, first.products, first.sales, !!first.last_sale], ['main', 3, 1, 1, true]);
    assert.deepEqual([second.code, second.users, second.products, second.sales, second.last_sale], ['second', 1, 0, 0, null]);
  });
  test('user তালিকায় password-এর কিছু নেই', async () => {
    const users = await s.get('/api/super/shops/2/users', su);
    assert.deepEqual(Object.keys(users[0]).sort(), ['active', 'id', 'role', 'username']);
    for (const bad of ['99', 'abc', '1;drop']) await s.expect(404, 'GET', `/api/super/shops/${encodeURIComponent(bad)}/users`, { token: su });
  });
  test('দোকান বন্ধ ও চালু', async () => {
    await s.put('/api/super/shops/2', { active: false }, su);
    await s.expect(401, 'GET', '/api/products', { token: other });
    const r = await s.login('owner', PASSWORD, 'second');
    assert.equal(r.status, 403);
    assert.match(r.body.error, /suspended/);
    await s.expect(200, 'GET', '/api/products', { token: t.admin });
    await s.put('/api/super/shops/2', { name: 'Renamed' }, su);
    assert.equal((await s.get('/api/super/shops', su))[1].active, 0); // নাম বদলালে অবস্থা বদলায় না
    await s.put('/api/super/shops/2', { active: true }, su);
    assert.equal((await s.login('owner', PASSWORD, 'second')).body.user.shop.name, 'Renamed');
    await s.expect(400, 'PUT', '/api/super/shops/2', { token: su, body: { code: 'hijack' } });
    await s.expect(404, 'PUT', '/api/super/shops/99', { token: su, body: { active: false } });
  });
  test('password reset: নতুনটা চলে, পুরোনো password ও token বন্ধ, অন্য দোকান অক্ষত', async () => {
    const old = (await s.login('owner', PASSWORD, 'second')).body.token;
    await s.db(d => d.prepare('update shop_2.users set active=0').run());
    await s.expect(400, 'POST', '/api/super/shops/2/users/1/password', { token: su, body: { password: 'short' } });
    await s.expect(404, 'POST', '/api/super/shops/2/users/99/password', { token: su, body: { password: 'Brand-new-pass' } });
    await s.post('/api/super/shops/2/users/1/password', { password: 'Brand-new-pass' }, su);
    assert.equal((await s.login('owner', PASSWORD, 'second')).status, 401);
    await s.expect(401, 'GET', '/api/products', { token: old });
    const fresh = (await s.login('owner', 'Brand-new-pass', 'second')).body.token;
    await s.expect(200, 'GET', '/api/products', { token: fresh });
    await s.expect(200, 'GET', '/api/products', { token: t.admin }); // main-এর ১ নম্বর user বদলায়নি
    assert.equal((await s.login('admin')).status, 200);
    assert.ok((await s.get('/api/audit', fresh)).some(a => a.action === 'password_reset_by_platform'));
  });
  test('দোকানের ভেতরে password বদলালেও পুরোনো token বন্ধ হয়', async () => {
    const id = (await s.get('/api/users', t.admin)).find(u => u.username === 'cashier').id;
    await s.put(`/api/users/${id}`, { password: 'Changed-pass-1' }, t.admin);
    await s.expect(401, 'GET', '/api/products', { token: t.cashier });
  });
  test('কাজের হিসাব থাকে, password থাকে না', async () => {
    const audit = await s.get('/api/super/audit', su);
    for (const a of ['login', 'login_fail', 'shop_create', 'shop_update', 'password_reset']) assert.ok(audit.some(x => x.action === a), a);
    assert.doesNotMatch(JSON.stringify(audit), /Brand-new-pass|super-secret-pass|Test-pass/);
  });
});

describe('Super Admin চালু না থাকলে', () => {
  for (const [name, env] of [['password নেই', {}], ['password ছোট', { SUPER_ADMIN_PASSWORD: 'short' }]]) {
    test(name, async () => {
      const s = await start(env);
      try {
        assert.deepEqual(await s.get('/api/super/status'), { enabled: false });
        for (const password of ['', 'short']) assert.equal((await login(s, password, 'superadmin')).status, 403);
        // secret জানা থাকলেও বন্ধ অবস্থায় কোনো token চলে না
        const v = require('crypto').createHmac('sha256', 'test-secret').update('superadmin\0' + (env.SUPER_ADMIN_PASSWORD || '')).digest('hex').slice(0, 32);
        await s.expect(401, 'GET', '/api/super/shops', { token: jwt.sign({ v }, 'test-secret|super') });
      } finally { await s.stop(); }
    });
  }
});
