// Super Admin (সব দোকানের পরিচালক)। account database-এ থাকে না; environment variable থেকে আসে:
//   SUPER_ADMIN_USER (না দিলে "superadmin"), SUPER_ADMIN_PASSWORD (কমপক্ষে ১২ অক্ষর)
// password বদলাতে variable বদলে redeploy করুন; আগের সব Super Admin session সাথে সাথে বাতিল হয়।
// দোকানের ভেতরের বিক্রি, কাস্টমার বা টাকার হিসাব এখান থেকে দেখা যায় না; শুধু সংখ্যা আর user তালিকা।
const crypto = require('crypto');
const subscription = require('./subscription');

module.exports = ({ app, db, wrap, parse, err, log, z, jwt, bcrypt, rateLimit, secret, shopSchema, newShop, newShopFields }) => {
  const username = process.env.SUPER_ADMIN_USER || 'superadmin';
  const password = process.env.SUPER_ADMIN_PASSWORD || '';
  const enabled = password.length >= 12;
  if (password && !enabled) console.warn('WARN: SUPER_ADMIN_PASSWORD is shorter than 12 characters. Super Admin is disabled.');
  const key = secret + '|super'; // দোকানের token দিয়ে Super Admin হওয়া যায় না, উল্টোটাও না
  const digest = value => crypto.createHash('sha256').update(value).digest();
  const matches = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
  const version = crypto.createHmac('sha256', secret).update(username + '\0' + password).digest('hex').slice(0, 32);

  const platform = work => db.inSchema('platform', work);
  const record = (action, shopId, detail) => platform(() => db.prepare('insert into audit(action,shop_id,detail) values(?,?,?)').run(action, shopId, JSON.stringify(detail || {})));

  const superAuth = (req, res, next) => {
    try {
      const p = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), key);
      if (enabled && p.v === version) return next();
    } catch {}
    res.status(401).json({ error: 'Please sign in' });
  };
  const shopById = async id => {
    const shop = /^\d{1,9}$/.test(id) && await platform(() => db.prepare('select id,code,name,active from shops where id=?').get(Number(id)));
    if (!shop) throw err(404, 'Shop not found');
    return shop;
  };

  app.get('/api/super/status', wrap(async () => ({ enabled })));
  app.post('/api/super/login', rateLimit({ windowMs: 15 * 60e3, max: 5, standardHeaders: true }), wrap(async req => {
    if (!enabled) throw err(403, 'Super Admin is not set up on this server');
    const d = parse(z.object({ username: z.string().max(100), password: z.string().max(200) }), req.body);
    const ok = [matches(d.username, username), matches(d.password, password)].every(Boolean);
    await record(ok ? 'login' : 'login_fail', null, { u: d.username.slice(0, 50) });
    if (!ok) throw err(401, 'Invalid username or password');
    return { token: jwt.sign({ v: version }, key, { expiresIn: '2h' }) };
  }));

  app.get('/api/super/shops', superAuth, wrap(async () => {
    const shops = await platform(() => db.prepare(`select id,code,name,active,created_at,${subscription.SHOP_COLUMNS} from shops order by id`).all());
    const out = [];
    for (const shop of shops) {
      const stats = await db.inSchema(shopSchema(shop.id), () => db.prepare(`select
        (select count(*) from users where active=1) users,
        (select count(*) from products where active=1 and is_demo=0) products,
        (select count(*) from sales where is_demo=0) sales,
        (select max(created_at) from sales where is_demo=0) last_sale`).get());
      out.push({ ...shop, ...stats });
    }
    return out;
  }));
  app.post('/api/super/shops', superAuth, wrap(async req => {
    const shop = await newShop(parse(z.object(newShopFields), req.body), { onlyFirst: false });
    await record('shop_create', shop.id, { code: shop.code });
    return { id: shop.id, code: shop.code };
  }));
  app.put('/api/super/shops/:id', superAuth, wrap(async req => {
    const d = parse(z.object({ active: z.boolean().optional(), name: z.string().trim().min(1).max(100).optional() }).strict(), req.body);
    const shop = await shopById(req.params.id);
    const active = d.active === undefined ? shop.active : Number(d.active), name = d.name ?? shop.name;
    await platform(() => db.prepare('update shops set active=?,name=? where id=?').run(active, name, shop.id));
    await record('shop_update', shop.id, d);
    return { ok: true };
  }));
  app.get('/api/super/shops/:id/users', superAuth, wrap(async req => {
    const shop = await shopById(req.params.id);
    return db.inSchema(shopSchema(shop.id), () => db.prepare('select id,username,role,active from users order by id').all());
  }));
  app.post('/api/super/shops/:id/users/:userId/password', superAuth, wrap(async req => {
    const d = parse(z.object({ password: z.string().min(8).max(100) }), req.body);
    const shop = await shopById(req.params.id);
    const userId = /^\d{1,9}$/.test(req.params.userId) ? Number(req.params.userId) : 0;
    const hash = bcrypt.hashSync(d.password, 12);
    const user = await db.inSchema(shopSchema(shop.id), () => db.transaction(async () => {
      const found = await db.prepare('select username from users where id=?').get(userId);
      if (!found) throw err(404, 'User not found');
      // reset করলে বন্ধ account আবার চালু হয়, যাতে আটকে যাওয়া admin ঢুকতে পারে
      await db.prepare('update users set pass_hash=?,active=1 where id=?').run(hash, userId);
      await log(null, 'password_reset_by_platform', { u: found.username });
      return found;
    })());
    await record('password_reset', shop.id, { u: user.username });
    return { ok: true };
  }));
  subscription.superRoutes({ app, db, wrap, parse, err, z, superAuth, record, shopById });
  app.get('/api/super/audit', superAuth, wrap(async () => platform(() => db.prepare(
    'select a.id,a.action,a.detail,a.at,s.code shop from audit a left join shops s on s.id=a.shop_id order by a.id desc limit 100').all())));
};
