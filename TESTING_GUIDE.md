# Rent Management System — Tester Guide

A quick, action-focused checklist (~15 minutes) to test every screen and workflow in the platform end-to-end using the **Admin** account.

---

## 1. Launch & Sign In (~2 min)

```bash
git clone https://github.com/Eyeyuel/rent-management-system.git
cd rent-management-system
pnpm install
pnpm prisma:generate
pnpm --filter "./packages/*" build
pnpm db:seed
pnpm dev
```

> Wait a few seconds for the **Electron Desktop Window** to open automatically (use the desktop app window, not an external browser).

- **Login Account (Admin):**
  - **Username:** `admin`
  - **Password:** `adminadmin`
- [ ] **Choose a Building to Manage:** Click **Manage Building** on **Bole Tower A** to enter the workspace.

---

## 2. Global Controls Quick Check (~1 min)

Check the left sidebar header and top toolbar:

- [ ] **Active Building Switcher (top of left sidebar):** Switch between **Bole Tower A** and another seeded building, or click **View Building Picker**.
- [ ] **Late Fee Notifications Bell (top-right):** Click the bell icon → verify overdue charges pending review appear (**Review** opens the Late Fee decision dialog).
- [ ] **Theme Toggle (top-right):** Cycle **System → Light → Dark** and verify tables, drawers, and charts adapt cleanly.
- [ ] **Language Switcher (top-right globe):** Switch **English → አማርኛ (Amharic) → ትግርኛ (Tigrinya) → English**.

---

## 3. Complete Golden Flow: Create → Bill → Collect → Report (~7 min)

Follow these steps in order — each step builds directly on the previous one.

### Step A — Create a Building & Utility Templates (`Sidebar Switcher` + `Buildings & Rooms`)

1. Click the **Active Building Switcher** at the top of the left sidebar → click **Add Building**:
   - **Building Name:** `Test Plaza` | **Building Code:** `TST-01` | **Address:** `Bole Road` | **Total Floors:** `3`
   - Turn ON **Enable 15% VAT on Base Rent by default** and set **Default Withholding Tax (%)** to `2`.
   - Click **Save Building** _(saving automatically selects **Test Plaza** as your active building)_.
2. Open **Buildings & Rooms** from the left sidebar, scroll to **Utilities & Service Fee Templates**, and click **Add Utility / Fee** twice:
   - **Metered Utility:** Name `Electricity`, Charge Category `Utility`, Billing Method `Metered Reading`, Meter Unit Label `kWh`, Rate per Unit `5.50` → **Save Utility Template**.
   - **Fixed Fee:** Name `Security`, Charge Category `Service Fee`, Billing Method `Fixed Monthly`, Default Monthly Amount `500` → **Save Utility Template**.

### Step B — Add a Room & Inspect Details (`Buildings & Rooms`)

> **Note:** At least one room must exist in a building before you can register tenants in it.

1. Click **Add Room**:
   - Building `Test Plaza`, **Room Number** `101`, **Floor** `1`, **Room Type** `Office`, **Size (m²)** `45`, **Monthly Rate (ETB)** `15000`, Status `Vacant`, plus a short **Description** → click **Create Room**.
2. Click Room **101** (or the **Eye / View room details** icon):
   - [ ] Verify the **Room 101 Details** drawer shows `45 m²`, calculated **ETB 333.33 / m²**, and your description.
   - [ ] Test **Edit Room** inside the drawer and confirm changes save cleanly.

### Step C — Register a Tenant & Upload an Attachment (`Tenants & Leases`)

1. Open **Tenants & Leases** from the left sidebar (make sure **Test Plaza** is selected in the top-left Building Switcher).
2. On the **Tenants** tab, click **New Tenant**:
   - **Full Name:** `Test Tenant` | **Phone:** `+251911000001` | **Email:** `test@example.com` | **ID / Passport Number:** `ET-1001` → **Save Tenant**.
3. On `Test Tenant`'s row, click **Files (0)** → click **Upload ID / Agreement Attachment** (accepts `PDF`, `PNG`, `JPG`, `WEBP`, `DOCX`, `XLSX`, `TXT`, or `CSV`) → close and confirm it updates to **Files (1)**.

### Step D — Create a Lease & Export Word Agreement (`Tenants & Leases`)

1. Click **New Lease**:
   - Select **Tenant** `Test Tenant` and **Vacant Room** `TST-01 — Room 101 · 45 m² (ETB 15,000.00)`.
   - Confirm **15% VAT**, **2% Withholding Tax**, and the badge showing your 2 building utility templates attached automatically → click **Create Lease**.
2. Switch to the **Leases** tab on **Tenants & Leases**:
   - [ ] Click the **Document** icon (**Export Word Lease Agreement**) → verify `.docx` file saves with room size (`45 m²`), tax terms, and utilities schedule.
   - [ ] Click the **Tune** icon (**Configure Tax & Utilities**) → verify `Electricity` & `Security` are attached and editable.
   - [ ] Open **Buildings & Rooms** briefly and confirm Room `101` is now `Occupied` by `Test Tenant`.

### Step E — Generate Monthly Billing & Inspect Invoice (`Payments & Ledger`)

1. Open **Payments & Ledger** from the left sidebar (with **Test Plaza** active).
2. Click **Generate Charges**:
   - In the modal for the current **Billing Month**, find **Room 101** → enter **Current** Electricity reading `200` (with Prev `0` → confirm live preview shows `Calculated: ETB 1,100.00`).
   - Click **Generate Monthly Invoices**.
3. On the **Rent Charges** tab, click the **Details / View** icon (**Invoice breakdown & line items**) on Room `101`:
   - [ ] Verify exact math: Base Rent `ETB 15,000.00`, VAT 15% `+ETB 2,250.00` (on Base Rent only), Withholding 2% `-ETB 300.00`, Utilities `ETB 1,600.00` (`1,100 + 500`), Net Collectible Total `ETB 18,550.00`.
   - [ ] Optionally test **Add Utility / Service Fee Line** → **Add Line**, then remove it with the trash icon.
   - [ ] Click **Print Invoice PDF** inside the drawer to preview the formatted invoice.

### Step F — Record Payment, Receipt, Adjustment & Expense (`Payments & Ledger`)

1. On Room `101`'s charge row, click **Pay** (or top **Record Payment**):
   - Enter `10000` ETB, Method `Bank Transfer`, Reference `FT-001` → **Post Payment**.
   - [ ] Confirm charge status turns `Partial` and **Outstanding** drops to `ETB 8,550.00`.
2. Switch to the **Ledger Entries** tab:
   - [ ] Click **Print PDF Receipt** on your `FT-001` payment entry.
   - [ ] Click **Post Reversal (Append-Only)** on a payment (enter a reason) → confirm historical row stays untouched and a negative reversal entry appends.
   - [ ] Test top **Post Adjustment** button cleanly.
3. Switch to the **Expenses** tab → click **Record Expense**:
   - Select **Building** `Test Plaza`, **Category** `Maintenance`, **Title** `Lobby Paint`, **Amount (ETB)** `1200` → **Save Expense**.
   - [ ] Confirm **Expenses / Net Operating** KPI strip updates immediately.

### Step G — Dashboard Analytics & Comprehensive Reports (`Building Overview` + `Reports & Exports`)

1. Open **Building Overview** (switch Building Switcher between **Test Plaza** and **Bole Tower A** to inspect both fresh and 24-month seeded history):
   - [ ] Check KPI cards & 14-day sparklines.
   - [ ] Hover bars/lines/slices on **Collection & Billing Trend**, **Monthly Revenue vs Expenses**, and **Room Occupancy Mix**.
   - [ ] On **Bole Tower A**, find **Overdue Charges Awaiting Late Fee Decision** → click **Decide Fee** (apply or skip a fee).
2. Open **Reports & Exports** from the left sidebar:
   - **Date Presets & Range:** Click **This Month**, **Last 3M**, **Last 6M**, **YTD**, and **Last 24M** (or edit **From Month** / **To Month**) — confirm KPI summary cards update smoothly with zero horizontal table overflow.
   - **Cascading Filters:** Narrow **Building → Floor → Room → Tenant → Lease → Utility / Service (`Electricity`) → Lease Status**, then test **Reset Filters**.
   - **Check all 8 Tabs:**
     - [ ] **Rent Collection** — building totals: rooms, base rent, VAT, utilities, billed, collected, outstanding, expenses, net & rate %
     - [ ] **Utility & Meters** — clickable utility summary chips + `Prev` / `Curr` / `Usage` (`kWh`/`m³`) / `Rate`
     - [ ] **Invoices & Taxes** — per-invoice base rent, VAT, WHT, utilities, paid, balance & status
     - [ ] **Rooms & Floors** — toggle **Building Summary** (`m²`) vs **Rooms & Floors** (`Rate / m²` & room revenue)
     - [ ] **Account Statement** — chronological Debit / Credit / Running Balance ledger
     - [ ] **Overdue Balances** _(select **Bole Tower A** or **All Buildings**)_ — days overdue, aging bucket (`1-30`, `31-60`, `61-90`, `90+`), and **Notice (.docx)**
     - [ ] **Expenses & P&L** — toggle **Expense Vouchers** vs **By Category**
     - [ ] **Tenant Roster** — unit `m²`, status, balance, and **Lease (.docx)** button
   - **Scoped Exports:**
     - [ ] Select a filtered scope (e.g. `Last 6M` + **Utility & Meters**), click **Export Excel (.xlsx)**, then **Open Last File** to inspect title/scope banner, frozen headers, multiple sheets, and `SUM` formulas.
     - [ ] Click **Print PDF** to verify landscape formatting, KPI summary strip, scope metadata, and `TOTAL` footer row.

---

## 4. Lifecycle, Backups & Settings Checks (~5 min)

- **Lease Lifecycle (`Tenants & Leases` → `Leases` tab):**
  - [ ] Click **Renew lease** on any active lease → change end date / rent → **Confirm Renewal**.
  - [ ] Click **Terminate lease** on `Test Tenant`'s lease (enter a reason) → confirm lease becomes `Terminated` and Room `101` returns to `Vacant`.
- **Void Expense (`Payments & Ledger` → `Expenses` tab):**
  - [ ] Click **Void expense** on `Lobby Paint` with a reason → verify status changes to `Voided` and totals recalculate.
- **Archive Safety (`Buildings & Rooms` / `Tenants & Leases`):**
  - [ ] Archive vacant Room `101` and `Test Tenant` (now that the lease is terminated).
- **Backups, Audit & Settings (`Backups & Settings`):**
  - [ ] **Backups & Restore:** Click **Create Local Backup** and confirm a `.db` snapshot appears in **Local Backups Directory** _(avoid running Restore unless testing recovery intentionally)_.
  - [ ] **Audit History:** Search `TENANT` or `PAYMENT` to verify every action above was logged with actor and timestamp.
  - [ ] **Appearance:** Try another **Brand Theme Preset** and **Color Mode**.
  - [ ] **System Status:** Confirm **API: OK / DB: connected**, and optionally test **Export Sample Excel**, **Preview Printable PDF**, and **Export Sample Word**.

---

## Quick Bug Report Template

```text
Screen / Tab: (e.g. Reports & Exports -> Utility & Meters)
Steps Taken:
Expected Result:
Actual Result / Error Toast:
```
