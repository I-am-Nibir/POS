// পয়সা round: sales.total ও exchange-এ নেওয়া টাকা round করা অঙ্ক; rounding হলো যতটা যোগ (+) বা বাদ (-) হয়েছে
exports.up = db => db.query(`
alter table sales add column rounding numeric(14,2) not null default 0;
alter table exchanges add column rounding numeric(14,2) not null default 0;
`);
