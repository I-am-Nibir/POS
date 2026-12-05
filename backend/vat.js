// দোকানের VAT: একটাই হার, চালু/বন্ধ, আর কিছু পণ্য VAT-এর বাইরে। শুরুতে বন্ধ।
// products.vat_rate (পুরনো পণ্যভিত্তিক হার) আর হিসাবে ধরা হয় না।
// frontend/src/vat.js-এ একই হিসাব আছে।
const defaults = { enabled: false, rate: 0, exempt: [] }; // exempt: পণ্যের id

const vatRate = (rule, productId) => (rule.enabled && !rule.exempt.includes(productId) ? rule.rate : 0);

function routes({ app, db, auth, wrap, parse, err, log, z }) {
  const rate = z.number().min(0).max(100);
  // অফলাইন বিক্রির সাথে আসা বিক্রির সময়ের নিয়ম
  const Rule = z.object({ enabled: z.boolean(), rate, exempt: z.array(z.number().int()).max(5000) });
  const current = async () => {
    const row = await db.prepare("select value from app_settings where key='vat'").get();
    return { ...defaults, ...(row ? JSON.parse(row.value) : {}) };
  };
  // id-র সাথে SKU ও নাম, যাতে admin চিনতে পারেন
  const view = async () => {
    const rule = await current();
    const items = rule.exempt.length
      ? await db.prepare(`select id,sku,name,size,color from products where id in (${rule.exempt.map(() => '?').join(',')}) order by name,sku`).all(...rule.exempt)
      : [];
    return { ...rule, items };
  };
  app.get('/api/vat-settings', auth(), wrap(async () => view()));
  app.put('/api/vat-settings', auth('admin'), wrap(async req => {
    const d = parse(z.object({ enabled: z.boolean(), rate, exemptSkus: z.array(z.string().trim().min(1).max(40)).max(2000) }).strict(), req.body);
    if (d.enabled && !d.rate) throw err(400, 'Set a VAT percentage before turning VAT on');
    return db.transaction(async () => {
      const exempt = new Set();
      for (const sku of d.exemptSkus) {
        const p = await db.prepare('select id from products where lower(sku)=lower(?)').get(sku);
        if (!p) throw err(400, `Unknown SKU: ${sku}`);
        exempt.add(p.id);
      }
      const next = { enabled: d.enabled, rate: d.rate, exempt: [...exempt] };
      await db.prepare("insert into app_settings(key,value) values('vat',?) on conflict(key) do update set value=excluded.value").run(JSON.stringify(next));
      await log(req.user.id, 'vat_settings_update', { enabled: next.enabled, rate: next.rate, exempt: next.exempt.length });
      return view();
    })();
  }));
  return { Rule, current };
}

module.exports = { defaults, vatRate, routes };
