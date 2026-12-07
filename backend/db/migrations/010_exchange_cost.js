// v15.5: এক্সচেঞ্জের বদলি পণ্যের ক্রয়মূল্যও সেই সময়ের স্ন্যাপশট হিসেবে রাখা হয়,
// যাতে লাভের রিপোর্টে বদলি পণ্যের খরচ ধরা যায়। পুরনো রোতে বর্তমান products.cost দিয়ে ভরা হয়
// (আসল দাম জানার উপায় নেই)।
exports.up = db => db.query(`
alter table exchange_replacements add column if not exists cost_at_sale numeric(14,2);
update exchange_replacements er set cost_at_sale=p.cost from products p where p.id=er.product_id and er.cost_at_sale is null;
`);
