# Dokan POS v15 — Update Notes / আপডেট নোট

## বাংলা (সংক্ষেপে)

### কী ঠিক হয়েছে

**P0 (নিরাপত্তা ও ভিত্তি)**
- Migration 004: বিক্রির সময় পণ্যের cost স্ন্যাপশট (`cost_at_sale`) — পুরনো বিল বদলায় না।
- Migration 005: ফরেন কি — ভুল রেফারেন্সের ডেটা ঢুকতে পারে না।
- `backend/tz.js`: সময় Asia/Dhaka ভিত্তিতে; `TZ_OFFSET` দিয়ে বদলানো যায়।
- JWT: প্রোডাকশনে `JWT_SECRET` না থাকলে সার্ভার চালুই হয় না (হার্ড ফেইল)।
- গ্লোবাল রেট লিমিট; `/api/audit`-এ ফিল্টার (user/action/from/to)।

**P1 (ব্যবসার ফিচার)**
- Migration 006: পারচেজ অর্ডার (draft → ordered → receive) + সাপ্লায়ার পেমেন্ট লেজার। Receive করলে পুরনো purchase রিপোর্টের জন্য `purchases`/`purchase_items`-এও লেখা হয়।
- Migration 007: ব্যাচ/মেয়াদ (`products.batch_no`, `expiry_date`), স্টকটেক, কাস্টমারের ঠিকানা/নোট + সফট ডিলিট (`active=0`)।
- Migration 008: `payment_attempts` + বিক্রির `reconciliation_status`। গেটওয়ে শুধু স্ক্যাফোল্ড — আসল bKash/Nagad কল নেই।
- `backend/p1.js`, `pagination.js`, `gateway.js`, `notify.js`; API বিবরণ `P1_API.md`-তে। সার্ভার-সাইড সার্চ ও পেজিনেশন (`q`, `limit`, `offset`, `X-Total-Count`)।

**P2 (ফ্রন্টএন্ড)**
- `Modal.jsx`: `prompt`/`confirm`/`alert` ২৮টি থেকে ০ — সব ডায়ালগ এখন Modal কম্পোনেন্টে।
- `ErrorBoundary.jsx`; বিক্রির অঙ্ক `sellCalc.js`-এ আলাদা, Vitest দিয়ে ঢাকা।
- একটাই থিম, ড্যাশবোর্ড স্কেলিটন, রিপোর্টে KPI/ফিল্টার/পেজিনেশন, রিলোড ছাড়া ভাষা বদল, অনবোর্ডিং, কার্ট localStorage-এ সংরক্ষণ।
- `GET /api/sales`-এ method/user/from/to ফিল্টার যোগ হয়েছে (লাইভ DB-তে যাচাই হয়নি)।

**P3 (এই ফেজ — শুধু নিরাপদ অংশ)**
- Migration 009: `branches`, `branch_stock`, `stock_transfers` (+items), `promotions`। বিস্তারিত `P3_API.md`-তে।
- ব্রাঞ্চ API: তৈরি/তালিকা/ব্রাঞ্চ-স্টক; প্রথম ব্রাঞ্চই ডিফল্ট হয়। ডিফল্ট ব্রাঞ্চের `branch_stock` সবসময় `products.stock`-এর সমান রাখা হয়, তাই পুরনো একক-স্টক বিক্রির লজিক একটুও বদলায়নি।
- স্টক ট্রান্সফার API: draft → approve → complete (শুধু complete-এ স্টক সরে, এক transaction-এ) বা cancel। সোর্সে স্টক না থাকলে 409।
- প্রোমোশন: দুটি সহজ নিয়ম — buy-X-get-Y (একই পণ্য) ও ক্যাটাগরি % ছাড়; `POST /api/promotions/preview` দিয়ে কার্টের ছাড় দেখা যায়। বিক্রির সময় এখনো প্রয়োগ হয় না (নিচে "বাকি" দেখুন)। কুপন থাকলে প্রোমোশন বাদ যাবে — এই নিয়ম হুক পয়েন্টে লেখা আছে।
- Vitest: `sellCalc` ১২ থেকে ১৮ টেস্ট (rounding threshold edge ৭০/৭১ পয়সা, VAT-exempt লাইন, কুপন+লয়্যালটি, gift/voucher সীমা)। প্রোমোশনের pure গণিতের ৭টি টেস্ট আলাদা ফাইলে (`backend/test/promotions-pure.test.js`)।
- `/super` পাতা এখন ভাষা বদলে সাথে সাথে বদলায় (আগে `langchange` শুনত না)।
- `Sell.jsx` থেকে মৃত shift কোড সরানো হয়েছে (`shiftMode`/`doShift` — ওই মোডাল কখনো খোলার উপায় ছিল না; শিফট খোলা/বন্ধ ড্যাশবোর্ডেই আছে)।

### কী আংশিক
- মাল্টি-ব্রাঞ্চ: ডেটা মডেল + ট্রান্সফার API আছে, কিন্তু ডিফল্ট নয় এমন ব্রাঞ্চ থেকে বিক্রি হয় না; UI নেই।
- প্রোমোশন: সংরক্ষণ + preview আছে, বিক্রিতে প্রয়োগ হয়নি; হুক পয়েন্ট চিহ্নিত আছে (`backend/server.js`-এ কুপন লাইনের পরে)।
- VAT `inclusive: true` শুধু সংরক্ষিত থাকে; গণনা আগের মতো exclusive।
- SMS/WhatsApp নোটিফিকেশন: টেমপ্লেট আছে, পাঠানো বন্ধ আছে (`NOTIFY_ENABLED=1` + প্রোভাইডার না বসালে পাঠায় না)।

### কী বাকি
- ব্রাঞ্চ/ট্রান্সফার/প্রোমোশনের UI; ডিফল্ট নয় এমন ব্রাঞ্চ থেকে বিক্রি।
- প্রোমোশন বিক্রিতে প্রয়োগ + কুপন-সংঘাত পরীক্ষা (লাইভ DB-তে)।
- `/api/sales` ফিল্টার (method/user/from/to) লাইভ DB-তে যাচাই।
- Reports ক্যাশিয়ার ফিল্টার: এখন অ্যাডমিন-স্কোপড `/api/users`-এর উপর নির্ভরশীল।
- পেমেন্ট গেটওয়ে লাইভ করা (bKash/Nagad আসল API + webhook signature যাচাই)।

### কী কনফিগ লাগবে
- `JWT_SECRET`: প্রোডাকশনে বাধ্যতামূলক — না থাকলে সার্ভার চালু হয় না। লম্বা র‍্যান্ডম মান দিন; বদলালে সব সেশন বাতিল হয়।
- `DATABASE_URL`: PostgreSQL (Render)। `TZ_OFFSET`: ডিফল্ট `+6 hours` (Asia/Dhaka)।
- `SETUP_KEY`: পাবলিক URL-এ অবশ্যই দিন, নইলে প্রথম দোকান যে কেউ খুলতে পারে। `SUPER_ADMIN_PASSWORD`: কমপক্ষে ১২ অক্ষর।
- bKash/Nagad ক্রেডেনশিয়াল লাগবে, কিন্তু কোডে নেই: `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `NAGAD_MERCHANT_ID`, `NAGAD_MERCHANT_KEY`; চালু করতে `GATEWAY_PROVIDER`, `GATEWAY_ENABLED=1`। কখনো কোডে হার্ডকোড করবেন না।
- SMS প্রোভাইডার বন্ধ আছে: `NOTIFY_ENABLED=1` + প্রোভাইডার কনফিগ না করলে কিছু পাঠানো হয় না।

### পরীক্ষার ফলাফল (এই VM-এ, 2026-12-07)
- Frontend build: পাস (`vite build`, 6.85s)।
- Frontend Vitest: ১৮/১৮ পাস (আগে ১২)।
- Backend pure টেস্ট: প্রোমোশন ৭/৭ পাস (`node --test test/promotions-pure.test.js`)।
- Backend `npm test`: চালানো যায়নি — এই VM-এ PostgreSQL নেই, সব DB-নির্ভর suite `ECONNREFUSED 127.0.0.1:5432`-এ ব্যর্থ হয় (মোট ১৬৯ টেস্টের মধ্যে DB-ছাড়া ১১টি পাস)। এটা পরিবেশের সীমা, কোডের ব্যর্থতা নয়।
- বদলানো সব backend JS ফাইল `node --check` পাস; migration নম্বর 001–009 ফাঁক ছাড়া ঠিক আছে।
- `analysis-v14` ফোল্ডার অপরিবর্তিত আছে (৭ ডিসেম্বরের পরে ওখানে কোনো ফাইল বদলায়নি); `diff -rq` অনুযায়ী v15-এ ২৬টি নতুন ফাইল, ২৩টি বদলানো ফাইল (node_modules/dist বাদে নয় — zip-এ সেগুলো নেই)।

### ডেপ্লয়ের আগে করণীয়
1. PostgreSQL-এ পুরো টেস্ট চালান (`TEST_DATABASE_URL` দিয়ে `npm test`) — বিশেষ করে নতুন `p3_phase3.test.js`।
2. মাইগ্রেশনের আগে ব্যাকআপ নিন: `pg_dump "$DATABASE_URL" > backup.sql` (অ্যাপ নিজে ব্যাকআপ নেয় না; migration 009 নতুন টেবিল বানায়, পুরনো ডেটা বদলায় না)।
3. `/api/sales` ফিল্টার (method/user/from/to) লাইভে যাচাই করুন।
4. প্রোডাকশন env যাচাই করুন: `JWT_SECRET`, `SETUP_KEY`, `SUPER_ADMIN_PASSWORD`।
5. Render free plan শুধু টেস্টের জন্য — আসল দোকান চালুর আগে paid plan করুন (free DB-র মেয়াদ সীমিত, ব্যাকআপ নেই)।

---

## English (summary)

### What was fixed
- **P0:** migration 004 (`cost_at_sale` snapshot), 005 (foreign keys), `backend/tz.js` (Asia/Dhaka), JWT hard-fail in production without `JWT_SECRET`, global rate limiting, `/api/audit` filters.
- **P1:** migration 006 (purchase orders + supplier payments), 007 (batch/expiry, stocktakes, customer soft-delete), 008 (`payment_attempts` + sale reconciliation status); `p1.js`, `pagination.js`, `gateway.js` (scaffold only), `notify.js` (sending off by default); server-side search/pagination. See `P1_API.md`.
- **P2:** `Modal.jsx` (native prompt/confirm/alert 28 → 0), `ErrorBoundary.jsx`, `sellCalc.js` with Vitest cover, single theme, dashboard skeleton, report KPI/filters/pagination, reload-free language switch, onboarding, cart persisted in localStorage; `GET /api/sales` gained method/user/from/to filters (not verified on a live DB).
- **P3 (this phase, safe part only):** migration 009 (`branches`, `branch_stock`, `stock_transfers`, `promotions`); branch + stock-transfer APIs (draft → approve → complete, stock moves only on complete, in one transaction); two simple promotion rules (buy-X-get-Y, category percent) with a preview endpoint; `/super` now re-renders on language change; dead shift code removed from `Sell.jsx` (the modal could never open; shifts live in the dashboard). Vitest grew 12 → 18 tests; 7 new pure promotion tests. See `P3_API.md`.

### What is partial
- Multi-branch: data model + transfer API exist, but only the default branch sells; no UI.
- Promotions: stored + previewed, not applied at sale time; the hook point is marked (in `backend/server.js`, after the coupon line) and the rule is that a coupon sale skips promotions.
- VAT `inclusive: true` is stored only; calculation stays exclusive.
- SMS/WhatsApp notifications: templates exist, sending is off by default.

### What is remaining
- UI for branches/transfers/promotions; selling from non-default branches.
- Applying promotions at sale time + coupon-conflict tests on a live DB.
- Verifying the `/api/sales` filters on a live DB.
- Reports cashier filter still depends on the admin-scoped `/api/users` endpoint.
- Going live with the payment gateway (real bKash/Nagad API + webhook signature verification).

### Configuration needed
- `JWT_SECRET` mandatory in production (server refuses to start without it). `DATABASE_URL`, `TZ_OFFSET` (default `+6 hours`), `SETUP_KEY` (set it on any public URL), `SUPER_ADMIN_PASSWORD` (12+ chars).
- bKash/Nagad credentials are **not** in the code: `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `NAGAD_MERCHANT_ID`, `NAGAD_MERCHANT_KEY`; enable with `GATEWAY_PROVIDER` + `GATEWAY_ENABLED=1`. Never hardcode them.
- SMS provider is off: nothing is sent unless `NOTIFY_ENABLED=1` and a provider is configured.

### Test results (this VM, 2026-12-07)
- Frontend build: pass (`vite build`, 6.85s). Frontend Vitest: 18/18 pass (was 12).
- Backend pure tests: promotions 7/7 pass.
- Backend `npm test`: could not run — no PostgreSQL on this VM; every DB-backed suite fails with `ECONNREFUSED 127.0.0.1:5432` (11 of 169 tests pass, all DB-free). This is an environment limit, not a code failure.
- All changed backend JS files pass `node --check`; migrations 001–009 are contiguous.
- `analysis-v14` is untouched (no file modified there after 2026-12-07); `diff -rq` shows 26 new and 23 changed files in v15 (including node_modules/dist noise, which is excluded from the zip).

### Before deploying
1. Run the full test suite against PostgreSQL (`npm test` with `TEST_DATABASE_URL`), especially the new `p3_phase3.test.js`.
2. Back up first: `pg_dump "$DATABASE_URL" > backup.sql` (migration 009 only creates new tables; it does not change existing data).
3. Verify the `/api/sales` filters live.
4. Check production env: `JWT_SECRET`, `SETUP_KEY`, `SUPER_ADMIN_PASSWORD`.
5. Render free plan is for testing only — move to a paid plan before running a real shop (free DB expires and has no backups).
