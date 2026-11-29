// App যে database interface ব্যবহার করে (PostgreSQL):
//   await db.prepare(sql).get/all/run(...)       placeholder: ? অথবা @name
//   await db.transaction(async () => { ... })()  পড়ে-লেখার কাজ
//   await db.snapshot(async () => { ... })()     শুধু পড়া, সব query একই মুহূর্তের data দেখে
//
// একই দোকানের লেখার transaction-গুলো advisory lock দিয়ে একটার পর একটা চলে। তাই "আগে দেখো, তারপর লেখো"
// (স্টক, বাকি, credit, coupon, shift) নিরাপদ থাকে। আলাদা দোকান একে অন্যকে আটকায় না।
//
// প্রতিটা দোকানের table আলাদা PostgreSQL schema-তে থাকে। db.inSchema(name, fn)-এর ভেতরের সব query
// শুধু সেই schema দেখে। server-এ কোনো default schema নেই, তাই দোকান না বেছে query করলে error হয়।
const { AsyncLocalStorage } = require('node:async_hooks');
const { Pool, types } = require('pg');

types.setTypeParser(1700, Number); // numeric (টাকা)
types.setTypeParser(20, Number);   // bigint (count, sum)
types.setTypeParser(1114, v => v); // timestamp: 'YYYY-MM-DD HH:MM:SS' (UTC), frontend এই রূপই আশা করে
types.setTypeParser(1082, v => v); // date: 'YYYY-MM-DD'

const WRITE_LOCK = 724001;
const NO_ID_TABLES = new Set(['settings', 'app_settings']);

// ? ও @name কে $1, $2... বানায়; উদ্ধৃতির ভেতরের লেখা বদলায় না
function translate(sql, args) {
  const named = args.length === 1 && args[0] !== null && typeof args[0] === 'object' ? args[0] : null;
  const values = [], index = new Map();
  let position = 0;
  const clean = v => (v === undefined || Number.isNaN(v) ? null : v);
  const text = sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|\?|@([a-z_]\w*)/gi, (token, name) => {
    if (token === '?') {
      if (named || position >= args.length) throw new Error('Missing SQL parameter: ' + sql);
      values.push(clean(args[position++]));
      return `$${values.length}`;
    }
    if (!name) return token;
    if (!named || !(name in named)) throw new Error(`Missing SQL parameter @${name}: ${sql}`);
    if (!index.has(name)) { values.push(clean(named[name])); index.set(name, values.length); }
    return `$${index.get(name)}`;
  });
  if (!named && position !== args.length) throw new Error('Too many SQL parameters: ' + sql);
  return { text, values };
}

const SCHEMA_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

// schema: inSchema ছাড়া query কোন schema দেখবে। null দিলে inSchema বাধ্যতামূলক।
function createDb({ connectionString, max = 10, schema: defaultSchema = 'public' }) {
  const pool = new Pool({ connectionString, max, connectionTimeoutMillis: 15000, statement_timeout: 30000 });
  pool.on('error', e => console.error('Idle database connection error:', e.message));
  const context = new AsyncLocalStorage();
  const tenant = new AsyncLocalStorage();
  const currentSchema = () => {
    const name = tenant.getStore() ?? defaultSchema;
    if (!name) throw new Error('No shop selected for this database query');
    return name;
  };
  // pool-এর connection আগের দোকানের search_path ধরে রাখে, তাই ব্যবহারের আগে মিলিয়ে নিতে হয়
  async function connect(schema) {
    const client = await pool.connect();
    try {
      if (client.dokanSchema !== schema) {
        await client.query(`set search_path to ${schema}`);
        client.dokanSchema = schema;
      }
    } catch (e) { client.release(e); throw e; }
    return client;
  }
  // শুধু test-এর জন্য: প্রতিটা query-র আগে এলোমেলো দেরি, যাতে request-গুলো একে অন্যের মাঝে ঢোকে
  const jitter = Number(process.env.DB_TEST_JITTER_MS || 0);

  async function query(text, values) {
    if (jitter) await new Promise(resolve => setTimeout(resolve, Math.random() * jitter));
    const tx = context.getStore();
    // await ছাড়া রেখে যাওয়া কাজ transaction শেষে চুপচাপ চলতে দেওয়া হয় না
    if (tx?.done) throw new Error('Database used after its transaction finished (missing await?)');
    const schema = currentSchema();
    if (tx) {
      if (tx.schema !== schema) throw new Error('A transaction cannot use two shops');
      return tx.client.query(text, values);
    }
    const client = await connect(schema);
    let broken;
    try { return await client.query(text, values); }
    catch (e) { if (!e.severity) broken = e; throw e; }
    finally { client.release(broken); }
  }

  const within = (begin, lock) => work => async (...args) => {
    const outer = context.getStore();
    const schema = currentSchema();
    if (outer && !outer.done) { // ভেতরের transaction বাইরেরটার অংশ হয়
      if (outer.schema !== schema) throw new Error('A transaction cannot use two shops');
      return work(...args);
    }
    const client = await connect(schema);
    const tx = { client, schema, done: false };
    let broken;
    try {
      await client.query(begin);
      if (lock) await client.query('select pg_advisory_xact_lock($1, hashtext($2))', [WRITE_LOCK, schema]);
      const result = await context.run(tx, () => work(...args));
      await client.query('commit');
      return result;
    } catch (e) {
      await client.query('rollback').catch(failed => { broken = failed; });
      throw e;
    } finally {
      tx.done = true;
      client.release(broken);
    }
  };

  return {
    pool,
    inSchema(schema, work) {
      if (!SCHEMA_NAME.test(schema)) throw new Error('Bad schema name: ' + schema);
      return tenant.run(schema, work);
    },
    prepare(sql) {
      const exec = async (args, suffix = '') => {
        const { text, values } = translate(sql, args);
        return query(text + suffix, values);
      };
      return {
        get: async (...args) => (await exec(args)).rows[0],
        all: async (...args) => (await exec(args)).rows,
        run: async (...args) => {
          const table = /^\s*insert\s+into\s+(\w+)/i.exec(sql)?.[1];
          const wantsId = table && !NO_ID_TABLES.has(table.toLowerCase()) && !/\breturning\b/i.test(sql);
          const r = await exec(args, wantsId ? ' returning id' : '');
          return { changes: r.rowCount, lastInsertRowid: r.rows[0]?.id };
        },
      };
    },
    transaction: within('begin', true),
    snapshot: within('begin isolation level repeatable read read only', false),
    close: () => pool.end(),
  };
}

module.exports = { createDb, translate };
