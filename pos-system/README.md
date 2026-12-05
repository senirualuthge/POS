# Shop POS

A browser-based point-of-sale system for a small shop, built with plain HTML, CSS and JavaScript.
It runs entirely in the browser and keeps its data in `localStorage`; there is no server, no build
step and no third-party library.

---

## Opening the application

1. Open the `pos-system` folder.
2. Double-click `index.html`, or drag it into any modern browser (Chrome, Edge, Firefox or Safari).

No installation, server or internet connection is needed. Everything the app needs is in the
folder, so it also works from a USB stick.

### Demo accounts

| Username  | Password     | Role          |
|-----------|--------------|---------------|
| `admin`   | `admin123`   | Administrator |
| `cashier` | `cashier123` | Cashier       |

These accounts are created automatically the first time the application starts. They exist so the
system can be demonstrated; change them or add your own from **Settings → Staff accounts**.

---

## What the system does

| Area | What you can do |
|------|-----------------|
| **Dashboard** | Today's sales, average sale, low-stock count, seven-day trend, recent transactions and best sellers. Every figure is calculated from saved sales — nothing is pre-filled. |
| **Point of Sale** | Search or scan products, filter by category, build a cart, change quantities, apply a percentage or fixed discount, and take payment. |
| **Checkout** | Cash (with change calculation), card, bank transfer or other. Cash cannot be less than the amount due. |
| **Receipts** | On-screen receipt after every sale, with a print layout sized for a thermal receipt printer. Old receipts can be reprinted from Sales. |
| **Products** | Add and edit products, set price, cost, unit, category, low-stock threshold. Products are deactivated rather than deleted, so old receipts stay correct. |
| **Categories** | Add, rename and deactivate categories. A category cannot be deactivated while active products still use it. |
| **Inventory** | Adjust stock in or out with a required reason, see the last movement for each product, and browse the full movement history. |
| **Sales** | Search completed sales by receipt number, cashier, date range or payment method; open a sale to see its items and reprint it. |
| **Reports** | Date-filtered sales totals, payment mix, top products, category breakdown, low stock and stock movements. Each table exports to CSV. |
| **Settings** | Shop details, currency label, tax rules, discount limit, low-stock threshold, staff accounts, backup/restore and a full reset. |

### Roles

- **Administrator** — every module.
- **Cashier** — Point of Sale and Sales only, and only the sales they completed.

Role checks are a demonstration of the workflow. They are **not** a security boundary; see
*Limitations* below.

### Business rules the code enforces

- One calculation path for every sale: line totals → subtotal → discount → tax → grand total,
  rounded to two decimal places.
- The discount cannot exceed the shop-wide percentage limit, and a fixed discount cannot exceed the
  subtotal.
- Tax can be added at checkout (*exclusive*) or treated as already included in prices (*inclusive*).
  Inclusive tax is extracted from the price and shown for information; it does not change the total.
- Stock can never go negative, and every stock change is written to the movement history.
- A sale is saved together with its stock movements in one operation. If any write fails, nothing is
  saved, so stock cannot be deducted twice or half-deducted.
- Each sale stores a snapshot of the item name, SKU, unit price and line total. Editing a product
  later does not rewrite past receipts.
- Receipt numbers follow `POS-YYYYMMDD-0001` and restart each day.
- The Complete sale button locks while saving, so a double click cannot record two sales.

---

## Files

```
pos-system/
├── index.html              Application shell, login form, script order
├── README.md               This file
└── assets/
    ├── css/
    │   ├── style.css       Design tokens, base typography, forms
    │   ├── layout.css      Sidebar, top bar, page layout, responsive rules
    │   ├── components.css  Cards, buttons, tables, modals, POS tiles, receipt
    │   └── print.css       Receipt print layout
    └── js/
        ├── utils.js        Helpers, formatting, modals, toasts, CSV, SHA-256
        ├── calc.js         Single source of truth for sale arithmetic
        ├── validation.js   Form and backup validation
        ├── storage.js      localStorage access, seeding, sale commit, backup
        ├── auth.js         Local login and session
        ├── receipt.js      Receipt rendering and printing
        ├── dashboard.js    Dashboard view
        ├── products.js     Product catalogue view
        ├── categories.js   Category view
        ├── checkout.js     Payment capture and sale submission
        ├── pos.js          Till: search, cart, discount, totals
        ├── inventory.js    Stock levels and movements
        ├── sales.js        Sales history and reprints
        ├── reports.js      Filtered reports and CSV exports
        ├── settings.js     Shop settings, staff, backup and reset
        └── app.js          Navigation, routing and boot
```

Scripts are loaded in dependency order at the end of `index.html`. Each file adds one module to a
single `POS` namespace, for example `POS.Store`, `POS.Calc` and `POS.Views.products`.

---

## Data storage

Everything is stored under seven `localStorage` keys:

| Key | Contents |
|-----|----------|
| `pos_products` | Product records |
| `pos_categories` | Category records |
| `pos_sales` | Completed sales with item snapshots |
| `pos_stock_movements` | Every stock in/out movement |
| `pos_users` | Staff accounts (salted password hashes) |
| `pos_settings` | Shop details and sales rules |
| `pos_meta` | Schema version and timestamps |

The open cart is kept in `sessionStorage`, so a half-finished sale survives a page refresh but is
cleared when the tab closes. The login session is also kept in `sessionStorage`.

### Backup and restore

**Settings → Backup and restore** exports a single file containing products, categories, sales,
movements, settings and staff accounts. Restoring validates the file first (application name,
version, required lists, at least one active administrator) and asks for confirmation before it
replaces anything. **Reset all data** deletes everything and starts a fresh store with the default
accounts; it also asks for confirmation and cannot be undone.

Take a backup before a demonstration, and keep a copy outside the browser.

---

## Limitations — read before using real data

This is a coursework project that demonstrates point-of-sale workflows. It is honestly not ready for
a real shop:

- **Data lives in one browser on one computer.** There is no server, no synchronisation and no
  multi-device access. Clearing browsing data, using private browsing, or reinstalling the browser
  erases everything that was not backed up.
- **The login is a workflow demonstration, not real security.** Accounts and password hashes are in
  the same browser storage the page can read, and anyone with developer tools can bypass the role
  checks. Use server-side authentication and authorisation before letting staff or real customer
  data near it.
- **Passwords are stored as salted SHA-256 hashes.** That is better than plain text, but a slow,
  memory-hard algorithm (bcrypt, scrypt or Argon2) belongs on a server, not in the page.
- **Card payments are recorded, not processed.** The system stores only the payment method. It never
  asks for, transmits or stores card numbers, CVVs, PINs or bank credentials.
- **No customer accounts or personal data.** Sales are anonymous, which keeps the privacy risk low
  but also means no loyalty or customer history.
- **Stock and money are handled as JavaScript numbers**, rounded to two decimals at every step. That
  is adequate for a demonstration; production accounting should use integer minor units or a decimal
  library.
- **Single user at a time.** Two tabs open on the same browser can overwrite each other's changes
  because `localStorage` has no locking.
- **Reports are calculated in the browser** from the saved sales. They are accurate for the data
  present, but not an accounting system and not a substitute for a tax invoice.

---

## Quick demonstration script

1. Sign in as `admin` / `admin123`.
2. **Categories** → add `Beverages`.
3. **Products** → add two or three products with opening stock and a low-stock threshold.
4. **Point of Sale** → add items, apply a 10% discount, choose Cash, enter more cash than the total
   and complete the sale. Show the change and the receipt.
5. **Inventory** → show the stock that was deducted and the movement history.
6. **Sales** → open the sale and reprint the receipt.
7. **Reports** → switch between Today, Last 7 days and This month, then export a CSV.
8. **Settings** → change the shop name, enable tax, export a backup, then sign in as `cashier` to
   show the reduced menu.

---

## Testing performed

- 27 automated logic checks in headless Chrome: seeding, login rules, SHA-256 test vectors, sale
  arithmetic (discount, exclusive and inclusive tax, rounding), validation and receipt numbering.
- 82 automated browser checks covering the full flow: login, categories, products, cart limits,
  discount limits, checkout, underpayment rejection, stock deduction, duplicate-commit protection,
  receipts, reports, settings, backup validation, restore, reset, role restrictions and the mobile
  layout.
- Print layout checked by generating a PDF from the print stylesheet.

---

## License

Written for coursework. Use and adapt freely for learning.
