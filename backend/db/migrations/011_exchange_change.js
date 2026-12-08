// v15.6: এক্সচেঞ্জে কাস্টমার যা দিয়েছেন আর ফেরত দিতে হবে এমন বাড়তি টাকা আলাদা রাখা হয়।
// extra_paid এখন শুধু দরকারি অংশ (পার্থক্য + রাউন্ডিং); change_given ফেরত দেওয়া টাকা।
exports.up = db => db.query(`
alter table exchanges add column if not exists change_given numeric(14,2) not null default 0;
`);
