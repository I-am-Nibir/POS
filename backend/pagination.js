// Shared server-side search + pagination (Phase 2 P1).
// Lists keep an array body for the old frontend; the total goes in X-Total-Count.
// limit is capped at 1000; defaults are chosen to match each list's old behaviour.
const pageParams = (q, def) => {
  const limit = Math.min(1000, Math.max(1, Number(q.limit) || def));
  const offset = Math.max(0, Number(q.offset) || 0);
  return { limit, offset };
};
// LIKE pattern with % _ \ escaped, so a search term is always literal text.
const like = q => `%${String(q || '').replace(/[%_\\]/g, m => '\\' + m)}%`;
// Runs a count + one page and sets X-Total-Count. listSql must end before
// "limit ? offset ?" (those two placeholders are appended here).
const pageList = async (db, res, q, def, countSql, countArgs, listSql, listArgs) => {
  const { limit, offset } = pageParams(q, def);
  const total = (await db.prepare(countSql).get(...countArgs)).n;
  res.set('X-Total-Count', String(total));
  return db.prepare(listSql + ' limit ? offset ?').all(...listArgs, limit, offset);
};
module.exports = { pageParams, like, pageList };
