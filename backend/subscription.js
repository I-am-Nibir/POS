// Subscription ও manual payment। দোকানের admin bKash/Nagad-এ টাকা পাঠিয়ে Transaction ID জমা দেয়;
// Super Admin নিজের account মিলিয়ে অনুমোদন করলে তবেই মেয়াদ বাড়ে।
const DAY = 864e5;
// দোকানের মেয়াদ শেষ হলেও যে লেখার কাজ চলে: টাকা জমা দেওয়া, আর খোলা শিফটের ড্রয়ার বন্ধ করা
const ALWAYS_ALLOWED = new Set(['/api/subscription/payments', '/api/shifts/close']);

// মেয়াদ শেষ দোকানে শুধু পড়া যায়। ব্যতিক্রম: মেয়াদ থাকতে offline-এ করা বিক্রি পরে sync হতে পারে
// (বিক্রির সময় ৭ দিনের বেশি পুরনো হলে /api/sales নিজেই বাতিল করে)।
function blockedByExpiry(shop, req) {
  if (!shop.expired || req.method === 'GET' || req.method === 'HEAD') return false;
  const path = req.route?.path;
  if (ALWAYS_ALLOWED.has(path)) return false;
  if (path === '/api/sales' && typeof req.body?.at === 'string' && Date.parse(req.body.at) < shop.expires_at.getTime()) return false;
  return true;
}

const summary = shop => ({
  expiresAt: shop.expires_at,
  trial: !!shop.trial,
  expired: !!shop.expired,
  daysLeft: shop.expires_at ? Math.max(0, Math.ceil((shop.expires_at - Date.now()) / DAY)) : null,
});
const SHOP_COLUMNS = 'expires_at,trial,coalesce(expires_at<=now(),false) expired';

const billingDefaults = { bkash: '', nagad: '', note: '' };

function routes({ app, db, auth, wrap, parse, err, log, z }) {
  const platform = work => db.inSchema('platform', work);
  const billing = async () => {
    const row = await db.prepare("select value from settings where key='billing'").get();
    return { ...billingDefaults, ...(row ? JSON.parse(row.value) : {}) };
  };

  // সবাই মেয়াদ দেখতে পায়; দাম, নম্বর ও payment-এর তালিকা শুধু admin
  app.get('/api/subscription', auth(), wrap(async req => platform(() => db.snapshot(async () => {
    const shop = await db.prepare(`select ${SHOP_COLUMNS} from shops where id=?`).get(req.shop.id);
    if (req.user.role !== 'admin') return summary(shop);
    return {
      ...summary(shop),
      plans: await db.prepare('select id,name,price,days from plans where active=1 order by price,id').all(),
      billing: await billing(),
      payments: await db.prepare('select id,plan_name,days,amount,method,sender,trx_id,status,note,created_at,decided_at from payments where shop_id=? order by id desc limit 50').all(req.shop.id),
    };
  })())));

  const Payment = z.object({
    planId: z.number().int().positive().max(2147483647),
    amount: z.number().positive(), // দোকান যে দাম দেখে টাকা পাঠিয়েছে
    method: z.enum(['bkash', 'nagad']),
    sender: z.string().trim().regex(/^01[3-9]\d{8}$/),
    trxId: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6,30}$/),
  });
  app.post('/api/subscription/payments', auth('admin'), wrap(async req => {
    const d = parse(Payment, req.body);
    await platform(() => db.transaction(async () => {
      const plan = await db.prepare('select * from plans where id=? and active=1').get(d.planId);
      if (!plan) throw err(400, 'This plan is not available');
      if (plan.price !== d.amount) throw err(409, 'The plan price has changed. Refresh and check again');
      if (!(await billing())[d.method]) throw err(400, 'This payment method is not available');
      if (await db.prepare("select 1 from payments where shop_id=? and status='pending'").get(req.shop.id))
        throw err(409, 'A payment is already waiting for approval');
      if (await db.prepare("select 1 from payments where trx_id=? and status<>'rejected'").get(d.trxId))
        throw err(409, 'This transaction ID has already been used');
      await db.prepare('insert into payments(shop_id,plan_id,plan_name,days,amount,method,sender,trx_id) values(?,?,?,?,?,?,?,?)')
        .run(req.shop.id, plan.id, plan.name, plan.days, plan.price, d.method, d.sender, d.trxId);
    })());
    await log(req.user.id, 'subscription_payment', { method: d.method, trx: d.trxId, amount: d.amount });
    return { ok: true };
  }));
}

// Super Admin-এর অংশ (super.js থেকে ডাকা হয়, superAuth সেখানকার)
function superRoutes({ app, db, wrap, parse, err, z, superAuth, record, shopById }) {
  const platform = work => db.inSchema('platform', work);
  const id = value => (/^\d{1,9}$/.test(value) ? Number(value) : 0);
  const fields = {
    name: z.string().trim().min(1).max(60),
    price: z.number().positive().max(10000000).multipleOf(0.01),
    days: z.number().int().min(1).max(3650),
  };

  app.get('/api/super/plans', superAuth, wrap(async () => platform(() => db.prepare('select id,name,price,days,active from plans order by active desc,price,id').all())));
  app.post('/api/super/plans', superAuth, wrap(async req => {
    const d = parse(z.object(fields).strict(), req.body);
    const r = await platform(() => db.prepare('insert into plans(name,price,days) values(?,?,?)').run(d.name, d.price, d.days));
    await record('plan_create', null, d);
    return { id: r.lastInsertRowid };
  }));
  app.put('/api/super/plans/:id', superAuth, wrap(async req => {
    const d = parse(z.object({ name: fields.name.optional(), price: fields.price.optional(), days: fields.days.optional(), active: z.boolean().optional() }).strict(), req.body);
    await platform(() => db.transaction(async () => {
      const p = await db.prepare('select * from plans where id=?').get(id(req.params.id));
      if (!p) throw err(404, 'Plan not found');
      await db.prepare('update plans set name=?,price=?,days=?,active=? where id=?')
        .run(d.name ?? p.name, d.price ?? p.price, d.days ?? p.days, d.active === undefined ? p.active : Number(d.active), p.id);
    })());
    await record('plan_update', null, { id: id(req.params.id), ...d });
    return { ok: true };
  }));

  const number = z.string().trim().regex(/^(01[3-9]\d{8})?$/);
  app.get('/api/super/billing', superAuth, wrap(async () => platform(async () => {
    const row = await db.prepare("select value from settings where key='billing'").get();
    return { ...billingDefaults, ...(row ? JSON.parse(row.value) : {}) };
  })));
  app.put('/api/super/billing', superAuth, wrap(async req => {
    const d = parse(z.object({ bkash: number, nagad: number, note: z.string().trim().max(500) }).strict(), req.body);
    await platform(() => db.prepare("insert into settings(key,value) values('billing',?) on conflict(key) do update set value=excluded.value").run(JSON.stringify(d)));
    await record('billing_update', null, { bkash: d.bkash, nagad: d.nagad });
    return { ok: true };
  }));

  // অপেক্ষমাণগুলো সবার আগে
  app.get('/api/super/payments', superAuth, wrap(async () => platform(() => db.prepare(`select p.*,s.code shop,s.name shop_name from payments p
    join shops s on s.id=p.shop_id order by (p.status='pending') desc,p.id desc limit 200`).all())));

  const decide = (status, work) => wrap(async req => {
    const d = parse(z.object({ note: z.string().trim().max(200).optional() }).strict(), req.body || {});
    const payment = await platform(() => db.transaction(async () => {
      const p = await db.prepare('select * from payments where id=?').get(id(req.params.id));
      if (!p) throw err(404, 'Payment not found');
      if (p.status !== 'pending') throw err(409, 'This payment has already been decided');
      await db.prepare('update payments set status=?,note=?,decided_at=now() where id=?').run(status, d.note || null, p.id);
      await work(p);
      return p;
    })());
    await record('payment_' + status, payment.shop_id, { trx: payment.trx_id, amount: payment.amount, days: payment.days });
    return { ok: true };
  });
  app.post('/api/super/payments/:id/approve', superAuth, decide('approved', async p => {
    // বাকি থাকা দিন নষ্ট হয় না; মেয়াদ শেষ হয়ে থাকলে আজ থেকে গোনা হয়। আজীবন দোকান আজীবনই থাকে।
    await db.prepare(`update shops set expires_at=case when expires_at is null then null else greatest(expires_at,now())+make_interval(days=>?::int) end,
      trial=0 where id=?`).run(p.days, p.shop_id);
  }));
  app.post('/api/super/payments/:id/reject', superAuth, decide('rejected', async () => {}));

  // হাতে মেয়াদ ঠিক করা (অসম্ভব তারিখ database বাতিল করে, তাতে 400): তারিখ দিলে সেদিন রাত ১২টা (Asia/Dhaka) পর্যন্ত, null দিলে আজীবন
  app.put('/api/super/shops/:id/subscription', superAuth, wrap(async req => {
    const d = parse(z.object({ expiresOn: z.string().regex(/^20\d\d-\d\d-\d\d$/).nullable() }).strict(), req.body);
    const shop = await shopById(req.params.id);
    await platform(() => db.prepare("update shops set expires_at=(?::date + 1)::timestamp at time zone 'Asia/Dhaka',trial=0 where id=?").run(d.expiresOn, shop.id));
    await record('subscription_set', shop.id, d);
    return { ok: true };
  }));
}

module.exports = { routes, superRoutes, blockedByExpiry, summary, SHOP_COLUMNS };
