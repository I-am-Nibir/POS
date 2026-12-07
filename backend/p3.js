// Phase 4 (P3, safe part only): multi-branch stock transfers + basic promotions.
// Deliberately narrow so the existing single-stock sale flow cannot break:
//  - POST /api/sales still reads/writes products.stock only (backend/server.js).
//  - branch_stock is a per-branch view. For the DEFAULT branch its row is kept
//    exactly equal to products.stock (adjustBranch below); for other branches
//    it is independent. Stock in a non-default branch is tracked, not sold.
//  - Promotions are stored + previewed here, but NOT applied at sale time.
//    The hook point is backend/server.js POST /api/sales, right after the
//    coupon line (`if (d.coupon) ...`), and the rule there must be: a sale
//    with a coupon skips promotions entirely (same mutual-exclusion rule as
//    store credit / voucher). See P3_API.md.
const crypto = require('crypto');
const { TZ } = require('./tz');
const { pageList, pageParams, like } = require('./pagination');

const r2 = n => Math.round(n * 100) / 100;
const dstr = v => (v instanceof Date ? v.toISOString().slice(0, 10) : (v ? String(v).slice(0, 10) : null));

// Pure promotion maths (no DB): lines [{id, price, qty, category}],
// promos [{id, name, type, product_id, category, buy_qty, get_qty, value,
// active, starts_at, ends_at}]. today is 'YYYY-MM-DD' (shop date).
//  - buy_x_get_y: for every (buy+get) units of the same product, `get` are free.
//  - category_percent: value% off every line in the category.
// Inactive or out-of-window promotions are ignored. Discount never exceeds
// the subtotal. Exported for unit tests (backend/test/promotions-pure.test.js).
function applyPromotions(lines, promos, today) {
  const subtotal = r2(lines.reduce((a, l) => a + l.price * l.qty, 0));
  const details = [];
  let discount = 0;
  for (const p of promos || []) {
    if (!p.active) continue;
    const from = dstr(p.starts_at), to = dstr(p.ends_at);
    if ((from && today < from) || (to && today > to)) continue;
    let d = 0;
    if (p.type === 'buy_x_get_y' && p.buy_qty >= 1 && p.get_qty >= 1) {
      for (const l of lines) {
        if (l.id !== p.product_id) continue;
        const free = Math.floor(l.qty / (p.buy_qty + p.get_qty)) * p.get_qty;
        d += free * l.price;
      }
    } else if (p.type === 'category_percent' && p.value > 0 && p.value <= 100 && p.category) {
      for (const l of lines) {
        if (l.category !== p.category) continue;
        d += r2(l.price * l.qty * p.value / 100);
      }
    }
    d = r2(d);
    if (d > 0) { discount = r2(discount + d); details.push({ promotionId: p.id, name: p.name, type: p.type, discount: d }); }
  }
  discount = Math.min(discount, subtotal);
  return { subtotal, discount, details };
}

module.exports = ({ app, db, auth, wrap, parse, err, log, z }) => {
  const M = auth('admin', 'manager'), A = auth('admin');
  const idParam = req => { const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) throw err(400, 'Invalid id'); return id; };
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const today = async () => (await db.prepare('select (utc_now()+?::interval)::date d').get(TZ)).d;

  const branchRow = async id => {
    const b = await db.prepare('select * from branches where id=?').get(id);
    if (!b) throw err(404, 'Branch not found');
    return b;
  };

  // Move `delta` units of a product into/out of one branch's stock.
  // Default branch: products.stock is authoritative (the sale flow uses it),
  // so update it first and mirror the new value into branch_stock.
  // Other branches: only their branch_stock row moves.
  const adjustBranch = async (branch, productId, delta) => {
    if (branch.is_default) {
      const p = await db.prepare('select stock, name from products where id=?').get(productId);
      if (!p) throw err(400, 'Product not found');
      if (p.stock + delta < 0) throw err(409, `Not enough stock at ${branch.name}: ${p.name}`);
      await db.prepare('update products set stock=stock+? where id=?').run(delta, productId);
      const ns = p.stock + delta;
      await db.prepare(`insert into branch_stock(branch_id,product_id,qty) values(?,?,?)
        on conflict(branch_id,product_id) do update set qty=excluded.qty`).run(branch.id, productId, ns);
    } else {
      const row = await db.prepare('select qty from branch_stock where branch_id=? and product_id=?').get(branch.id, productId);
      const cur = row ? row.qty : 0;
      if (cur + delta < 0) throw err(409, `Not enough stock at ${branch.name}`);
      await db.prepare(`insert into branch_stock(branch_id,product_id,qty) values(?,?,?)
        on conflict(branch_id,product_id) do update set qty=excluded.qty`).run(branch.id, productId, cur + delta);
    }
  };

  // ---------- Branches ----------
  app.get('/api/branches', auth(), wrap(async () => db.prepare(
    'select b.*, (select coalesce(sum(qty),0) from branch_stock where branch_id=b.id) stock_units from branches b order by b.is_default desc, b.id').all()));
  app.post('/api/branches', A, wrap(async req => {
    const d = parse(z.object({
      name: z.string().trim().min(1).max(120), code: z.string().trim().min(1).max(40),
      address: z.string().max(300).optional(), phone: z.string().max(30).optional(),
      isDefault: z.boolean().optional(),
    }), req.body);
    return db.transaction(async () => {
      const count = (await db.prepare('select count(*) n from branches').get()).n;
      const isDefault = d.isDefault || count === 0; // first branch is the default
      if (isDefault) await db.prepare('update branches set is_default=0').run();
      try {
        const r = await db.prepare('insert into branches(name,code,address,phone,is_default) values(?,?,?,?,?)')
          .run(d.name, d.code, d.address || null, d.phone || null, isDefault ? 1 : 0);
        await log(req.user.id, 'branch_create', { id: r.lastInsertRowid, code: d.code, isDefault });
        return { id: r.lastInsertRowid, isDefault };
      } catch (e) { if (e.code !== '23505') throw e; throw err(409, 'This branch code already exists'); }
    })();
  }));
  app.get('/api/branches/:id/stock', auth(), wrap(async (req, res) => {
    await branchRow(idParam(req));
    const q = String(req.query.q || '').trim(), pat = like(q);
    return pageList(db, res, req.query, 100,
      'select count(*) n from branch_stock bs join products p on p.id=bs.product_id where bs.branch_id=? and (?=\'\' or p.name ilike ? or p.sku ilike ?)',
      [req.params.id, q, pat, pat],
      'select bs.qty, p.id, p.name, p.sku, p.price, p.category from branch_stock bs join products p on p.id=bs.product_id where bs.branch_id=? and (?=\'\' or p.name ilike ? or p.sku ilike ?) order by p.name',
      [req.params.id, q, pat, pat]);
  }));

  // ---------- Stock transfers ----------
  const transferRow = async id => {
    const t = await db.prepare(`select st.*, fb.name from_name, tb.name to_name
      from stock_transfers st join branches fb on fb.id=st.from_branch_id join branches tb on tb.id=st.to_branch_id where st.id=?`).get(id);
    if (!t) throw err(404, 'Stock transfer not found');
    t.items = await db.prepare('select sti.*, p.name product_name, p.sku from stock_transfer_items sti left join products p on p.id=sti.product_id where sti.transfer_id=? order by sti.id').all(id);
    return t;
  };
  app.post('/api/stock-transfers', M, wrap(async req => {
    const d = parse(z.object({
      fromBranchId: z.number().int(), toBranchId: z.number().int(),
      note: z.string().max(500).optional(),
      items: z.array(z.object({ productId: z.number().int(), qty: z.number().int().positive().max(100000) })).min(1).max(200),
    }), req.body);
    return db.transaction(async () => {
      if (d.fromBranchId === d.toBranchId) throw err(400, 'Source and destination branches must differ');
      const from = await branchRow(d.fromBranchId), to = await branchRow(d.toBranchId);
      if (!from.active || !to.active) throw err(409, 'A deactivated branch cannot send or receive stock');
      for (const i of d.items) if (!await db.prepare('select 1 from products where id=?').get(i.productId)) throw err(400, 'Product not found');
      const no = 'TRF-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomInt(100, 999);
      const r = await db.prepare('insert into stock_transfers(transfer_no,from_branch_id,to_branch_id,note,created_by) values(?,?,?,?,?)')
        .run(no, d.fromBranchId, d.toBranchId, d.note || null, req.user.id);
      for (const i of d.items) await db.prepare('insert into stock_transfer_items(transfer_id,product_id,qty) values(?,?,?)').run(r.lastInsertRowid, i.productId, i.qty);
      await log(req.user.id, 'stock_transfer_create', { id: r.lastInsertRowid, transferNo: no });
      return { id: r.lastInsertRowid, transferNo: no, status: 'draft' };
    })();
  }));
  app.get('/api/stock-transfers', M, wrap(async (req, res) => {
    const { limit, offset } = pageParams(req.query, 100);
    const status = ['draft', 'approved', 'completed', 'cancelled'].includes(req.query.status) ? req.query.status : null;
    const where = status ? 'where st.status=?' : '', args = status ? [status] : [];
    const total = (await db.prepare(`select count(*) n from stock_transfers st ${where}`).get(...args)).n;
    res.set('X-Total-Count', String(total));
    return db.prepare(`select st.*, fb.name from_name, tb.name to_name from stock_transfers st
      join branches fb on fb.id=st.from_branch_id join branches tb on tb.id=st.to_branch_id
      ${where} order by st.id desc limit ? offset ?`).all(...args, limit, offset);
  }));
  app.get('/api/stock-transfers/:id', M, wrap(async req => transferRow(idParam(req))));
  app.post('/api/stock-transfers/:id/approve', M, wrap(async req => db.transaction(async () => {
    const t = await db.prepare('select * from stock_transfers where id=?').get(idParam(req));
    if (!t) throw err(404, 'Stock transfer not found');
    if (t.status !== 'draft') throw err(409, `Only a draft transfer can be approved (status: ${t.status})`);
    await db.prepare('update stock_transfers set status=?, approved_by=? where id=?').run('approved', req.user.id, t.id);
    await log(req.user.id, 'stock_transfer_approve', { id: t.id });
    return { ok: 1, status: 'approved' };
  })()));
  // The only step that moves stock. Approved -> completed, one transaction:
  // source loses the qty first (409 if it does not have it), then dest gains it.
  app.post('/api/stock-transfers/:id/complete', M, wrap(async req => db.transaction(async () => {
    const t = await db.prepare('select * from stock_transfers where id=?').get(idParam(req));
    if (!t) throw err(404, 'Stock transfer not found');
    if (t.status !== 'approved') throw err(409, `Only an approved transfer can be completed (status: ${t.status})`);
    const from = await branchRow(t.from_branch_id), to = await branchRow(t.to_branch_id);
    if (!from.active || !to.active) throw err(409, 'A deactivated branch cannot send or receive stock');
    const items = await db.prepare('select * from stock_transfer_items where transfer_id=? order by id').all(t.id);
    for (const i of items) await adjustBranch(from, i.product_id, -i.qty);
    for (const i of items) await adjustBranch(to, i.product_id, i.qty);
    await db.prepare("update stock_transfers set status='completed', completed_at=utc_now() where id=?").run(t.id);
    await log(req.user.id, 'stock_transfer_complete', { id: t.id, transferNo: t.transfer_no });
    return { ok: 1, status: 'completed' };
  })()));
  app.post('/api/stock-transfers/:id/cancel', M, wrap(async req => db.transaction(async () => {
    const t = await db.prepare('select * from stock_transfers where id=?').get(idParam(req));
    if (!t) throw err(404, 'Stock transfer not found');
    if (!['draft', 'approved'].includes(t.status)) throw err(409, `A ${t.status} transfer cannot be cancelled`);
    await db.prepare("update stock_transfers set status='cancelled' where id=?").run(t.id);
    await log(req.user.id, 'stock_transfer_cancel', { id: t.id });
    return { ok: 1, status: 'cancelled' };
  })()));

  // ---------- Promotions ----------
  const promoRow = async id => {
    const p = await db.prepare('select * from promotions where id=?').get(id);
    if (!p) throw err(404, 'Promotion not found');
    return p;
  };
  app.get('/api/promotions', auth(), wrap(async () => db.prepare(
    'select pr.*, p.name product_name from promotions pr left join products p on p.id=pr.product_id order by pr.active desc, pr.id desc').all()));
  app.post('/api/promotions', M, wrap(async req => {
    const d = parse(z.object({
      name: z.string().trim().min(1).max(120), type: z.enum(['buy_x_get_y', 'category_percent']),
      productId: z.number().int().optional(), category: z.string().trim().min(1).max(40).optional(),
      buyQty: z.number().int().min(1).max(100).optional(), getQty: z.number().int().min(1).max(100).optional(),
      value: z.number().min(0).max(100).optional(),
      startsAt: z.string().regex(dateRe).optional(), endsAt: z.string().regex(dateRe).optional(),
    }), req.body);
    if (d.type === 'buy_x_get_y' && (!d.productId || !d.buyQty || !d.getQty)) throw err(400, 'Buy-X-get-Y needs a product, buyQty and getQty');
    if (d.type === 'category_percent' && (!d.category || !d.value)) throw err(400, 'A category discount needs a category and a percent value');
    if (d.startsAt && d.endsAt && d.startsAt > d.endsAt) throw err(400, 'Start date is after the end date');
    if (d.productId && !await db.prepare('select 1 from products where id=?').get(d.productId)) throw err(400, 'Product not found');
    const r = await db.prepare(`insert into promotions(name,type,product_id,category,buy_qty,get_qty,value,starts_at,ends_at,created_by)
      values(?,?,?,?,?,?,?,?,?,?)`).run(d.name, d.type, d.productId || null, d.category || null,
      d.buyQty || null, d.getQty || null, d.value ?? null, d.startsAt || null, d.endsAt || null, req.user.id);
    await log(req.user.id, 'promotion_create', { id: r.lastInsertRowid, type: d.type });
    return { id: r.lastInsertRowid };
  }));
  app.put('/api/promotions/:id/toggle', M, wrap(async req => {
    const p = await promoRow(idParam(req));
    await db.prepare('update promotions set active=? where id=?').run(p.active ? 0 : 1, p.id);
    await log(req.user.id, 'promotion_toggle', { id: p.id, active: p.active ? 0 : 1 });
    return { ok: 1, active: p.active ? 0 : 1 };
  }));
  // Preview only: shows what the active promotions would take off a cart.
  // Does NOT change any sale, coupon or stock. Sale-time use is remaining work.
  app.post('/api/promotions/preview', auth(), wrap(async req => {
    const d = parse(z.object({
      items: z.array(z.object({ id: z.number().int(), qty: z.number().int().positive().max(10000) })).min(1).max(200),
    }), req.body);
    const lines = [];
    for (const it of d.items) {
      const p = await db.prepare('select id, price, category from products where id=? and active=1').get(it.id);
      if (!p) throw err(400, 'Product not found');
      lines.push({ id: p.id, price: Number(p.price), qty: it.qty, category: p.category });
    }
    const promos = await db.prepare(`select * from promotions where active=1
      and (starts_at is null or starts_at <= (utc_now()+?::interval)::date)
      and (ends_at is null or ends_at >= (utc_now()+?::interval)::date)`).all(TZ, TZ);
    return applyPromotions(lines, promos, await today());
  }));

  return { applyPromotions };
};

module.exports.applyPromotions = applyPromotions;
