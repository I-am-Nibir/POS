// পুরো টাকায় round। পয়সার অংশ threshold-এর বেশি হলে পরের টাকা (customer দেয়), নাহলে পয়সা বাদ (দোকান বহন করে)।
// threshold 70: ৳100.70 -> ৳100, ৳100.71 -> ৳101। 0 মানে সবসময় উপরে, 99 মানে সবসময় নিচে।
// frontend/src/rounding.js-এ একই হিসাব আছে; একটা বদলালে অন্যটাও বদলান।
const defaults = { enabled: true, threshold: 70, apply: 'all' }; // apply: 'all' সব payment, 'cash' শুধু ক্যাশ

// যত টাকা যোগ বা বাদ হবে
function roundingFor(amount, rule, method) {
  if (!rule.enabled || (rule.apply === 'cash' && method !== 'cash')) return 0;
  const paisa = Math.round(amount * 100), part = paisa % 100;
  if (!part) return 0;
  return (part > rule.threshold ? 100 - part : -part) / 100;
}

function routes({ app, db, auth, wrap, parse, log, z }) {
  const Rule = z.object({ enabled: z.boolean(), threshold: z.number().int().min(0).max(99), apply: z.enum(['all', 'cash']) });
  const current = async () => {
    const row = await db.prepare("select value from app_settings where key='rounding'").get();
    return { ...defaults, ...(row ? JSON.parse(row.value) : {}) };
  };
  app.get('/api/rounding-settings', auth(), wrap(async () => current()));
  app.put('/api/rounding-settings', auth('admin'), wrap(async req => {
    const d = parse(Rule.strict(), req.body);
    await db.prepare("insert into app_settings(key,value) values('rounding',?) on conflict(key) do update set value=excluded.value").run(JSON.stringify(d));
    await log(req.user.id, 'rounding_settings_update', d);
    return d;
  }));
  return { Rule, current };
}

module.exports = { defaults, roundingFor, routes };
