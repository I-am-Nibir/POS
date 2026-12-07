// Frontend-এ দোকানের timezone offset-এর একটাই উৎস।
// সার্ভারের TZ_OFFSET env-এর ডিফল্ট ('+6 hours', Asia/Dhaka) এর সাথে মিলিয়ে রাখতে হবে।
// সার্ভার থেকে মান আনা (API) এখনো হয়নি; পরের ফেজে সার্ভার-চালিত মানে যাওয়া যেতে পারে।
export const TZ_OFFSET_HOURS = 6;
export const dh = o => new Date(Date.now() + TZ_OFFSET_HOURS * 3600e3 + o * 864e5).toISOString().slice(0, 10);
