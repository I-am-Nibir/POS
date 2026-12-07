// Schema migration (PostgreSQL)।
// - backend/db/platform/ : সব দোকানের সাধারণ table (দোকানের তালিকা), "platform" schema-তে।
// - backend/db/migrations/ : দোকানের নিজের table; প্রতিটা দোকানের schema-তে আলাদা করে চলে।
// - দুই folder-এই NNN_name.js file নম্বর অনুযায়ী একবার করে চলে।
// - কোনটা চলেছে তা প্রতিটা schema-র নিজের schema_migrations table-এ থাকে।
// - প্রতিটা migration একটা transaction; ব্যর্থ হলে rollback হয় এবং server চালু হয় না।
// - একসাথে দুটো server চালু হলেও lock থাকায় migration একবারই চলে।
// data আছে এমন database বদলানোর আগে backup (pg_dump বা Render-এর backup) নিজে নিতে হবে।
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, 'migrations');
const MIGRATION_LOCK = 724000;

function loadMigrations(dir = DIR) {
  const list = fs.readdirSync(dir).filter(f => f.endsWith('.js')).map(file => {
    const m = /^(\d{3})_([a-z0-9_]+)\.js$/.exec(file);
    if (!m) throw new Error(`Bad migration file name: ${file} (expected 002_short_name.js)`);
    return { version: Number(m[1]), name: m[2], up: require(path.resolve(dir, file)).up };
  }).sort((a, b) => a.version - b.version);
  list.forEach((m, i) => {
    if (m.version !== i + 1) throw new Error(`Migration numbers must be 001, 002, 003... without gaps or repeats (problem at ${m.name})`);
  });
  return list;
}

// schema দিলে সেটা (না থাকলে বানিয়ে) তার ভেতরে চলে; না দিলে connection-এর বর্তমান schema-তে
async function migrate(pool, { dir, schema } = {}) {
  const migrations = loadMigrations(dir);
  const client = await pool.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
    if (schema) {
      await client.query(`create schema if not exists ${schema}`);
      await client.query(`set search_path to ${schema}`);
      client.dokanSchema = undefined;
    }
    await client.query('create table if not exists schema_migrations(version integer primary key, name text not null, applied_at timestamptz not null default now())');
    const current = (await client.query('select coalesce(max(version),0) v from schema_migrations')).rows[0].v;
    if (current > migrations.length)
      throw new Error(`Database is at version ${current} but this code only knows ${migrations.length}. Deploy the newer code.`);
    const applied = [];
    for (const m of migrations.slice(current)) {
      try {
        await client.query('begin');
        await m.up(client);
        await client.query('insert into schema_migrations(version,name) values($1,$2)', [m.version, m.name]);
        await client.query('commit');
      } catch (e) {
        await client.query('rollback');
        throw new Error(`Migration ${m.version} (${m.name}) failed and was rolled back: ${e.message}`, { cause: e });
      }
      applied.push(m.version);
      console.log(`Database migration ${m.version} (${m.name}) applied${schema ? ' in ' + schema : ''}`);
    }
    return { applied };
  } finally {
    await client.query('select pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => {});
    if (schema) await client.query('reset search_path').catch(() => {});
    client.release();
  }
}

const PLATFORM_DIR = path.join(__dirname, 'platform');
const shopSchema = id => `shop_${Number(id)}`;
// আগের এক-দোকানের version এই table-গুলো public schema-তে রাখত
const LEGACY_TABLES = ['users', 'products', 'sales', 'sale_items', 'shifts', 'audit', 'app_settings', 'settings', 'customers',
  'suppliers', 'purchases', 'purchase_items', 'expenses', 'return_items', 'points_ledger', 'due_payments', 'exchange_items',
  'exchanges', 'exchange_replacements', 'store_credits', 'exchange_vouchers', 'credit_ledger', 'voucher_redemptions',
  'coupons', 'gift_cards', 'branch_stock', 'branches', 'payment_attempts', 'promotions', 'purchase_order_items',
  'purchase_orders', 'stock_transfer_items', 'stock_transfers', 'stocktake_items', 'stocktakes', 'supplier_payments', 'schema_migrations'];
const LEGACY_CODE = 'main';

// একটা transaction; একই সময়ে অন্য migration বা দোকান তৈরি অপেক্ষা করে
async function locked(pool, work) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (e) {
    await client.query('rollback').catch(failed => { broken = failed; });
    throw e;
  } finally {
    client.dokanSchema = undefined;
    client.release(broken);
  }
}

// আগের version-এর data থাকলে সেটা "main" code-এর প্রথম দোকান হয়ে যায়। কিছু copy বা মোছা হয় না,
// table-গুলো শুধু নতুন schema-তে সরে যায়।
const adoptLegacy = pool => locked(pool, async client => {
  const found = (await client.query("select to_regclass('public.users') is not null and to_regclass('public.schema_migrations') is not null as found")).rows[0].found;
  if (!found) return null;
  if ((await client.query('select 1 from platform.shops limit 1')).rowCount)
    throw new Error('Old single-shop tables exist in the public schema next to shops. Refusing to guess; check the database.');
  const id = (await client.query("insert into platform.shops(code,name) values($1,'Dokan POS') returning id", [LEGACY_CODE])).rows[0].id;
  const schema = shopSchema(id);
  await client.query(`create schema ${schema}`);
  for (const table of LEGACY_TABLES)
    await client.query(`alter table if exists public.${table} set schema ${schema}`);
  await client.query(`alter function public.utc_now() set schema ${schema}`);
  console.log(`Existing data moved to the first shop. Shop code: ${LEGACY_CODE}`);
  return id;
});

// server চালুর সময়: platform, পুরনো data, তারপর প্রতিটা দোকান
async function prepareDatabase(pool) {
  await migrate(pool, { dir: PLATFORM_DIR, schema: 'platform' });
  await adoptLegacy(pool);
  for (const { id } of (await pool.query('select id from platform.shops order by id')).rows)
    await migrate(pool, { schema: shopSchema(id) });
}

// দোকান, তার schema, table আর প্রথম data (seed) একসাথে তৈরি হয়; কোথাও ব্যর্থ হলে কিছুই থাকে না
const createShop = (pool, { code, name, onlyFirst }, seed) => locked(pool, async client => {
  if (onlyFirst && (await client.query('select 1 from platform.shops limit 1')).rowCount)
    throw Object.assign(new Error('Setup has already been completed'), { status: 409 });
  if ((await client.query('select 1 from platform.shops where code=$1', [code])).rowCount)
    throw Object.assign(new Error('This shop code is already taken'), { status: 409 });
  const id = (await client.query('insert into platform.shops(code,name) values($1,$2) returning id', [code, name])).rows[0].id;
  const schema = shopSchema(id);
  await client.query(`create schema ${schema}`);
  await client.query(`set local search_path to ${schema}`);
  await client.query('create table schema_migrations(version integer primary key, name text not null, applied_at timestamptz not null default now())');
  for (const m of loadMigrations()) {
    await m.up(client);
    await client.query('insert into schema_migrations(version,name) values($1,$2)', [m.version, m.name]);
  }
  return { id, code, name, ...await seed(client) };
});

module.exports = { migrate, loadMigrations, prepareDatabase, createShop, shopSchema };

