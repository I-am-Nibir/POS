// সার্ভারে timezone offset-এর একটাই উৎস। সব রিপোর্ট/তারিখের হিসাব এটাই ব্যবহার করে।
// TZ_OFFSET env (যেমন '+6 hours', Asia/Dhaka); না দিলে বা ভুল হলে '+6 hours'।
// ফ্রন্টএন্ডের dh() হেল্পার frontend/src/tz.js-এ একই মানের শেয়ার্ড কনস্ট্যান্ট ব্যবহার করে।
const TZ = /^[+-]\d{1,2} hours$/.test(process.env.TZ_OFFSET || '') ? process.env.TZ_OFFSET : '+6 hours';
module.exports = { TZ };
