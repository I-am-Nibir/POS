// P0: shop schema-র গুরুত্বপূর্ণ টেবিলে foreign key।
// ON DELETE বেছে নেওয়া হয়েছে যাতে demo clear ও user/product delete না ভাঙে:
//   - SET NULL: ঐচ্ছিক রেফারেন্স (sales.user_id, sale_items.product_id, ...)
//   - CASCADE: বিক্রি/এক্সচেঞ্জের নিজের লাইন আইটেম (sale_items, exchange_items, ...)
//   - RESTRICT: আর্থিক ইতিহাস যা মুছলে হিসাব ভাঙে (due_payments.customer_id,
//     points_ledger.customer_id, credit_ledger.customer_id, exchanges.sale_id, ...)
// FK যোগের আগে অনাথ রো পরিষ্কার করা হয়, যাতে পুরনো ডেটা থাকলেও migration ব্যর্থ না হয়।
// ইচ্ছে করে FK দেওয়া হয়নি:
//   - due_payments.collected_by, exchanges.processed_by, store_credits.issued_by,
//     exchange_vouchers.issued_by: NOT NULL user রেফারেন্স; SET NULL অসম্ভব, আর
//     RESTRICT দিলে ওই user-কে আর delete করা যেত না।
//   - credit_ledger.source_id: polymorphic (sale বা exchange id), FK সম্ভব নয়।
//   - coupons / gift_cards: কোনো রেফারেন্স কলাম নেই, তাই প্রযোজ্য নয়।
exports.up = db => db.query(`
-- অনাথ রো পরিষ্কার (nullable -> NULL, NOT NULL -> রো মুছে ফেলা)
update sales set user_id=null where user_id is not null and not exists (select 1 from users u where u.id=sales.user_id);
update sales set customer_id=null where customer_id is not null and not exists (select 1 from customers c where c.id=sales.customer_id);
delete from sale_items where sale_id is not null and not exists (select 1 from sales s where s.id=sale_items.sale_id);
update sale_items set product_id=null where product_id is not null and not exists (select 1 from products p where p.id=sale_items.product_id);
delete from exchanges where sale_id not in (select id from sales);
update exchanges set approved_by=null where approved_by is not null and not exists (select 1 from users u where u.id=exchanges.approved_by);
delete from exchange_items where exchange_id not in (select id from exchanges);
delete from exchange_items where sale_item_id not in (select id from sale_items);
update exchange_items set product_id=null where product_id is not null and not exists (select 1 from products p where p.id=exchange_items.product_id);
delete from exchange_replacements where exchange_id not in (select id from exchanges);
update exchange_replacements set product_id=null where product_id is not null and not exists (select 1 from products p where p.id=exchange_replacements.product_id);
delete from due_payments where customer_id not in (select id from customers);
delete from points_ledger where customer_id not in (select id from customers);
update points_ledger set sale_id=null where sale_id is not null and not exists (select 1 from sales s where s.id=points_ledger.sale_id);
update points_ledger set created_by=null where created_by is not null and not exists (select 1 from users u where u.id=points_ledger.created_by);
delete from credit_ledger where customer_id not in (select id from customers);
update credit_ledger set created_by=null where created_by is not null and not exists (select 1 from users u where u.id=credit_ledger.created_by);
update purchases set supplier_id=null where supplier_id is not null and not exists (select 1 from suppliers s where s.id=purchases.supplier_id);
update purchases set user_id=null where user_id is not null and not exists (select 1 from users u where u.id=purchases.user_id);
delete from purchase_items where purchase_id not in (select id from purchases);
update purchase_items set product_id=null where product_id is not null and not exists (select 1 from products p where p.id=purchase_items.product_id);
update expenses set user_id=null where user_id is not null and not exists (select 1 from users u where u.id=expenses.user_id);
delete from store_credits where exchange_id not in (select id from exchanges);
update store_credits set customer_id=null where customer_id is not null and not exists (select 1 from customers c where c.id=store_credits.customer_id);
delete from exchange_vouchers where exchange_id not in (select id from exchanges);
update exchange_vouchers set customer_id=null where customer_id is not null and not exists (select 1 from customers c where c.id=exchange_vouchers.customer_id);
delete from voucher_redemptions where voucher_id not in (select id from exchange_vouchers);
delete from voucher_redemptions where sale_id not in (select id from sales);
update voucher_redemptions set redeemed_by=null where redeemed_by is not null and not exists (select 1 from users u where u.id=voucher_redemptions.redeemed_by);
update shifts set user_id=null where user_id is not null and not exists (select 1 from users u where u.id=shifts.user_id);
update audit set user_id=null where user_id is not null and not exists (select 1 from users u where u.id=audit.user_id);

-- foreign key
alter table sales add constraint fk_sales_user foreign key (user_id) references users(id) on delete set null;
alter table sales add constraint fk_sales_customer foreign key (customer_id) references customers(id) on delete set null;
alter table sale_items add constraint fk_sale_items_sale foreign key (sale_id) references sales(id) on delete cascade;
alter table sale_items add constraint fk_sale_items_product foreign key (product_id) references products(id) on delete set null;
alter table shifts add constraint fk_shifts_user foreign key (user_id) references users(id) on delete set null;
alter table audit add constraint fk_audit_user foreign key (user_id) references users(id) on delete set null;
alter table purchases add constraint fk_purchases_supplier foreign key (supplier_id) references suppliers(id) on delete set null;
alter table purchases add constraint fk_purchases_user foreign key (user_id) references users(id) on delete set null;
alter table purchase_items add constraint fk_purchase_items_purchase foreign key (purchase_id) references purchases(id) on delete cascade;
alter table purchase_items add constraint fk_purchase_items_product foreign key (product_id) references products(id) on delete set null;
alter table expenses add constraint fk_expenses_user foreign key (user_id) references users(id) on delete set null;
alter table points_ledger add constraint fk_points_ledger_customer foreign key (customer_id) references customers(id) on delete restrict;
alter table points_ledger add constraint fk_points_ledger_sale foreign key (sale_id) references sales(id) on delete set null;
alter table points_ledger add constraint fk_points_ledger_created_by foreign key (created_by) references users(id) on delete set null;
alter table due_payments add constraint fk_due_payments_customer foreign key (customer_id) references customers(id) on delete restrict;
alter table credit_ledger add constraint fk_credit_ledger_customer foreign key (customer_id) references customers(id) on delete restrict;
alter table credit_ledger add constraint fk_credit_ledger_created_by foreign key (created_by) references users(id) on delete set null;
alter table exchanges add constraint fk_exchanges_sale foreign key (sale_id) references sales(id) on delete restrict;
alter table exchanges add constraint fk_exchanges_approved_by foreign key (approved_by) references users(id) on delete set null;
alter table exchange_items add constraint fk_exchange_items_exchange foreign key (exchange_id) references exchanges(id) on delete cascade;
alter table exchange_items add constraint fk_exchange_items_sale_item foreign key (sale_item_id) references sale_items(id) on delete restrict;
alter table exchange_items add constraint fk_exchange_items_product foreign key (product_id) references products(id) on delete set null;
alter table exchange_replacements add constraint fk_exchange_replacements_exchange foreign key (exchange_id) references exchanges(id) on delete cascade;
alter table exchange_replacements add constraint fk_exchange_replacements_product foreign key (product_id) references products(id) on delete set null;
alter table store_credits add constraint fk_store_credits_exchange foreign key (exchange_id) references exchanges(id) on delete restrict;
alter table store_credits add constraint fk_store_credits_customer foreign key (customer_id) references customers(id) on delete set null;
alter table exchange_vouchers add constraint fk_exchange_vouchers_exchange foreign key (exchange_id) references exchanges(id) on delete restrict;
alter table exchange_vouchers add constraint fk_exchange_vouchers_customer foreign key (customer_id) references customers(id) on delete set null;
alter table voucher_redemptions add constraint fk_voucher_redemptions_voucher foreign key (voucher_id) references exchange_vouchers(id) on delete restrict;
alter table voucher_redemptions add constraint fk_voucher_redemptions_sale foreign key (sale_id) references sales(id) on delete restrict;
alter table voucher_redemptions add constraint fk_voucher_redemptions_user foreign key (redeemed_by) references users(id) on delete set null;
`);
