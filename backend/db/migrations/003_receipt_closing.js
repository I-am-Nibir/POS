// exchange নিয়মের নিচের ইংরেজি ধন্যবাদ লাইনটি আলাদা বার্তা ছিল, "ধন্যবাদ বার্তা" বন্ধ করলেও ছাপা হতো।
// যে দোকান ওটা বদলায়নি তাদের থেকে সরানো হলো; নিজের লেখা থাকলে অক্ষত থাকে।
exports.up = db => db.query(`
update app_settings set value=(value::jsonb || '{"exchangeClosingText":""}'::jsonb)::text
 where key='receipt' and value::jsonb->>'exchangeClosingText'='Thank you for shopping with us.';
`);
