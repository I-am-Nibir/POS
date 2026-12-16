# Dokan POS

## What is this project for?

Dokan POS is a point-of-sale system built for Bangladeshi shops. It replaces the paper ledger and calculator at the counter: staff ring up sales, print receipts, track stock, record customer dues (baki), and see daily reports — all from a browser, in Bangla or English.

One deployment can serve many shops at once. Each shop signs in with its own shop code, and every shop's products, customers, and sales stay completely separate.

## Why it's good

- **Built for how local shops actually work** — customer due (baki) tracking, loyalty points, gift cards, coupons, VAT, and Bangla receipts with ৳ amounts.
- **Sales don't stop when the internet does** — offline sales are saved on the device and sync automatically when the connection returns, without duplicates.
- **Fast at the counter** — product and customer search, held bills, editable quantities, discounts (Taka or percentage), void with undo, and receipt reprint.
- **Thermal printer friendly** — 58mm/80mm receipt printing through the browser, with Bangla text and optional auto-print.
- **Control for owners** — role-based accounts (cashier, manager, admin), a cashier discount limit enforced by the server, stock and expiry tracking, purchase orders, supplier ledgers, and VAT and due-ageing reports.
- **Many shops, one server** — multi-tenant by design, with a super-admin panel to create, enable/disable shops, and reset passwords.

## Built with

Node.js and PostgreSQL on the backend, React on the frontend. The frontend is served by the backend in production, and the app shell is cached so it opens offline.

## Run it

You need PostgreSQL. With Docker:

```bash
docker run -d --name dokan-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 -v dokan-pg:/var/lib/postgresql/data postgres:16
cd backend && npm install
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres JWT_SECRET=$(openssl rand -hex 32) npm start
```

Then open the site and complete the first-time setup (shop name, shop code, and your own admin account — there is no default password). For frontend development: `cd frontend && npm install && npm run dev`.

Deploying on Render: create a Blueprint from this repo — `render.yaml` provisions both the web service and PostgreSQL.

## Before going live

- Always set a strong `JWT_SECRET`, and set `SETUP_KEY` on any public URL — without it, anyone could create the first shop.
- Set `SUPER_ADMIN_PASSWORD` (at least 12 characters) only if you want the `/super` panel enabled.
- Back up the database (`pg_dump`) before deploying schema changes; migrations run automatically on startup and the app does not back up for you.
- Free-tier hosting is fine for testing, but free databases expire and have no backups — use a paid database for real shop data.
