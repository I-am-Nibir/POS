# Dokan POS v15 — Update Notes / আপডেট নোট

## v15.3 — 2026-12-07 (সাইডবার পুনর্গঠন: রিপোর্ট + অ্যাডমিন প্যানেল, হালকা UI পলিশ)

### সাইডবারের নতুন গঠন (v15.3)
- রিপোর্ট গ্রুপ (ম্যানেজার ও অ্যাডমিন, ক্যাশিয়ার নয়): প্যারেন্ট `রিপোর্ট` — ভেতরে `সাধারণ রিপোর্ট` (rep2, আগের সাধারণ রিপোর্টের স্ক্রিন) ও `উন্নত রিপোর্ট` (p1rep, আগের উন্নত রিপোর্টের স্ক্রিন)। ম্যানেজারের দুটোতেই আগের মতো প্রবেশাধিকার আছে — ব্যবহারকারীর সিদ্ধান্ত অনুযায়ী উন্নত রিপোর্ট অ্যাডমিন প্যানেলে নেওয়া হয়নি।
- অ্যাডমিন প্যানেল (শুধু অ্যাডমিন): প্যারেন্ট `অ্যাডমিন প্যানেল` — ভেতরে ক্রমানুসারে `অডিট লগ`, `রসিদের সেটিং`, `ভ্যাট`, `রাউন্ডিং`, `ইউজার`। সবগুলো আগে টপ-লেভেল অ্যাডমিন-অনলি আইটেম ছিল।
- বাকি ক্রম অপরিবর্তিত: ড্যাশবোর্ড, বিক্রি, পণ্য, কাস্টমার (সাবমেনুসহ), স্টক (সাবমেনুসহ), রিপোর্ট, হিসাব (সাবমেনুসহ), কুপন/গিফট, লেবেল, অ্যাডমিন প্যানেল, সাবস্ক্রিপশন। সাবস্ক্রিপশন আলাদাই আছে (অ্যাডমিন প্যানেলে নেওয়া হয়নি)।
- ট্যাব id (`rep2`, `p1rep`, `audit`, `receipt`, `vat`, `rounding`, `users`) ও তাদের স্ক্রিন একদম আগের মতো — শুধু NAV-এর গ্রুপিং বদলেছে; পেজের শিরোনাম (`allNav`) দুই চাইল্ডের লেবেলই আগের মতো খুঁজে পায়।
- ভূমিকা অনুযায়ী সাইডবার: অ্যাডমিন — সবকিছু (ড্যাশবোর্ড, বিক্রি, পণ্য, কাস্টমার তালিকা + রিওয়ার্ড পয়েন্ট, স্টক সব, রিপোর্ট দুটো, হিসাব সব, কুপন/গিফট, লেবেল, অ্যাডমিন প্যানেলের ৫টি, সাবস্ক্রিপশন); ম্যানেজার — ড্যাশবোর্ড, বিক্রি, পণ্য, কাস্টমার তালিকা, স্টক সব, রিপোর্ট দুটো, হিসাব সব, কুপন/গিফট, লেবেল (অ্যাডমিন প্যানেল ও সাবস্ক্রিপশন দেখে না); ক্যাশিয়ার — শুধু বিক্রি ও কাস্টমার তালিকা।
- ফাইল: `frontend/src/App.jsx` (NAV, `expanded` প্রাথমিক মান, ট্যাব বদলে প্যারেন্ট খোলার `useEffect`, `Settings` আইকন ইমপোর্ট), `frontend/src/i18n.js` (নতুন EN: `অ্যাডমিন প্যানেল` → Admin Panel, `সাধারণ রিপোর্ট` → General Reports), `frontend/src/styles.css` (পলিশ)। আইকন: রিপোর্ট প্যারেন্ট BarChart3, অ্যাডমিন প্যানেল Settings।

### হালকা UI পলিশ (v15.3)
- সক্রিয় নেভ আইটেম এখন আরও পরিষ্কার: টিল রঙের বাম অ্যাকসেন্ট + হালকা উজ্জ্বল ব্যাকগ্রাউন্ড (প্যারেন্ট ও সাবআইটেমেও)। গ্রুপগুলোর মধ্যে ফাঁকা জায়গা একরকম করা হয়েছে। রং/থিম, ফন্ট, বিক্রির স্ক্রিনে কোনো বদল নেই।
- কোলাপসিবল (সরু আইকন-অনলি) সাইডবার করা হয়নি: বিক্রির স্ক্রিনে সাইডবার আগেই আইকন-অনলি (56px) হয়, আর গ্লোবাল কোলাপস টগল ৯০০px-এর নিচে মোবাইলে সাইডবারের টপ-রো লেআউটের সাথে সংঘর্ষ করত — আধা-কাজ করা কোলাপস না দিয়ে বাদ দেওয়া হয়েছে।

### v15.3 যাচাই
- ফ্রন্টএন্ড বিল্ড পাস (`vite build`, 4.07s, 2331 মডিউল); Vitest 23/23 পাস (v15.2 বেসলাইন অপরিবর্তিত)।
- `__()` কভারেজ: EN কী ৬৫৫, missing 0 (নতুন ২টি লিটারেলসহ)।
- NAV গঠন স্ক্রিপ্ট দিয়ে যাচাই: গ্রুপ/চাইল্ড/ক্রম/শো-ফ্ল্যাগ ও সব রেন্ডার ব্রাঞ্চ (`rep2`, `p1rep`, `audit`, `receipt`, `vat`, `rounding`, `users`, `sub`) অপরিবর্তিত।
- **লাইভে যাচাই হয়নি:** আসল ব্রাউজারে সাইডবারের ভিজ্যুয়াল চেক (ডেস্কটপ ও মোবাইলে গ্রুপ খোলা/বন্ধ, তিন ভূমিকার সাইডবার), লাইভ PostgreSQL, ম্যানুয়াল গিটহাব আপলোড।

## v15.2 — 2026-12-07 (2টি নতুন রিপোর্ট করা বাগের ফিক্স)

### Bug 1 — রিপোর্টে ৳ চিহ্ন কেটে যেত
- আসল কারণ: ৳ চিহ্নে `overflow:hidden` ছিল না — ২২px বোল্ড টাকার অঙ্ক তার টাইল/কার্ডের চেয়ে চওড়া হয়ে পাশের টাইলের নিচে চলে যেত, তাই লেজ কাটা মনে হতো। আসল ফন্ট মাপে ৳12,34,567.89 প্রায় ১৪৩px, কিন্তু Finance কার্ডের কনটেন্ট মাত্র ১০৬px ছিল। Inter-এ ৳ (U+09F3) গ্লিফ নেই, তাই সবসময় ফলব্যাক ফন্ট থেকে আসে।
- ফাইল: `frontend/src/styles.css`, `frontend/src/Extra2.jsx`, `frontend/src/P1Screens.jsx`, `frontend/src/Extra.jsx`, `frontend/index.html`
- `.totals` মিন ট্র্যাক ১৮০px → ২০০px; `.tile b` ও `.kpi b`-তে `overflow-wrap:anywhere` + `font-family: Inter, "Noto Sans Bengali", system-ui, sans-serif`; `.kpi`-তে `min-width:0` ও `.kpi>div{min-width:0}` যাতে ফ্লেক্স চাইল্ড সংকুচিত হতে পারে। নতুন `.num` ক্লাস: টাকার কলাম ডান-সারিবদ্ধ, `white-space:nowrap`, `font-variant-numeric:tabular-nums`।
- Reports (Extra2) ও P1Reports-এর সব টাকার কলামে `.num` — VAT হারভিত্তিক, স্টক ভ্যালুয়েশন, ডিউ এজিং (বাকি + ০-৩০/৩১-৬০/৬১-৯০/৯০+), ডেড স্টক, দ্রুত বিক্রি, সেলস তালিকা। টেবিলগুলো আগের মতো `.scroll`/`overflow-x:auto` র‍্যাপারে থাকে, তাই ক্লিপ না হয়ে স্ক্রল হয়।
- Finance কার্ড: minWidth ১৩০ → ১৮০, ভ্যালুতে `overflow-wrap:anywhere` + বাংলা ফন্ট স্ট্যাক + `title` (হোভারে পুরো অঙ্ক)।
- `index.html`-এ Google Fonts থেকে Inter + Noto Sans Bengali লোড করা হয়েছে (`display=swap`) — ৳ যন্ত্রে বাংলা ফন্ট না থাকলেও ঠিকমতো দেখাবে। অফলাইনে আগের সিস্টেম ফন্টেই ফিরে যায়। ৳ চিহ্ন রাখা হয়েছে, "Tk"/"BDT" দিয়ে বদলানো হয়নি।
- যাচাই করা ভিউ: Extra2 Reports (KPI টাইল, টেবিল, সেলস তালিকা), P1Reports VAT/ভ্যালুয়েশন/ডিউ এজিং/ডেড/ফাস্ট, Finance কার্ড + সিরিজ টেবিল + খরচের তালিকা, Dash KPI। CustomerDetail, SupplierLedger, PurchaseOrders টেবিলে একই প্যাটার্ন আছে, পরে `.num` নেওয়া যাবে।

### Bug 2 — নতুন কাস্টমারে ফোন বাধ্যতামূলক
- ফোন ফরম্যাট (ফ্রন্টএন্ড ও ব্যাকএন্ডে একই `normalizePhone` নিয়ম): স্পেস/ড্যাশ ফেলে দিয়ে ১১ ডিজিট `01[3-9]xxxxxxxx` (যেমন 01712345678) অথবা `+8801[3-9]xxxxxxxx` (যেমন +8801712345678)। অন্য কিছু (ভুল দৈর্ঘ্য, 012…, +44…-এর মতো অন্য দেশের কোড, অক্ষর, খালি) বাতিল। সংরক্ষণ সবসময় ১১ ডিজিটের `01…` ফর্মে (+8801712345678 → 01712345678), তাই ডুপ্লিকেট চেকও নরমালাইজড ভ্যালুতে হয়।
- ফাইল: `frontend/src/phone.js` (নতুন, ESM), `backend/phone.js` (নতুন, CommonJS), `frontend/src/Sell.jsx`, `frontend/src/Extra.jsx`, `frontend/src/Modal.jsx`, `backend/extra.js`, `backend/p1.js`, `frontend/src/i18n.js`, `frontend/src/__tests__/phone.test.js` (নতুন), `backend/test/sales.test.js`
- ফ্রন্টএন্ড: Sell-এ নতুন কাস্টমার মোডালে লেবেল এখন `ফোন` (আগে `ফোন (ঐচ্ছিক)`), `validate` দিয়ে খালি হলে "ফোন নম্বর দিতে হবে", ভুল হলে "সঠিক ফোন নম্বর লিখুন" — PromptModal এখন `validate` ফিল্ড সাপোর্ট করে, এরর ইনলাইন দেখায়। Extra.jsx-এর "কাস্টমার যোগ" ফর্মেও সাবমিটের আগে একই যাচাই, এরর লাল রঙে ইনলাইন। দুই জায়গাতেই নরমালাইজড ফোন পোস্ট হয়।
- ব্যাকএন্ড: `POST /api/customers` এখন ফোন ছাড়া/ভুল ফোনে 400 এরর দেয় ("Phone number is required" / "Enter a valid phone number" — বাংলায় `srv()` দিয়ে দেখায়)। ডেমো সিড ও টেস্ট হেল্পার বৈধ ফোনই ব্যবহার করে, তাই ভাঙে না।
- এডিট-ফ্লো সিদ্ধান্ত: `PUT /api/customers/:id` (CustomerDetail)-এ ফোন **ঐচ্ছিকই থাকবে** — ফোন ছাড়া পুরনো কাস্টমার এডিট করা যাবে (নাম/ঠিকানা/নোট বদলালে ফোন অপরিবর্তিত থাকে, খালি করাও যায়)। তবে এডিটে ফোন দিলে একই নিয়মে যাচাই ও নরমালাইজ হয় (ভুল হলে 400)। কারণ: বাগটি শুধু নতুন কাস্টমার তৈরির; পুরনো ফোনহীন রেকর্ডে এডিটের সময় ফোন চাপালে বৈধ এডিট আটকে যেত, আর ব্যাকফিলের কোনো পথ ছিল না।
- নতুন টেস্ট: ফ্রন্টএন্ডে phone.test.js ৫টি কেস; ব্যাকএন্ডে sales.test.js-এ ২টি নতুন টেস্ট (তৈরির যাচাই + এডিট আচরণ) — তবে এগুলো লাইভ ডেটাবেসে যাচাই হয়নি (নিচে দেখুন)।

### v15.2 যাচাই
- ফ্রন্টএন্ড বিল্ড পাস (`vite build`, 7.35s); Vitest 23/23 পাস (18/18 বেসলাইন + 5টি নতুন phone টেস্ট); `node --check` পাস (backend/phone.js, extra.js, p1.js, test/sales.test.js, frontend/src/phone.js)।
- `__()` কভারেজ: EN কী ৬৫৩, missing 0 (নতুন ২টি লিটারেলসহ)।
- ফন্ট-মেট্রিক মাপে যাচাই: টাইল ১৭৬px ও Finance কার্ড ১৫৬px কনটেন্টে Inter-মেট্রিকে সব লম্বা অঙ্ক (৳12,34,567.89 সহ) ধরে; চওড়া ফলব্যাক ফন্টে বেশি হলে এখন ভেতরে wrap হয়, পাশের টাইলের নিচে যায় না।
- **লাইভে যাচাই হয়নি:** ব্যাকএন্ড টেস্ট স্যুট — এই VM-এ PostgreSQL নেই (127.0.0.1:5432-এ সংযোগ ব্যর্থ), তাই sales.test.js-এর নতুন ২টি টেস্টসহ DB-নির্ভর স্যুট চলেনি; আসল ব্রাউজারে ৳-এর ভিজ্যুয়াল চেক (ডেস্কটপ ও সরু মোবাইল ভিউপোর্টে বড় অঙ্ক দিয়ে), আসল PostgreSQL-এ কাস্টমার তৈরির ফ্লো, ম্যানুয়াল গিটহাব আপলোড।

## v15.1 — 2026-12-07 (4টি রিপোর্ট করা বাগের ফিক্স)

### Bug 1 — কাস্টমার লিস্ট থেকে বাকি আদায়: কনফার্ম / সাকসেস / অটো-প্রিন্ট
- ফাইল: `frontend/src/Extra.jsx` (শুধু Customers কম্পোনেন্ট)
- "জমা নিন"-এ ক্লিক করলে এখন `ConfirmModal` খোলে — কাস্টমারের নাম, জমার টাকা, মাধ্যম, জমার পর বাকি কত থাকবে — দেখিয়ে নিশ্চিত করলে তবেই POST হয়। পোস্ট চলাকালীন স্পিনার/বিজি থাকে; ব্যর্থ হলে পে-ফর্ম খোলা থাকে, এরর দেখায়।
- সাকসেস ব্যানার এখন সবুজ, চোখে পড়ার মতো (রসিদ নম্বর, জমা, এখন বাকি + প্রিন্ট বোতাম); × চাপলে বা নতুন জমা সফল হলে ছাড়া মুছে না — অন্য কাস্টমারের পে-ফর্ম খুললেও থাকে। সফল হলে পাতা স্ক্রল করে ব্যানারে নিয়ে যায়।
- অটো-প্রিন্ট: Customers এখন `/api/receipt-settings` পড়ে; `printMode` auto হলে সফল জমার পর রসিদ নিজে থেকে খোলে। পপ-আপ ব্লক হলে আগের "রসিদ খুলতে পপ-আপ অনুমতি দিন" ব্যানার দেখায়, চুপচাপ ব্যর্থ হয় না। ব্যাকএন্ড বদলায়নি (`POST /api/customers/:id/pay` আগের মতো `{ok:1, payment}` দেয়)।

### Bug 2 — ইংরেজি মোডে নতুন লেখা বাংলায় দেখাত
- ফাইল: `frontend/src/i18n.js` (শুধু EN ডিকশনারিতে এন্ট্রি যোগ; বাংলা কী একটাও বদলায়নি)
- `__()` লিটারেলের কভারেজ স্ক্রিপ্ট: ৫৬৮টি ইউনিক লিটারেল, EN কী ৫০৫ → ৬৫১, **missing 0** (একটাও ব্যতিক্রম লাগেনি)। এর মধ্যে Bug 1-এর ২টি নতুন লিটারেলও আছে ("বাকি আদায় নিশ্চিত করুন" ও কনফার্ম মেসেজ)। P1Screens (পারচেজ অর্ডার, স্টকটেক, VAT রিপোর্ট, ডিউ এজিং, কাস্টমার এডিট/মার্জ/ডিলিট), Sell (হেল্প, ডিসকাউন্ট সীমা, বাকি কনফার্ম, প্রসেসিং), Modal, ErrorBoundary, Dash অনবোর্ডিং, VatSettings, receipt.js, Extra/Extra2 — সব ঢাকা হয়েছে।

### Bug 4 — বিক্রিতে আগের রসিদের প্রিন্ট বোতাম থেকে যেত
- ফাইল: `frontend/src/Sell.jsx`, `frontend/src/receipt.js`
- `clear()` এখনো `last` ছোঁয় না — তাই সদ্য শেষ হওয়া বিলের রিপ্রিন্ট বোতাম (টুলবক্স + সাকসেস মেসেজ) আগের মতোই কাজ করে। নতুন বিক্রি সত্যিই শুরু হলে (খালি কার্টে প্রথম পণ্য যোগ, বা কাস্টমার বদল — নতুন কাস্টমার যোগসহ) `dropStaleReceipt()` আগের `last` মুছে দেয়। হোল্ড/বাতিল/রিকল করলে `last` নষ্ট হয় না।
- `receipt()` এখন পপ-আপ ব্লক হলে `false` ফেরত দেয় (আগে চুপচাপ কিছুই করত না); Sell-এ রিপ্রিন্ট বোতামে ব্লক হলে "রসিদ খুলতে পপ-আপ অনুমতি দিন" এরর দেখায়। অটো-প্রিন্ট ব্লক হলে সেলের সাকসেস মেসেজ (পরিবর্তন/বাকির অঙ্কসহ) রেখেই হিন্ট যোগ হয়, যাতে আবার প্রিন্ট করা যায়। মেসেজের ভেতরের প্রিন্ট বোতামে ক্লিক করলে মেসেজ মুছে না (`stopPropagation` আগেই ছিল, যাচাই করা হয়েছে)। রসিদের HTML/কনটেন্ট বদলায়নি।

### v15.1 যাচাই
- ফ্রন্টএন্ড বিল্ড পাস (`vite build`, 2330 মডিউল, 7.35s); Vitest 18/18 পাস; `node --check` পাস (i18n.js, receipt.js)।
- `__()` কভারেজ স্ক্রিপ্ট আবার চালিয়ে missing 0 নিশ্চিত করা হয়েছে।
- **লাইভে যাচাই হয়নি:** আসল PostgreSQL-এ ডিউ কালেক্ট / বিক্রির ফ্লো, আসল ব্রাউজারে পপ-আপ ব্লক আচরণ ও প্রিন্টার, ম্যানুয়াল গিটহাব আপলোড।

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
