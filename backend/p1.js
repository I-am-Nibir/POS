// Phase 2 (P1) business features: purchase orders, customer edit/merge/detail,
// NBR VAT report, stocktake + batch/expiry, due ageing, stock reports,
// exchange receipt, payment-gateway + notification scaffolds.
const crypto = require('crypto'), { TZ } = require('./tz');
const { pageList, pageParams, like } = require('./pagination');
const gateway = require('./gateway');
const notify = require('./notify');
const { normalizePhone } = require('./phone');

module.exports = ({ app, db, auth, wrap, parse, err, log, z, vat_, currentVat }) => {
  const M = auth('admin', 'manager'), A = auth('admin');
  const r2 = n => Math.round(n * 100) / 100;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const demo = async () => (await app.locals.demoOn() ? 1 : 0);
  const idParam = req => { const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) throw err(400, 'Invalid id'); return id; };
  const today = async () => (await db.prepare("select (utc_now()+?::interval)::date d").get(TZ)).d;
  const parseDate = s => new Date(String(s).replace(' ', 'T') + 'Z').getTime();

  // ---------- Purchase orders ----------
  const poRow = async id => {
    const po = await db.prepare('select po.*, s.name supplier_name, s.phone supplier_phone from purchase_orders po left join suppliers s on s.id=po.supplier_id where po.id=?').get(id);
    if (!po) throw err(404, 'Purchase order not found');
    po.items = await db.prepare('select poi.*, p.name product_name, p.sku from purchase_order_items poi left join products p on p.id=poi.product_id where poi.purchase_order_id=? order by poi.id').all(id);
    return po;
  };
  app.post('/api/purchase-orders', M, wrap(async req => {
    const d = parse(z.object({
      supplierId: z.number().int(), note: z.string().max(500).optional(), expectedDate: z.string().regex(dateRe).optional(),
      items: z.array(z.object({ id: z.number().int(), qty: z.number().int().positive().max(100000), cost: z.number().min(0), batchNo: z.string().max(40).optional(), expiryDate: z.string().regex(dateRe).optional() })).min(1).max(200),
    }), req.body);
    return db.transaction(async () => {
      if (!await db.prepare('select 1 from suppliers where id=?').get(d.supplierId)) throw err(404, 'Supplier not found');
      for (const i of d.items) if (!await db.prepare('select 1 from products where id=?').get(i.id)) throw err(400, 'Product not found');
      const total = r2(d.items.reduce((a, i) => a + i.qty * i.cost, 0));
      const poNumber = 'PO-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomInt(100, 999);
      const poId = (await db.prepare('insert into purchase_orders(po_number,supplier_id,status,total,note,expected_date,created_by) values(? ,?,\'draft\',?,?,?,?)').run(poNumber, d.supplierId, total, d.note || null, d.expectedDate || null, req.user.id)).lastInsertRowid;
      for (const i of d.items) await db.prepare('insert into purchase_order_items(purchase_order_id,product_id,qty,cost,batch_no,expiry_date) values(?,?,?,?,?,?)').run(poId, i.id, i.qty, i.cost, i.batchNo || null, i.expiryDate || null);
      await log(req.user.id, 'purchase_order_create', { id: poId, poNumber, total });
      return { id: poId, poNumber, total };
    })();
  }));
  app.get('/api/purchase-orders', M, wrap(async (req, res) => {
    const q = String(req.query.q || '').trim(), pat = like(q);
    const where = `where (?='' or po.po_number ilike ? or coalesce(s.name,'') ilike ?)`;
    const total = (await db.prepare(`select count(*) n from purchase_orders po left join suppliers s on s.id=po.supplier_id ${where}`).get(q, pat, pat)).n;
    res.set('X-Total-Count', String(total));
    const { limit, offset } = pageParams(req.query, 100);
    return db.prepare(`select po.*, s.name supplier_name from purchase_orders po left join suppliers s on s.id=po.supplier_id ${where} order by po.id desc limit ? offset ?`).all(q, pat, pat, limit, offset);
  }));
  app.get('/api/purchase-orders/:id', M, wrap(async req => poRow(idParam(req))));
  const PO_NEXT = { draft: ['ordered', 'cancelled'], ordered: ['cancelled'], received: [], cancelled: [] };
  app.put('/api/purchase-orders/:id/status', M, wrap(async req => {
    const d = parse(z.object({ status: z.enum(['draft', 'ordered', 'received', 'cancelled']) }), req.body);
    return db.transaction(async () => {
      const po = await db.prepare('select * from purchase_orders where id=?').get(idParam(req));
      if (!po) throw err(404, 'Purchase order not found');
      if (d.status === 'received') throw err(400, 'Use the receive endpoint to mark an order received');
      if (!PO_NEXT[po.status].includes(d.status)) throw err(409, `Cannot change status from ${po.status} to ${d.status}`);
      await db.prepare('update purchase_orders set status=? where id=?').run(d.status, po.id);
      await log(req.user.id, 'purchase_order_status', { id: po.id, from: po.status, to: d.status });
      return { ok: 1, status: d.status };
    })();
  }));
  // Receive: full order when items is omitted, otherwise the listed lines.
  // Writes a legacy purchases row too, so old purchase reports keep working.
  app.post('/api/purchase-orders/:id/receive', M, wrap(async req => {
    const d = parse(z.object({
      paid: z.number().min(0).default(0),
      items: z.array(z.object({ productId: z.number().int(), qty: z.number().int().positive().max(100000), cost: z.number().min(0).optional(), batchNo: z.string().max(40).optional(), expiryDate: z.string().regex(dateRe).optional() })).min(1).max(200).optional(),
    }), req.body);
    return db.transaction(async () => {
      const po = await db.prepare('select * from purchase_orders where id=?').get(idParam(req));
      if (!po) throw err(404, 'Purchase order not found');
      if (po.status !== 'ordered') throw err(409, `Only an ordered purchase order can be received (status: ${po.status})`);
      const lines = await db.prepare('select * from purchase_order_items where purchase_order_id=? order by id').all(po.id);
      const recv = d.items
        ? d.items.map(x => { const line = lines.find(l => l.product_id === x.productId); if (!line) throw err(400, 'Received product is not on this order'); return { line, qty: x.qty, cost: x.cost ?? line.cost, batchNo: x.batchNo ?? line.batch_no, expiryDate: x.expiryDate ?? line.expiry_date }; })
        : lines.map(line => ({ line, qty: line.qty - line.received_qty, cost: line.cost, batchNo: line.batch_no, expiryDate: line.expiry_date }));
      for (const r of recv) {
        if (r.qty <= 0) throw err(400, 'Nothing left to receive for a listed product');
        if (r.line.received_qty + r.qty > r.line.qty) throw err(409, 'Received quantity exceeds the ordered quantity');
        if (!await db.prepare('select 1 from products where id=?').get(r.line.product_id)) throw err(400, 'Product not found');
      }
      const total = r2(recv.reduce((a, r) => a + r.qty * r.cost, 0));
      if (d.paid > total) throw err(400, 'Paid amount is more than the received total');
      const purchaseId = (await db.prepare('insert into purchases(supplier_id,total,paid,user_id) values(?,?,?,?)').run(po.supplier_id, total, d.paid, req.user.id)).lastInsertRowid;
      for (const r of recv) {
        await db.prepare('insert into purchase_items(purchase_id,product_id,qty,cost) values(?,?,?,?)').run(purchaseId, r.line.product_id, r.qty, r.cost);
        await db.prepare('update products set stock=stock+?, cost=?, batch_no=coalesce(?,batch_no), expiry_date=coalesce(?,expiry_date) where id=?').run(r.qty, r.cost, r.batchNo || null, r.expiryDate || null, r.line.product_id);
        await db.prepare('update purchase_order_items set received_qty=received_qty+? where id=?').run(r.qty, r.line.id);
      }
      await db.prepare('update suppliers set due=due+? where id=?').run(r2(total - d.paid), po.supplier_id);
      const left = (await db.prepare('select coalesce(sum(qty-received_qty),0) n from purchase_order_items where purchase_order_id=?').get(po.id)).n;
      const status = left === 0 ? 'received' : 'ordered';
      await db.prepare("update purchase_orders set status=?, received_at=case when ?= 'received' then utc_now() else received_at end where id=?").run(status, status, po.id);
      await log(req.user.id, 'purchase_order_receive', { poId: po.id, purchaseId, total, paid: d.paid, status });
      return { id: purchaseId, poId: po.id, total, paid: d.paid, status };
    })();
  }));

  // ---------- Suppliers: edit, ledger, delete ----------
  app.put('/api/suppliers/:id', M, wrap(async req => {
    const d = parse(z.object({ name: z.string().min(1).max(100).optional(), phone: z.string().max(20).optional().nullable(), address: z.string().max(200).optional().nullable() }), req.body);
    return db.transaction(async () => {
      const s = await db.prepare('select * from suppliers where id=?').get(idParam(req));
      if (!s) throw err(404, 'Supplier not found');
      const next = { name: d.name ?? s.name, phone: d.phone === undefined ? s.phone : d.phone, address: d.address === undefined ? s.address : d.address };
      await db.prepare('update suppliers set name=?, phone=?, address=? where id=?').run(next.name, next.phone, next.address, s.id);
      await log(req.user.id, 'supplier_update', { id: s.id, ...next });
      return { ok: 1 };
    })();
  }));
  app.get('/api/suppliers/:id/ledger', M, wrap(async req => {
    const id = idParam(req);
    const s = await db.prepare('select * from suppliers where id=?').get(id);
    if (!s) throw err(404, 'Supplier not found');
    const purchases = await db.prepare('select * from purchases where supplier_id=? order by id desc').all(id);
    for (const p of purchases) p.items = await db.prepare('select pi.*, pr.name product_name from purchase_items pi left join products pr on pr.id=pi.product_id where pi.purchase_id=? order by pi.id').all(p.id);
    const payments = await db.prepare('select sp.*, u.username paid_by_name from supplier_payments sp left join users u on u.id=sp.paid_by where sp.supplier_id=? order by sp.id desc').all(id);
    const purchased = r2(purchases.reduce((a, p) => a + Number(p.total || 0), 0));
    const paid = r2(purchases.reduce((a, p) => a + Number(p.paid || 0), 0) + payments.reduce((a, p) => a + Number(p.amount || 0), 0));
    return { supplier: s, due: r2(s.due || 0), totals: { purchased, paid, due: r2(s.due || 0) }, purchases, payments };
  }));
  app.delete('/api/suppliers/:id', M, wrap(async req => {
    return db.transaction(async () => {
      const s = await db.prepare('select * from suppliers where id=?').get(idParam(req));
      if (!s) throw err(404, 'Supplier not found');
      if (Number(s.due || 0) > 0.005) throw err(409, 'Supplier still has an outstanding due balance');
      const open = await db.prepare("select 1 from purchase_orders where supplier_id=? and status in('draft','ordered') limit 1").get(s.id);
      if (open) throw err(409, 'Supplier has an open purchase order');
      await db.prepare('delete from suppliers where id=?').run(s.id);
      await log(req.user.id, 'supplier_delete', { id: s.id, name: s.name });
      return { ok: 1 };
    })();
  }));

  // ---------- Expenses: edit ----------
  app.put('/api/expenses/:id', M, wrap(async req => {
    const d = parse(z.object({ title: z.string().min(1).max(100).optional(), amount: z.number().positive().optional(), category: z.string().max(40).optional(), date: z.string().regex(dateRe).optional() }), req.body);
    return db.transaction(async () => {
      const e = await db.prepare('select * from expenses where id=?').get(idParam(req));
      if (!e) throw err(404, 'Expense not found');
      const next = { title: d.title ?? e.title, amount: d.amount ?? e.amount, category: d.category ?? e.category, date: d.date ?? (e.exp_date || String(e.created_at).slice(0, 10)) };
      await db.prepare('update expenses set title=?, amount=?, category=?, exp_date=? where id=?').run(next.title, next.amount, next.category, next.date, e.id);
      await log(req.user.id, 'expense_update', { id: e.id, ...next });
      return { ok: 1 };
    })();
  }));

  // ---------- Customers: edit, delete (soft), merge, detail ----------
  app.put('/api/customers/:id', auth(), wrap(async req => {
    const d = parse(z.object({ name: z.string().min(1).max(100).optional(), phone: z.string().max(20).optional().nullable(), address: z.string().max(200).optional().nullable(), note: z.string().max(500).optional().nullable() }), req.body);
    return db.transaction(async () => {
      const c = await db.prepare('select * from customers where id=?').get(idParam(req));
      if (!c) throw err(404, 'Customer not found');
      // Edit keeps phone optional: old customers may have no phone on file, and
      // editing them must not break. But a phone that IS supplied (non-empty)
      // is validated and normalised exactly like on creation; '' clears it.
      let phone = d.phone;
      if (typeof d.phone === 'string') {
        const t = d.phone.trim();
        if (t === '') phone = null;
        else { phone = normalizePhone(t); if (!phone) throw err(400, 'Enter a valid phone number'); }
      }
      if (phone && await db.prepare('select 1 from customers where phone=? and id<>?').get(phone, c.id)) throw err(409, 'This phone number already exists');
      const next = { name: d.name ?? c.name, phone: d.phone === undefined ? c.phone : phone, address: d.address === undefined ? c.address : d.address, note: d.note === undefined ? c.note : d.note };
      await db.prepare('update customers set name=?, phone=?, address=?, note=? where id=?').run(next.name, next.phone, next.address, next.note, c.id);
      await log(req.user.id, 'customer_update', { id: c.id, ...next });
      return { ok: 1 };
    })();
  }));
  app.delete('/api/customers/:id', M, wrap(async req => {
    return db.transaction(async () => {
      const c = await db.prepare('select * from customers where id=?').get(idParam(req));
      if (!c) throw err(404, 'Customer not found');
      if (Number(c.due || 0) > 0.005) throw err(409, 'Customer still has an outstanding due balance');
      if (Number(c.points || 0) > 0) throw err(409, 'Customer still has loyalty points');
      const credit = (await db.prepare('select coalesce(sum(balance),0) v from store_credits where customer_id=?').get(c.id)).v;
      if (Number(credit || 0) > 0.005) throw err(409, 'Customer still has store credit balance');
      // Soft delete: financial history (due_payments, points_ledger, credit_ledger)
      // is ON DELETE RESTRICT, so a hard delete would fail whenever history exists.
      await db.prepare('update customers set active=0 where id=?').run(c.id);
      await log(req.user.id, 'customer_delete', { id: c.id, name: c.name, soft: true });
      return { ok: 1, softDeleted: true };
    })();
  }));
  app.post('/api/customers/merge', M, wrap(async req => {
    const d = parse(z.object({ fromId: z.number().int(), toId: z.number().int() }), req.body);
    if (d.fromId === d.toId) throw err(400, 'Cannot merge a customer into itself');
    return db.transaction(async () => {
      const from = await db.prepare('select * from customers where id=? and active=1').get(d.fromId);
      const to = await db.prepare('select * from customers where id=? and active=1').get(d.toId);
      if (!from || !to) throw err(404, 'Customer not found');
      for (const [table, col] of [['sales', 'customer_id'], ['due_payments', 'customer_id'], ['points_ledger', 'customer_id'], ['credit_ledger', 'customer_id'], ['store_credits', 'customer_id'], ['exchange_vouchers', 'customer_id']])
        await db.prepare(`update ${table} set ${col}=? where ${col}=?`).run(to.id, from.id);
      const dueMoved = r2(from.due || 0), pointsMoved = Number(from.points || 0);
      await db.prepare('update customers set due=due+?, points=points+? where id=?').run(dueMoved, pointsMoved, to.id);
      // Source is soft-deleted; its ledger rows now point at the target.
      // credit_ledger.balance_after values stay as historical snapshots.
      await db.prepare('update customers set due=0, points=0, active=0 where id=?').run(from.id);
      await log(req.user.id, 'customer_merge', { from: from.id, to: to.id, dueMoved, pointsMoved });
      return { ok: 1, from: from.id, to: to.id, dueMoved, pointsMoved };
    })();
  }));

  // ---------- Due ageing ----------
  // Ageing is computed per due sale, oldest first: due_payments are allocated
  // FIFO against the customer's due sales (sale.total - sale.paid at sale time).
  const ageCustomer = async customerId => {
    const sales = await db.prepare("select id,invoice,total,paid,created_at from sales where customer_id=? and method='due' and status='completed' order by created_at asc").all(customerId);
    let paidPool = r2((await db.prepare('select coalesce(sum(amount),0) v from due_payments where customer_id=?').get(customerId)).v);
    const buckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 }, rows = [];
    for (const s of sales) {
      let due = r2(Number(s.total || 0) - Number(s.paid || 0));
      const used = Math.min(due, paidPool); due = r2(due - used); paidPool = r2(paidPool - used);
      if (due <= 0.005) continue;
      const ageDays = Math.max(0, Math.floor((Date.now() - parseDate(s.created_at)) / 86400000));
      const bucket = ageDays <= 30 ? '0-30' : ageDays <= 60 ? '31-60' : ageDays <= 90 ? '61-90' : '90+';
      buckets[bucket] = r2(buckets[bucket] + due);
      rows.push({ saleId: s.id, invoice: s.invoice, date: String(s.created_at).slice(0, 10), total: Number(s.total), paidAtSale: Number(s.paid), remaining: due, ageDays, bucket });
    }
    return { buckets, rows };
  };
  app.get('/api/reports/due-ageing', M, wrap(async req => {
    const type = req.query.type === 'supplier' ? 'supplier' : 'customer';
    if (type === 'customer') {
      const customers = await db.prepare('select id,name,phone,due from customers where due>0 and active=1 and (is_demo=0 or ?=1) order by due desc').all(await demo());
      const totals = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
      const out = [];
      for (const c of customers) {
        const { buckets, rows } = await ageCustomer(c.id);
        const aged = r2(Object.values(buckets).reduce((a, b) => a + b, 0));
        const unaged = r2(Number(c.due) - aged);
        if (unaged > 0.005) buckets['90+'] = r2(buckets['90+'] + unaged); // due with no due-sale row left to age
        for (const k of Object.keys(totals)) totals[k] = r2(totals[k] + buckets[k]);
        out.push({ id: c.id, name: c.name, phone: c.phone, due: r2(c.due), buckets, unaged: unaged > 0.005 ? unaged : 0, oldestSale: rows[0] ? rows[0].date : null });
      }
      return { type, totals, customers: out };
    }
    // Suppliers: purchases FIFO against (paid at purchase + supplier_payments).
    const suppliers = await db.prepare('select id,name,phone,due from suppliers where due>0 and (is_demo=0 or ?=1) order by due desc').all(await demo());
    const totals = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
    const out = [];
    for (const s of suppliers) {
      const purchases = await db.prepare('select id,total,paid,created_at from purchases where supplier_id=? order by created_at asc').all(s.id);
      let paidPool = r2((await db.prepare('select coalesce(sum(amount),0) v from supplier_payments where supplier_id=?').get(s.id)).v);
      const buckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
      for (const p of purchases) {
        let due = r2(Number(p.total || 0) - Number(p.paid || 0));
        const used = Math.min(due, paidPool); due = r2(due - used); paidPool = r2(paidPool - used);
        if (due <= 0.005) continue;
        const ageDays = Math.max(0, Math.floor((Date.now() - parseDate(p.created_at)) / 86400000));
        const bucket = ageDays <= 30 ? '0-30' : ageDays <= 60 ? '31-60' : ageDays <= 90 ? '61-90' : '90+';
        buckets[bucket] = r2(buckets[bucket] + due);
      }
      const aged = r2(Object.values(buckets).reduce((a, b) => a + b, 0));
      const unaged = r2(Number(s.due) - aged);
      if (unaged > 0.005) buckets['90+'] = r2(buckets['90+'] + unaged);
      for (const k of Object.keys(totals)) totals[k] = r2(totals[k] + buckets[k]);
      out.push({ id: s.id, name: s.name, phone: s.phone, due: r2(s.due), buckets, unaged: unaged > 0.005 ? unaged : 0 });
    }
    return { type, totals, suppliers: out };
  }));
  app.get('/api/reports/due-ageing/:customerId', M, wrap(async req => {
    const id = Number(req.params.customerId);
    const c = await db.prepare('select * from customers where id=?').get(id);
    if (!c) throw err(404, 'Customer not found');
    const { buckets, rows } = await ageCustomer(id);
    const payments = await db.prepare('select p.*, u.username collected_by_name from due_payments p left join users u on u.id=p.collected_by where p.customer_id=? order by p.id desc limit 100').all(id);
    return { customer: c, due: r2(c.due), buckets, sales: rows, payments };
  }));
  app.get('/api/customers/:id/detail', M, wrap(async req => {
    const id = idParam(req);
    const c = await db.prepare('select * from customers where id=?').get(id);
    if (!c) throw err(404, 'Customer not found');
    const { buckets, rows } = await ageCustomer(id);
    return {
      customer: c,
      sales: await db.prepare('select id,invoice,total,method,status,created_at from sales where customer_id=? order by id desc limit 50').all(id),
      dueAgeing: { buckets, sales: rows },
      pointsLedger: await db.prepare('select * from points_ledger where customer_id=? order by id desc limit 100').all(id),
      creditLedger: await db.prepare('select * from credit_ledger where customer_id=? order by id desc limit 100').all(id),
      duePayments: await db.prepare('select p.*, u.username collected_by_name from due_payments p left join users u on u.id=p.collected_by where p.customer_id=? order by p.id desc limit 100').all(id),
    };
  }));

  // ---------- NBR VAT report ----------
  app.get('/api/reports/vat', M, wrap(async req => {
    const f = String(req.query.from || '1970-01-01'), t = String(req.query.to || '2999-12-31');
    if (!dateRe.test(f) || !dateRe.test(t)) throw err(400, 'Invalid date range');
    return db.snapshot(async () => {
      const d = await demo(), p = { z: TZ, f, t, d };
      const sales = await db.prepare(`select id,subtotal,discount,total,vat,created_at from sales where status='completed' and (created_at+@z::interval)::date between @f and @t and (is_demo=0 or @d=1) order by id`).all(p);
      const ids = sales.map(s => s.id);
      let lines = [];
      if (ids.length) lines = await db.prepare(`select si.sale_id,si.qty,si.price,si.vat from sale_items si where si.sale_id in (${ids.map(() => '?').join(',')})`).all(...ids);
      const bySale = new Map(sales.map(s => [s.id, s]));
      let taxable = 0, exempt = 0;
      const rateBuckets = new Map();
      for (const l of lines) {
        const s = bySale.get(l.sale_id); if (!s) continue;
        const factor = Number(s.subtotal) ? Math.max(0, 1 - Number(s.discount || 0) / Number(s.subtotal)) : 1;
        const base = r2(Number(l.price) * Number(l.qty) * factor), vat = Number(l.vat || 0);
        if (vat > 0) {
          taxable = r2(taxable + base);
          const rate = base > 0 ? Math.round(vat / base * 10000) / 100 : 0;
          const b = rateBuckets.get(rate) || { rate, base: 0, vat: 0 };
          b.base = r2(b.base + base); b.vat = r2(b.vat + vat); rateBuckets.set(rate, b);
        } else exempt = r2(exempt + base);
      }
      // Exchange-returned VAT: the VAT slice of each returned line, pro-rata.
      let exchangeReturnedVat = 0, exchangeReturnedValue = 0;
      if (ids.length) {
        const ex = await db.prepare(`select e.returned_value, ei.qty, si.vat, si.qty sale_qty from exchanges e join exchange_items ei on ei.exchange_id=e.id join sale_items si on si.id=ei.sale_item_id join sales s on s.id=e.sale_id where s.id in (${ids.map(() => '?').join(',')}) and (s.is_demo=0 or ?=1)`).all(...ids, d);
        for (const x of ex) { exchangeReturnedVat = r2(exchangeReturnedVat + Number(x.vat || 0) * Number(x.qty) / Math.max(1, Number(x.sale_qty))); exchangeReturnedValue = r2(exchangeReturnedValue + Number(x.returned_value || 0)); }
      }
      const outputVat = r2(sales.reduce((a, s) => a + Number(s.vat || 0), 0));
      const totalSales = r2(sales.reduce((a, s) => a + Number(s.total || 0), 0));
      return {
        from: f, to: t, totalSales, taxable, exempt, outputVat,
        exchangeReturnedValue, exchangeReturnedVat, netVat: r2(outputVat - exchangeReturnedVat),
        byRate: [...rateBuckets.values()].sort((a, b) => a.rate - b.rate),
      };
    })();
  }));

  // ---------- Products: batch / expiry ----------
  app.post('/api/products/:id/batch', M, wrap(async req => {
    const d = parse(z.object({ batchNo: z.string().max(40).optional(), expiryDate: z.string().regex(dateRe).optional().nullable() }), req.body);
    if (d.batchNo === undefined && d.expiryDate === undefined) throw err(400, 'Give a batch number or an expiry date');
    return db.transaction(async () => {
      const p = await db.prepare('select * from products where id=?').get(idParam(req));
      if (!p) throw err(404, 'Product not found');
      await db.prepare('update products set batch_no=coalesce(?,batch_no), expiry_date=? where id=?').run(d.batchNo || null, d.expiryDate === undefined ? p.expiry_date : d.expiryDate, p.id);
      await log(req.user.id, 'product_batch', { id: p.id, batchNo: d.batchNo, expiryDate: d.expiryDate });
      return { ok: 1 };
    })();
  }));

  // ---------- Stocktake ----------
  app.post('/api/stocktakes', M, wrap(async req => {
    const d = parse(z.object({ note: z.string().max(500).optional() }), req.body);
    const id = (await db.prepare('insert into stocktakes(status,note,started_by) values(\'open\',?,?)').run(d.note || null, req.user.id)).lastInsertRowid;
    await log(req.user.id, 'stocktake_start', { id });
    return { id, status: 'open' };
  }));
  app.get('/api/stocktakes', M, wrap(async (req, res) => {
    const rows = await pageList(db, res, req.query, 100,
      'select count(*) n from stocktakes', [],
      'select st.*, u.username started_by_name, (select count(*) from stocktake_items where stocktake_id=st.id) items from stocktakes st left join users u on u.id=st.started_by order by st.id desc', []);
    return rows;
  }));
  app.get('/api/stocktakes/:id', M, wrap(async req => {
    const st = await db.prepare('select * from stocktakes where id=?').get(idParam(req));
    if (!st) throw err(404, 'Stocktake not found');
    st.items = await db.prepare('select si.*, p.name product_name, p.sku from stocktake_items si left join products p on p.id=si.product_id where si.stocktake_id=? order by si.id').all(st.id);
    return st;
  }));
  app.post('/api/stocktakes/:id/count', M, wrap(async req => {
    const d = parse(z.object({ productId: z.number().int(), countedQty: z.number().int().min(0).max(1000000) }), req.body);
    return db.transaction(async () => {
      const st = await db.prepare('select * from stocktakes where id=?').get(idParam(req));
      if (!st) throw err(404, 'Stocktake not found');
      if (st.status !== 'open') throw err(409, 'This stocktake is already ' + st.status);
      const p = await db.prepare('select stock from products where id=?').get(d.productId);
      if (!p) throw err(404, 'Product not found');
      await db.prepare('insert into stocktake_items(stocktake_id,product_id,system_qty,counted_qty) values(?,?,?,?) on conflict(stocktake_id,product_id) do update set system_qty=excluded.system_qty, counted_qty=excluded.counted_qty').run(st.id, d.productId, p.stock, d.countedQty);
      return { ok: 1, systemQty: p.stock, countedQty: d.countedQty, difference: d.countedQty - p.stock };
    })();
  }));
  app.post('/api/stocktakes/:id/complete', M, wrap(async req => {
    return db.transaction(async () => {
      const st = await db.prepare('select * from stocktakes where id=?').get(idParam(req));
      if (!st) throw err(404, 'Stocktake not found');
      if (st.status !== 'open') throw err(409, 'This stocktake is already ' + st.status);
      const items = await db.prepare('select si.*, p.stock current_stock, p.name product_name from stocktake_items si left join products p on p.id=si.product_id where si.stocktake_id=? order by si.id').all(st.id);
      let adjusted = 0;
      for (const it of items) {
        const diff = it.counted_qty - it.system_qty;
        if (diff === 0) continue;
        if (it.current_stock + diff < 0) throw err(409, `Stocktake would make negative stock: ${it.product_name || it.product_id}`);
        await db.prepare('update products set stock=stock+? where id=?').run(diff, it.product_id);
        await log(req.user.id, 'stocktake_adjust', { stocktakeId: st.id, productId: it.product_id, system: it.system_qty, counted: it.counted_qty, diff });
        adjusted++;
      }
      await db.prepare("update stocktakes set status='completed', completed_by=?, completed_at=utc_now() where id=?").run(req.user.id, st.id);
      await log(req.user.id, 'stocktake_complete', { id: st.id, items: items.length, adjusted });
      return { ok: 1, items: items.length, adjusted };
    })();
  }));

  // ---------- Stock reports ----------
  app.get('/api/reports/stock-valuation', M, wrap(async () => {
    const rows = await db.prepare('select id,name,sku,barcode,stock,cost,stock*cost as value,batch_no,expiry_date,category from products where active=1 and (is_demo=0 or ?=1) order by name').all(await demo());
    return { total: r2(rows.reduce((a, r) => a + Number(r.value || 0), 0)), products: rows };
  }));
  app.get('/api/reports/expiring', M, wrap(async req => {
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
    const t = await today();
    const rows = await db.prepare("select id,name,sku,stock,cost,batch_no,expiry_date from products where active=1 and expiry_date is not null and expiry_date<=((?::date + (?||' days')::interval))::date and (is_demo=0 or ?=1) order by expiry_date").all(t, days, await demo());
    return { days, today: t, products: rows.map(r => ({ ...r, daysLeft: Math.round((new Date(r.expiry_date + 'T00:00:00Z') - new Date(t + 'T00:00:00Z')) / 86400000) })) };
  }));
  app.get('/api/reports/dead-stock', M, wrap(async req => {
    const days = Math.min(3650, Math.max(1, Number(req.query.days) || 90));
    return db.prepare(`select p.id,p.name,p.sku,p.stock,p.cost,p.stock*p.cost as value,p.category from products p where p.active=1 and p.stock>0 and (p.is_demo=0 or ?=1) and not exists (select 1 from sale_items si join sales s on s.id=si.sale_id where si.product_id=p.id and s.status='completed' and s.created_at>=utc_now()-?::interval) order by p.stock desc`).all(await demo(), `+${days} days`);
  }));
  app.get('/api/reports/fast-moving', M, wrap(async req => {
    const f = String(req.query.from || new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10));
    const t = String(req.query.to || new Date().toISOString().slice(0, 10));
    if (!dateRe.test(f) || !dateRe.test(t)) throw err(400, 'Invalid date range');
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    return db.prepare(`select si.product_id, min(si.name) name, sum(si.qty) qty, sum(si.qty*si.price) revenue from sale_items si join sales s on s.id=si.sale_id where s.status='completed' and (s.created_at+@z::interval)::date between @f and @t and (s.is_demo=0 or @d=1) group by si.product_id order by qty desc, si.product_id limit @limit`).all({ z: TZ, f, t, d: await demo(), limit });
  }));

  // ---------- Exchange receipt ----------
  app.get('/api/exchange/:id/receipt', M, wrap(async req => {
    const id = idParam(req);
    const ex = await db.prepare('select e.*, s.invoice, s.customer, s.customer_id, s.total sale_total, s.created_at sale_created_at, u.username processed_by_name from exchanges e join sales s on s.id=e.sale_id left join users u on u.id=e.processed_by where e.id=?').get(id);
    if (!ex) throw err(404, 'Exchange not found');
    const returnedItems = await db.prepare('select ei.*, si.name, si.price sale_price from exchange_items ei left join sale_items si on si.id=ei.sale_item_id where ei.exchange_id=? order by ei.id').all(id);
    const replacements = await db.prepare('select * from exchange_replacements where exchange_id=? order by id').all(id);
    let credit = { mode: ex.credit_mode, value: Number(ex.credit_value || 0), code: ex.voucher_code, balance: null, expiresAt: null };
    if (ex.voucher_code) {
      const row = await db.prepare('select balance, expires_at from store_credits where code=?').get(ex.voucher_code)
        || await db.prepare('select balance, expires_at from exchange_vouchers where code=?').get(ex.voucher_code);
      if (row) { credit.balance = Number(row.balance); credit.expiresAt = row.expires_at; }
    }
    return {
      exchange: { id: ex.id, code: ex.code, createdAt: ex.created_at, processedBy: ex.processed_by_name, reason: ex.reason },
      sale: { id: ex.sale_id, invoice: ex.invoice, customer: ex.customer, customerId: ex.customer_id, total: Number(ex.sale_total), createdAt: ex.sale_created_at },
      returnedItems: returnedItems.map(x => ({ saleItemId: x.sale_item_id, productId: x.product_id, name: x.name, qty: x.qty, unitValue: Number(x.unit_value), condition: x.condition })),
      replacements: replacements.map(x => ({ productId: x.product_id, name: x.name, qty: x.qty, unitPrice: Number(x.unit_price) })),
      totals: { returnedValue: Number(ex.returned_value), replacementValue: Number(ex.replacement_value), rounding: Number(ex.rounding || 0) },
      topUp: { extraPaid: Number(ex.extra_paid || 0), changeGiven: Number(ex.change_given || 0), received: r2(Number(ex.extra_paid || 0) + Number(ex.change_given || 0)) },
      credit, dueAdjusted: Number(ex.due_adjusted || 0),
    };
  }));

  // ---------- Payment gateway (scaffold) ----------
  app.post('/api/payments/initiate', M, wrap(async req => {
    const d = parse(z.object({ provider: z.enum(['bkash', 'nagad']).optional(), amount: z.number().positive(), saleId: z.number().int().optional(), orderRef: z.string().max(80).optional() }), req.body);
    const r = await gateway.initiatePayment(d);
    const attemptId = (await db.prepare("insert into payment_attempts(sale_id,provider,amount,status,reference,detail) values(?,?,?,?,?,?)").run(d.saleId || null, d.provider || gateway.config().provider, d.amount, r.ok ? 'initiated' : 'failed', d.orderRef || null, r.error || null)).lastInsertRowid;
    if (!r.ok) throw err(503, r.error);
    return { ok: true, attemptId, ...r };
  }));
  // No auth: the provider calls this, it cannot sign in. Trust comes only from
  // the signature check inside gateway.handleCallback.
  app.post('/api/payments/webhook/:provider', wrap(async req => {
    const r = await gateway.handleCallback(req.params.provider, req.body, req.headers);
    if (!r.ok) throw err(r.status || 400, r.error);
    return r;
  }));
  app.get('/api/payments/attempts', M, wrap(async (req, res) => pageList(db, res, req.query, 100,
    'select count(*) n from payment_attempts', [],
    'select pa.*, s.invoice from payment_attempts pa left join sales s on s.id=pa.sale_id order by pa.id desc', [])));
  app.post('/api/sales/:id/reconcile', M, wrap(async req => {
    const d = parse(z.object({ status: z.enum(['pending', 'verified', 'manual', 'failed']) }), req.body);
    return db.transaction(async () => {
      const s = await db.prepare('select id from sales where id=?').get(idParam(req));
      if (!s) throw err(404, 'Sale not found');
      await db.prepare('update sales set reconciliation_status=? where id=?').run(d.status, s.id);
      await log(req.user.id, 'sale_reconcile', { saleId: s.id, status: d.status });
      return { ok: 1, status: d.status };
    })();
  }));

  // ---------- Notifications (scaffold) ----------
  app.post('/api/notify/due-reminder', A, wrap(async req => {
    const d = parse(z.object({ customerId: z.number().int().optional(), dryRun: z.boolean().default(true), channel: z.enum(['sms', 'whatsapp']).default('sms') }), req.body);
    const shop = (await db.prepare("select value from app_settings where key='receipt'").get());
    let shopName = 'Dokan POS'; try { shopName = JSON.parse(shop?.value || '{}').name || shopName; } catch {}
    const customers = d.customerId
      ? await db.prepare('select id,name,phone,due from customers where id=? and due>0').all(d.customerId)
      : await db.prepare('select id,name,phone,due from customers where due>0 and active=1 and (is_demo=0 or ?=1) order by due desc limit 200').all(await demo());
    const preview = customers.filter(c => c.phone).map(c => ({ customerId: c.id, name: c.name, phone: c.phone, due: Number(c.due), message: notify.render('due_reminder', { name: c.name, due: Number(c.due), shop: shopName }) }));
    const enabled = notify.config().enabled;
    let sent = 0;
    if (!d.dryRun && enabled) {
      for (const p of preview) { const r = await notify.send({ channel: d.channel, to: p.phone, template: 'due_reminder', vars: { name: p.name, due: p.due, shop: shopName } }); if (r.sent) sent++; }
    }
    await log(req.user.id, 'notify_due_reminder', { dryRun: d.dryRun, channel: d.channel, customers: preview.length, sent });
    return { enabled, dryRun: d.dryRun, channel: d.channel, sent, preview, note: enabled ? undefined : 'Notifications are disabled (NOTIFY_ENABLED is not 1); nothing was sent.' };
  }));
};
