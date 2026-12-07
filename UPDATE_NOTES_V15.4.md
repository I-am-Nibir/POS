# Dokan POS v15.4 — update notes

Frontend only. No backend code and no old migrations were changed.
After every bug: `npm run build` (vite) + `npm test` (vitest) in `frontend/`,
all green at the end: **build passes, 30/30 Vitest tests pass (3 files)**,
`npm run i18n:audit` passes with **0 missing EN keys**.

New dev dependencies (installed, in `package.json` / `package-lock.json`):
`@fontsource/inter`, `@fontsource/noto-sans-bengali`, `@fontsource/hind-siliguri`
(Bug 4) and `@testing-library/react@14`, `@testing-library/jest-dom@6`, `jsdom`
(Bug 2 component test). `@testing-library/jest-dom@8` was not installable: it
needs vitest >= 5 while the project pins vitest 2, so jest-dom 6 was used.

## Bug 2 — stale success message (Sell.jsx)

Cause: after a payment, `finish()` sets the success banner (`msg` with
`change`/`due`) and `last`, and `clear()` deliberately keeps both so the
receipt stays reprintable. But the next sale's first product only dropped
`last`; the success banner (and both print buttons) stayed on screen.

Fix:
- `frontend/src/Sell.jsx` — `dropStaleReceipt()` now also clears only the
  payment-success message:
  `setMsg(m => (shouldDropStaleSale(cart, m) ? null : m))`, still gated on
  the cart being empty, still called from `add()` (after the stock guards),
  customer-select and `addCust()` only. `clear()` / `scan()` / `finish()`
  untouched.
- `frontend/src/sellCalc.js` — new pure predicate
  `shouldDropStaleSale(cart, msg)` (empty cart + non-error msg with
  `change != null`); `Sell.jsx` wires `add()` through it.
- `frontend/src/Exchange.jsx` — added the missing
  `[printingId, setPrintingId] = useState(null)` state (receipt printing
  threw `ReferenceError`). The same class of bug existed for `receiptCfg`
  (used by `printReceipt` with no state), so that state was added too.

Tests: `frontend/src/__tests__/sellStaleReceipt.test.jsx` (component test,
jsdom + @testing-library/react; mocks `App.jsx` api/receipt, `Extra2.jsx`
CameraScan, `offline.js`, `store.js`):
(1) after payment, banner + both print buttons present; (2) after the first
product is added, success text and both print buttons are gone, cart has 1
item; (3) a second product grows the cart to 2 without over-clearing, and an
out-of-stock tap does not reach `dropStaleReceipt`, so the receipt stays
reprintable. Note on (3): the out-of-stock tap itself replaces the success
banner with the stock error (the stock guards in `add()` run before
`dropStaleReceipt()` and set an error message); the test asserts the
reprintable receipt survives, which is what `dropStaleReceipt()` controls.
Predicate unit tests were added to `sellCalc.test.js` as well.

## Bug 3 — due-collect warning colours (Extra.jsx, Modal.jsx, styles.css)

Cause: `#b91c1c` error text on the dark `#374151` surface (1.59:1), the
hardcoded `#dcfce7` / `#166534` success banner (1.45:1 in dark once
`styles.css` forced its background to `var(--cd)`), no warn variant on
`ConfirmModal` (due-collect confirm looked like an ordinary green submit),
`.df .b-pay` white-on-`#22c55e` (2.28:1), `var(--ok)` not resolving outside
`.nx`, and no `.df .b-void` rule.

Fix:
- `frontend/src/styles.css` — theme vars on `.main` / `.main.dark`:
  `--ok-bg/--ok-text/--ok-border`, `--err-bg/--err-text/--err-border`,
  `--warn-bg/--warn-text/--warn-border`, `--pay-bg`. `.msg` / `.msg.err` /
  `.msg.warn` now use them (duplicates at the old `:207-208` removed);
  `.msg button` inherits colour instead of hardcoded white/green.
  `.err-text{color:var(--bad)}` and `.due-success` (using the vars) added.
  `.df .b-pay` is now a single definition
  (`background:var(--pay-bg,#15803d)`); `.df .b-void` and `.df .b-warn`
  rules added; `.dlg.warn` gets an amber top border.
- `frontend/src/Extra.jsx` — all inline red errors now use `err-text`
  (Form, ledger error, due-collect `payErr`, supplier `payErr`, expense
  error); the due-collect success box uses `.due-success` with no inline
  background/border/colour; the due-collect `ConfirmModal` passes
  `variant="warn"`.
- `frontend/src/Modal.jsx` — `ConfirmModal` accepts `variant="warn"`
  (amber `b-warn` button + `warn` class on the dialog, via a new `dlgClass`
  prop on `Modal`).

Contrast, verified with a script (all >= 4.5:1): white on `#15803d` 5.02;
`#14532d` on `#dcfce7` 8.30, `#bbf7d0` on `#14532d` 7.52;
`#991b1b` on `#fee2e2` 6.80, `#fecaca` on `#450a0a` 11.16;
`#78350f` on `#fef3c7` 8.15, `#fde68a` on `#451a03` 12.03;
`#1c1917` on `#fbbf24` (warn button) 10.48; `#fca5a5` on `#374151` 5.43.
Deviation: the brief suggested `--pay-bg: #16a34a` (light) / `#15803d`
(dark) with white text "passing", but white on `#16a34a` is only 3.30:1,
so `--pay-bg` is `#15803d` in both themes.

## Bug 4 — fonts invisible / low contrast

Cause: fonts came only from Google Fonts (no local copy, service worker
never cached them), so offline Bangla/৳ could become tofu; several text /
button colours failed AA in one theme; text was dimmed with element
opacity; live emoji were used for icons.

Fix — fonts:
- `frontend/src/main.jsx` — Fontsource imports, only the used weights
  (Inter 400/600/700/800/900, Noto Sans Bengali 400/600/700, Hind Siliguri
  400/600/700). Bundling succeeded: `dist/assets` contains the woff/woff2
  files (108 assets). `frontend/index.html` — Google Fonts links removed.
- Robust stack everywhere (single token):
  `Inter, "Hind Siliguri", "Noto Sans Bengali", "SolaimanLipi", system-ui,
  -apple-system, "Segoe UI", "Nirmala UI", sans-serif` — `styles.css` body,
  `.kpi b`, `.tile b`; `Extra.jsx` Finance `card()`; `ErrorBoundary.jsx`.
  SolaimanLipi is NOT bundled (no Fontsource package exists); it stays in
  the stack as a system fallback. See the new "Fonts" section in `README.md`.
- `frontend/src/receipt.js` — receipt popup head now has a Google Fonts
  link (online) + the robust stack in `receiptCss` (offline fallback); the
  same link was added to the due-receipt popup in `Extra.jsx`.
  Offline receipts print correctly on machines with a Bengali system font.

Fix — contrast (all verified >= 4.5:1):
- `.brand` gets a solid `#a5b4fc` fallback colour (8.90:1 on the sidebar)
  before `background-clip:text` applies.
- `--panel` / `--border` defined in both `.main` themes, so the ledger panel
  in `Extra.jsx` no longer falls back to light `#f8fafc` in dark mode.
- Text vs button-bg tokens split in `.nx` / `.nx.light`: `--pr` text
  `#0f766e` light / `#2dd4bf` dark (4.98 / 5.54); `--ok` button bg `#15803d`
  both themes; `--er` text `#dc2626` light / `#fca5a5` dark in both `.nx`
  and `.nx.light`; `--inf` `#1d4ed8` / `#93c5fd`.
- `.b-pay` bg `#15803d`, `.b-hold` bg `#2563eb` (white 5.17), `.pm button.on`
  / `.page button[style]` / shared `btn`/`b` (`App.jsx`, `Extra.jsx`,
  `Extra2.jsx`) / ErrorBoundary retry bg `#0f766e` (white 5.47); same for
  `.page button.primary`, `.presets button.on`, `.subform>button`,
  `.authc button`, `.lsw button.on`.
- `.chg` light `#854d0e` (6.24 on `#dcfce7`), dark keeps `#facc15`;
  `.net` light `#166534` / `#991b1b` (4.80 / 5.60 on `#cbd5e1`), dark keeps
  `#22c55e` / `#f87171`; `.lnk a.rm` now `var(--er)`.
- All `color:'red'` / `#dc2626` / `#b91c1c` error text replaced with
  `var(--bad)` (`.err-text`): `App.jsx:302,319`, `Extra.jsx:49,112,154,356`
  (done under Bug 3), `Extra2.jsx:129,213,461`, `Dash.jsx:122,141,148,151,154`
  (plus the `#ef4444` error `<p>`s and the `Dash.jsx:29` error `<b>`).
  Also fixed under the same rule though not in the audit's line list:
  `Super.jsx` message/status colours and the `P1Screens.jsx` expired-row
  colour (`#b91c1c` -> `var(--bad)`).

Fix — opacity / small text: no more element opacity dimming text.
`button:disabled`, `.prow.off`, `.bottom button:disabled`,
`.df .b-pay:disabled`, `.page button:disabled`, `fieldset:disabled` now use
explicit dimmed colours + `cursor:not-allowed`; inactive tabs in
`Extra.jsx:109-110,282,289` and inactive rows in `Extra2.jsx:220,464`
(`.dim` class) the same way. Dead `.65` rule in `styles.css` deleted
(the `.8` rule for `.kpi small,.mut` stays). `.held-item span` opacity
also replaced with `var(--fs)`. `.net` raised to 12px bold, `.posmode
.lsw button` 10px -> 12px, Dash/Extra chart labels 9-10px -> 11px,
`.font-large` extended to `.net` / `.lsw button` / `.ps` / `.badge`.

Fix — emoji/glyphs: `🖨` -> `Printer` icon (`Sell.jsx`, `Exchange.jsx`,
`Extra2.jsx` sales list), `📷` -> `Camera` icon + "ক্যামেরা স্ক্যান" text
label (`Extra2.jsx:71`), `⟳` -> `RefreshCw`, `●` -> CSS dot
(`.net::before`), `✕` -> `X` icon (`Modal.jsx`, `Extra.jsx`, `Extra2.jsx`,
`P1Screens.jsx`), fullwidth `＋` -> `+`, `▮▯▮` -> `Barcode` icon. `×`
(U+00D7) kept for quantities. Dead i18n keys deleted: "💳 পেমেন্ট",
"⏸ হোল্ড", "✕ বাতিল", "🖨 রসিদ", "🖨 রসিদ প্রিন্ট", "● অনলাইন",
"● অফলাইন", "⟳ সিঙ্ক (", "％ ডিসকাউন্ট". The `✓` / `○` checklist marks in
`Dash.jsx:83` were left (dingbats, not emoji). `Extra2.jsx:255,299`
`fontSize: 10` are barcode print labels, not chart labels, so left alone.

## Bug 1 — English selected but Bangla still shows (i18n.js + all src files)

Cause: not missing keys — all `__()` keys were already in EN. The real
causes were module-level frozen maps, 6 missing EN keys, raw statuses,
hardcoded English, hardcoded `en-GB` dates, and stale held-bill state.

Fix — P0:
- Frozen maps moved inside render: `Sell.jsx` payment methods `M`,
  `Dash.jsx` payment methods `MN`, `Extra2.jsx` product-form labels `F`.
  Safe look-alikes NOT touched: `Extra.jsx` `payLabel`, `Subscription.jsx` /
  `SuperBilling.jsx` `STATUS`, `Extra2.jsx` `COL`, `Exchange.jsx` `check()`,
  `LoyaltySettings` `num()`, `ReceiptSettings` helpers (all store Bangla
  KEYS translated at render time).
- 6 missing EN keys added: "মুসক (VAT)" -> "Mushak (VAT)", "মেয়াদ শেষ" ->
  "Expiry", "স্টক ভ্যালুয়েশন" -> "Stock valuation", "ডেড স্টক" ->
  "Dead stock", "দ্রুত বিক্রি" -> "Fast-moving", "BIN (মুসক নম্বর)" ->
  "BIN (VAT number)".

Fix — P1:
- `TV` extended with `draft` / `ordered` / `received` / `partial` /
  `cancelled` / `open` (খসড়া / অর্ডার করা / রিসিভ হয়েছে / আংশিক / বাতিল /
  খোলা); `P1Screens.jsx` receive message now uses `tv(r.status)`.
- `ReceiptSettings.jsx` preview `useMemo` deps are now `[s, lang]`, so the
  receipt preview re-renders on language switch.
- Hardcoded `en-GB` dates replaced with lang-aware helpers:
  `receipt.js` `stamp()` -> `when()`, `Extra.jsx:59,160` -> `when()`,
  `Sell.jsx:600` -> new `time()` helper in `i18n.js` (time only,
  `bn-BD` / `en-GB`, Asia/Dhaka).

Fix — P2:
- Hardcoded English wrapped in `__()`: `SuperBilling.jsx:21` ("Payment" ->
  "পেমেন্ট"), `:51` ("Plan"), `Super.jsx:34,82` ("Super Admin"),
  `Subscription.jsx:48` ("Transaction ID" label), `P1Screens.jsx:205,322,
  329,401` ("PO" / "ID" / "SKU" headers), `VatSettings.jsx:41`
  ("BIN (NBR)"). New identity EN entries added for "PO", "ID", "SKU",
  "BIN (NBR)". `Super.jsx:51` now uses `rl(u.role)`. `Super.jsx:84`
  `' · trial'` replaced with `' · ' + __('ট্রায়াল')` (EN "trial").
- Receipt defaults (`receipt.js:5-8`): `thankYou`,
  `exchangePolicyText`, `exchangeNoRefundText` ship in English; when the
  shop never customised them (stored value still equals the English
  default), the Bangla text is shown in Bangla mode at print time
  (`BN_RECEIPT_DEFAULTS` + `receiptText()`). Customised text is always
  shown as stored. Verified by a Node check in both languages.
- Held bills: `hold()` no longer stores a translated `customerName`; the
  held-bill list re-resolves the name from the live customer list by `cust`
  id at render (old stored names kept as fallback). `Sell.jsx` also clears
  its toast message on `langchange` instead of showing a stale-language
  toast.
- Data is never translated: product/customer/shop/supplier names, SKUs,
  barcodes, phones and invoice numbers stay raw. Code comments untouched.

Audit proof: `frontend/scripts/i18n-audit.mjs` (npm script `i18n:audit`).
It extracts `__()` keys (trimmed, mirroring `__()`), plus variable-fed
Bangla literals (toggles/sizes arrays, STATUS/COL/payLabel maps, tab
labels), from `src/**/*.jsx|js`, and compares them against the EN keys.
Result: **EN keys 661, 766 `__()` keys and 828 Bangla literals checked, 0
missing** (exit 0). A negative test with a deliberately missing key failed
the audit with exit 1 as expected, then passed again after removal.

## Files changed

- `frontend/src/Sell.jsx` — Bugs 2, 1, 4
- `frontend/src/sellCalc.js`, `frontend/src/__tests__/sellCalc.test.js`,
  `frontend/src/__tests__/sellStaleReceipt.test.jsx` (new) — Bug 2
- `frontend/src/Exchange.jsx` — Bugs 2, 4
- `frontend/src/Extra.jsx` — Bugs 3, 4, 1
- `frontend/src/Modal.jsx` — Bugs 3, 4
- `frontend/src/styles.css` — Bugs 3, 4
- `frontend/src/main.jsx`, `frontend/index.html` — Bug 4
- `frontend/src/receipt.js` — Bugs 4, 1
- `frontend/src/ErrorBoundary.jsx`, `frontend/src/App.jsx`,
  `frontend/src/Extra2.jsx`, `frontend/src/Dash.jsx`,
  `frontend/src/P1Screens.jsx` — Bugs 4, 1
- `frontend/src/i18n.js` — Bugs 4, 1
- `frontend/src/ReceiptSettings.jsx`, `frontend/src/Super.jsx`,
  `frontend/src/SuperBilling.jsx`, `frontend/src/Subscription.jsx`,
  `frontend/src/VatSettings.jsx` — Bug 1
- `frontend/package.json`, `frontend/package-lock.json` — new deps + audit script
- `frontend/scripts/i18n-audit.mjs` (new) — Bug 1
- `README.md` — Bug 4 font documentation

## Still unverified

- Live PostgreSQL (backend tests were not run; no backend code changed, and
  no PostgreSQL is available in this VM).
- Real printer behaviour and the receipt popup in a real browser.
- Live-browser visual check of light/dark themes (contrast ratios were
  verified numerically, not by eye).
- Known remaining nits, out of this audit's scope: dashboard KPI icon chips
  use white icons on `#14b8a6` / `#22c55e` / `#f97316` (below 3:1 non-text
  contrast); sidebar nav-icon gradients are decorative.
