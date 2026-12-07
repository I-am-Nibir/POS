# POS (Node.js + PostgreSQL + React)
PostgreSQL lagbe. Docker thakle:
  docker run -d --name dokan-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 -v dokan-pg:/var/lib/postgresql/data postgres:16
Backend:  cd backend && npm install && DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres JWT_SECRET=$(openssl rand -hex 32) npm start
First run: open the site -> 'First-time setup' screen -> shop name, shop code, and your own admin account (no default password exists).

## Onek dokan (multi-tenant)
- Login-e lage: dokaner code + username + password. Username/SKU/phone protiti dokane alada bhabe cholte pare.
- SETUP_KEY na dile shudhu prothom dokan khola jay. Dile login page-e "Notun dokan khulun" ashe, ar key jana lage.
  Public URL-e SETUP_KEY obosshoi din, noile prothom dokan je kew khule felte pare.
- Dokaner list `platform.shops` table-e; protiti dokaner data `shop_<id>` schema-te.

## Super Admin
- Environment variable din: `SUPER_ADMIN_PASSWORD` (kompokkhe 12 okkhor), icche hole `SUPER_ADMIN_USER` (default `superadmin`).
- Tarpor `https://apnar-site/super` khulun. Dokan dekha, notun dokan, chalu/bondho, ar user-er password reset.
- Password bodlate variable bodle redeploy korun; ager session batil hobe. Variable na thakle Super Admin bondho thake.
- Ager (ek dokan) version theke update korle purono data nije "main" code-er dokan hoye jay. Er pore purono version-e fera jabe na
  (purono code data dekhte pabe na), tai ashol data thakle age backup nin.
Frontend: cd frontend && npm install && npm run dev  -> http://localhost:5173
Production: frontend-e `npm run build` korle backend nijei dist serve korbe.

## Env
JWT_SECRET (required) | SETUP_KEY (optional) | PORT | DATABASE_URL (required) | DB_POOL_MAX (10) | TZ_OFFSET ('+6 hours') | HTTPS=1 (HTTPS-er pichone chalale)
Receipt header: app-er "Receipt Settings" theke set korun.

## Receipt printing (browser)
- Computer-e thermal printer-er driver install korun (USB ba LAN), tarpor "রসিদ প্রিন্ট" chepe browser print dialog theke printer bachun. Bangla lekha print hoy.
- Receipt Settings-e 58mm/80mm ar auto print bachha jay. Auto print-er jonno site-er pop-up allow korun.
- Cash drawer lagle printer driver-er cash drawer option check korun (driver onujayi bhinno).

## Fonts (v15.4)
- App fonts are self-hosted with Fontsource (`@fontsource/inter`,
  `@fontsource/noto-sans-bengali`, `@fontsource/hind-siliguri`); only the
  weights the UI uses are bundled (Inter 400/600/700/800/900, Noto Sans
  Bengali 400/600/700, Hind Siliguri 400/600/700). The files are bundled into
  `dist/assets` by `npm run build`, so after the first load the app works
  offline, including Bangla text and ৳ (U+09F3). The service worker caches
  same-origin requests, so the bundled fonts are cached like the rest of the
  app shell.
- SolaimanLipi is NOT bundled (no Fontsource package exists for it). It stays
  in the font stack as a system fallback, after Hind Siliguri and Noto Sans
  Bengali: `Inter, "Hind Siliguri", "Noto Sans Bengali", "SolaimanLipi",
  system-ui, -apple-system, "Segoe UI", "Nirmala UI", sans-serif`.
- The receipt popup (`window.open`) is a separate document, so it cannot use
  the bundled fonts directly. It loads Inter + Noto Sans Bengali from Google
  Fonts when online and falls back to the same system stack offline. Offline
  receipts therefore print correctly on machines with a Bengali system font,
  and may show tofu (boxes) for Bangla/৳ on a machine with no Bengali font
  at all.
- Emoji are not used in the UI any more (they render as tofu without an emoji
  font). Icons are lucide-react SVGs; the online/offline dot is CSS; ×
  (U+00D7) is kept for quantities because it is safe in Inter.

## Offline mode
- Internet gele bikri local-e jomা hoy (OFF-xxxx), internet ashle auto sync (idempotent, duplicate hoy na).
- Offline-e coupon/gift card, notun customer/product kaj kore na. Offline-e tab/browser bondho korben na (login session harabe).
- Service worker (app offline-e khola) er jonno HTTPS ba localhost lagbe. LAN IP-te http hole SW chalu hobe na.
- Sync fail hole (jemon product delete hoyeche) browser-er localStorage 'failed' list-e thake.


## POS updates
- Cashier manual discount is limited to 10% of the subtotal; the backend checks the combined manual + coupon discount as well. Manager/admin accounts are not subject to the cashier limit.
- Sell screen supports Taka and percentage discount entry, void confirmation with undo, editable cart quantities, held-bill details, receipt reprint, customer name/phone search, and per-item VAT labels.
- Admin/manager users can add, hide/show, and delete tagged demo data from the bottom of the Dashboard. Demo records include 50 products, 100 customers, 5 suppliers, sample sales, expenses, two coupons, and a gift card.
- Demo rows are marked with `is_demo`; hiding them excludes them from product/customer/supplier/sales/expense lists and reporting queries without deleting real data.

## Render-e deploy
Notun bhabe: Render Dashboard -> New -> Blueprint -> ei repo. `render.yaml` web service ar PostgreSQL duitai banabe.
Age theke hate banano service thakle: New -> Postgres diye database banan, tarpor service-er Environment-e `DATABASE_URL` (database-er Internal URL) boshan. `DB_FILE` ar disk muche felte paren.
Free plan shudhu test-er jonno. Free database-er meyad shimito ebong backup nei.

## Database code lekhar niyom
`await db.prepare(sql).get/all/run()` (placeholder `?` ba `@name`). Shudhu porar jonno `db.snapshot`. Porte-lekha ek sathe thakle `await db.transaction(async()=>{...})()` byabohar korun. `await` bad diben na.

## Test
Prothome ekbar `npm run build` (ba `npm --prefix backend install`), tarpor `npm test`.
Test-er jonno cholonto PostgreSQL lagbe (default `postgres://postgres:postgres@127.0.0.1:5432/postgres`, onno hole TEST_DATABASE_URL din).
Protiti test nijer osthayi database banay o muche fele. Ashol database-er server TEST_DATABASE_URL-e diben na. Thik kora somossar test: backend/test/regressions.test.js.
GitHub-e push korle `.github/workflows/test.yml` nije test chalay.

## Database migration
Server chalu hole `backend/db/migrations/` er notun file gulo nije cholbe.
- Schema bodlate notun file jog korun: `002_short_name.js`, vitore `exports.up = db => db.query('...')`. Chole jaoa file bodlaben na.
- `migrations/` protiti dokaner schema-te alada chole; shob dokaner sadharon table-er jonno `platform/`.
- SQL-e schema-r naam likhben na (`public.` ba `shop_1.`); app nijei dokan bose dey. `platform` table porte `db.inSchema('platform', ...)`.
- Data thaka database-e notun migration deploy korar age nije backup nin (`pg_dump "$DATABASE_URL" > backup.sql`). App nije backup ney na.
- Migration fail korle rollback hoy ebong server chalu hoy na.

## Phase 2 (v15 P1) — backend business features

Notun migration `006_purchase_orders`, `007_stocktake_batch`, `008_payments`.
Shob notun API-er talika, request/response akriti o role: `P1_API.md` dekhun.

- Purchase order workflow (`/api/purchase-orders`): draft → ordered → receive
  (stock bare, `purchases`/`purchase_items`-eo lekha hoy, `products.cost` update).
  Supplier edit/ledger/delete (due ba khola order thakle delete 409), expense edit.
- Customer edit/merge/detail. Delete soft (`active=0`): due/point/store-credit
  thakle 409. Merge ek transaction-e due, point, credit, bikri, due_payments
  ek customer-e niye jay.
- NBR VAT: `vat-settings`-e `bin` (BIN number) o `inclusive` toggle (shudhu
  songrokkhito; gonona ager moto exclusive). `GET /api/reports/vat` (moat bikri,
  korjoggo, kormukto, output VAT, exchange-e ferot VAT, rate onujayi bhag).
  Receipt-e BIN dekhate `receipt-settings`-e `showBin` toggle.
- Stocktake (`/api/stocktakes`), batch/meyad (`products.batch_no`,
  `expiry_date`), stock valuation / expiring / dead-stock / fast-moving report.
- Due ageing (`/api/reports/due-ageing`, customer + supplier, 0-30/31-60/61-90/90+).
- Server-side search o pagination: `/api/products`, `/api/customers`,
  `/api/sales`, `/api/suppliers`, `/api/coupons`, `/api/giftcards`,
  `/api/expenses`-e `q`, `limit`, `offset`; moat sonkha `X-Total-Count` header-e.
- Exchange receipt: `GET /api/exchange/:id/receipt`.
- Payment gateway (`backend/gateway.js`) shudhu scaffold: ashol bKash/Nagad API
  call nei, credential nei. Manual bKash/Nagad ager moto kaj kore.
  Live korte ja lagbe (env var, kokhono code-e hardcode korben na):
  - bKash: `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_APP_KEY`, `BKASH_APP_SECRET`
  - Nagad: `NAGAD_MERCHANT_ID`, `NAGAD_MERCHANT_KEY` (ebong proyojone public/private key)
  - Chalu korte: `GATEWAY_PROVIDER=bkash|nagad`, `GATEWAY_ENABLED=1`,
    `GATEWAY_SANDBOX=0` (production). Webhook signature jachai
    `gateway.js`-er `verifySignature()`-e likhte hobe; jotokkhon secret bosano
    na hoy, kono callback bisshas kora hoy na.
- SMS/WhatsApp (`backend/notify.js`): template ache (due reminder, offer,
  digital receipt), pathano default bondho (`NOTIFY_ENABLED=1` ebong provider
  bosale tobei pathabe). Kono provider key code-e nei; provider-er credential
  env var-e dite hobe.

## Phase 4 (v15 P3 + final check) — branches, transfers, promotions (safe part)

Notun migration `009_branches_promotions`. API-er talika o hook point:
`P3_API.md` dekhun. Bangla + English update note: `UPDATE_NOTES_V15.md`.

- Branch (`/api/branches`, `/api/branches/:id/stock`): prothom branch-i
  default hoy. Default branch-er `branch_stock` sobsomoy `products.stock`-er
  soman rakha hoy, tai purono ekok-stock bikrir logic bodlayni. Default noy
  emon branch-er stock sudhu track kora hoy; sekhan theke bikri hoy na.
- Stock transfer (`/api/stock-transfers`): draft → approve → complete
  (shudhu complete-e stock sore, ek transaction-e) ba cancel. Source-e stock
  na thakle 409.
- Promotion (`/api/promotions`, `/api/promotions/preview`): duti sohoj niyom —
  buy-X-get-Y (eki ponno) o category % char. Bikrite ekhono proyog hoy na;
  hook point `backend/server.js`-e coupon line-er pore, ar niyom: coupon
  thakle promotion bad jabe.
- `/super` ekhon bhasha bodle sathe sathe bodlay (age `langchange` shunto na).
- `Sell.jsx` theke mrito shift code (`shiftMode`/`doShift`) sorano hoyeche —
  oi modal kokhono kholar upay chilo na; shift khola/bondho dashboard-ei ache.
- Vitest 12 theke 18 test (rounding threshold edge 70/71 poisha, VAT-exempt
  line, coupon+loyalty, gift/voucher sima); promotion-er pure goniter 7ti test
  alada file-e (`backend/test/promotions-pure.test.js`).
- Baki: branch/transfer/promotion-er UI; default noy emon branch theke bikri;
  promotion bikrite proyog + coupon-songhat porikkha; `/api/sales` filter
  live DB-te jachai. Deploy-er age: PostgreSQL-e `npm test` chalan, age
  `pg_dump` backup nin, `JWT_SECRET`/`SETUP_KEY`/`SUPER_ADMIN_PASSWORD` jachai
  korun. Ei VM-e backend `npm test` chalano jayni (PostgreSQL nei,
  `ECONNREFUSED 127.0.0.1:5432`); frontend build o Vitest 18/18 pass.
