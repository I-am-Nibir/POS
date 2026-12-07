// P0-2: বিক্রির সময়ের পণ্যের ক্রয়মূল্য স্ন্যাপশট।
// পরে products.cost বদলালেও পুরনো বিক্রির COGS বদলায় না। পুরনো রোতে NULL থাকে;
// রিপোর্টে তখন products.cost ফলব্যাক হিসেবে ব্যবহার হয় (coalesce(cost_at_sale, cost))।
exports.up = db => db.query(`
alter table sale_items add column if not exists cost_at_sale numeric(14,2);
`);
