# CLAUDE.md

Guidance for AI coding assistants (and humans) working in this repository.

## What this is

eCommerce **modular monolith** in a pnpm workspace:

- `apps/frontend`: Next.js 16 App Router, React 19. Storefront = ehans-mart template design
  (template CSS, no Tailwind); admin at `/admin` = Tailwind 4 port of glowy's admin
- `apps/backend`: NestJS 12 (ESM), Prisma 7, PostgreSQL 17
- `packages/shared`: `@ehans/shared`, framework-agnostic zod schemas, types and constants
- `design/ehans-mart`: the original static HTML template (its own git repo). **Reference only**,
  never served, never edited, never formatted
- `infrastructure/`: Dockerfiles, host Nginx config, deploy/backup scripts
- `docs/`: architecture, database design, deployment, development setup (read these first)

## Current scope

- **Dev data:** `pnpm db:seed` loads the live ehansmart.com catalog (33 collections with group parents, 46 products,
  collection memberships in live order); home media (hero, banners, logo, collection/product images) are local
  copies in `public/assets/live` (the launch defaults are `DEFAULT_HOME_CONTENT` in `@ehans/shared`). The home page
  mirrors the live site: hero, category row, grid banners, "Trending Items" grid (collection `trendy-items`, manual
  order, Show more); hero, banners and the grid's collection/title are edited in Content → Home banners.
- **Built:** catalog backend (categories, products, images, options/variants, bundles, cross-sells;
  public `GET /api/v1/catalog/*`), and the full storefront design (home, collections, product,
  cart, about, contact, FAQ, policies, blog, 404) with a browser cart (localStorage).
- **Checkout (glowy port, cash on delivery):** Buy-now popup and `/checkout` (cart) place real orders via
  `POST /api/v1/orders`; prices, bundle discounts and delivery (district → zone → the charge set in Settings → Store settings,
  default ৳80 inside Dhaka / ৳130 outside) are computed by the API (`POST /checkout/quote`), never the browser.
  Stock is reserved in the order transaction (`CatalogCheckoutService`). Confirmation: `/orders/<number>?t=<token>`
  (secret link, 30 days).
  The `/checkout` page is the landing page's checkout design: `checkout-view.tsx` renders `QuickCheckout` with
  `inline` (the popup's `.qx` form in the page, two columns on desktop, `.qx-checkout` / `.qx-page` styles): details
  with area suggestions and the district list, payment (COD, Send Money, online gateways with plans), your order with
  × per line, coupon, the recommended product (order bump), "+ নোট যোগ করুন". Details are refilled from localStorage
  `ehans-qc-customer` / `ehans-mart-customer`, else the signed-in profile. bKash / Nagad show their logos
  (`public/assets/payments/bkash.png` / `nagad.png`, `WalletLogo`) in the popup, the checkout page and landing pages
  (custom HTML too). The page quotes with `stockReport: true` to
  warn per product above stock or its limit (`quantityLimit()`: the product's max per order, else 10 raised to its
  biggest bundle; bundles up to `MAX_BUNDLE_PIECES` 100 pieces, never above max per order); ordering still checks stock.
  **Send Money** (`MANUAL_METHODS` `bkash_manual` / `nagad_manual`; numbers + account kind in Settings → Payments,
  app_settings `payments_manual`, `GatewaysService.manual()`; public in `GET /store/payments` `manual`): the shopper
  sends the total and types the TrxID (`TRX_ID_PATTERN`, a TrxID can't be reused); the order is saved with
  `payment_status` `unverified`, `payment_reference` = TrxID, `online_amount` = total. Staff press "Money received"
  (paid, `advance` = amount) or "Not received" (failed, advance 0) on the order page
  (`POST admin/order-payments/:number/manual`). Counts as paying the risky-number advance.
  Every non-COD order row in `/admin/orders` shows the method, payment status, TrxID (copy), the wallet it came from and
  "Check payment →" / "Payment details →" to `/admin/orders/<n>` (the payment box with these buttons).
  **Order bump** (cart checkout only): `CatalogCheckoutService.bumpOffer()` = the product form's **Checkout offer**
  (`products.checkout_offer_id`, one product; its own percent `checkout_offer_percent` and line under the offer
  `checkout_offer_note`, sent as `OrderBumpOffer.note`, shown by `bumpNote(store.bumpNote, note)`: empty = Store settings'
  text) of the most expensive cart product (next one when it can't be offered:
  hidden, out of stock or in the cart); the migration started each product with its first cross-sell; product names on checkout lines and the bump link to the product page in a new tab (`CheckoutLine.slug` / `OrderBumpOffer.slug`); the product form's pickers (cross-sells, Checkout offer, Thank-you offer) choose through Shopify's "Add products" window (`product-picker-modal.tsx`, search or browse every product, 20 per page); at `bumpPrice()` (`BUMP_DISCOUNT_PERCENT` 20 %, rounded to
  10 taka); quote `withBump` returns `bump`, `addBump` adds the line; `place` with `addBump` prices it again.
  **Thank-you page** (`/orders/<n>?t=`, `thank-you-view.tsx`, client's storefront demo pageThanks, `.dco .thanks` /
  `.post-up` / `.pu-*` styles): "Thank you, {first name}!", Payment / Deliver to, items, totals, Continue shopping,
  confetti once per order per browser (`confetti.ts`). **Thank-you offer**: the confirmation returns `postOffer` (same
  pick as the order bump, priced by `postPurchasePrice()`, `POST_PURCHASE_DISCOUNT_PERCENT` 50 %, with a `blurb`) while
  `postOfferOpen` (pending + cash on delivery + nothing paid). `POST /orders/:n/post-offer?t=` adds one piece to the same
  order (stock reserved, subtotal/total up, `order_items.post_purchase`, order event "Added from the thank-you offer"),
  `DELETE` takes it back out, `POST …/decline` hides it; `orders.post_offer` (`added` / `declined`) makes it one answer
  per order (undo = declined, as the demo). **Settings** (Marketing → Discounts → Thank-you offer, `/admin/coupons/thank-you`, app_settings
  `post_offer`, `GET/PUT admin/post-offer`, `PostOfferSettings`): on/off, percent (`POST_OFFER_PERCENT_BOUNDS` 5–90),
  badge text (`badge`, `{percent}` filled by `postOfferBadge()`, empty = `DEFAULT_POST_OFFER_BADGE`, sent as `PostOffer.badge`),
  a fixed product (skipped when ordered/hidden/out of stock → automatic pick) and packs on/off. The card lets the shopper
  pick an in-stock variant and a Bundle & Save pack (`PostOffer.variants` / `packs`, `CatalogCheckoutService.postOfferDetails`);
  `POST …/post-offer` takes optional `{ variantId, quantity }` (no body = the default pick, 1 piece) and
  `postOfferLine` prices it with `postOfferPackPrice()` (bundle price less the percent, whole taka per piece).
- **Customer accounts (glowy "customer" guard):** `/account/login`, `/account/register` (mobile + password),
  `/account` (my orders = orders placed while signed in), `/account/orders/<n>`, `/account/profile` (default address,
  password). Customers are `users` with `isAdmin=false`; the API refuses customer tokens on admin routes and vice
  versa (`CustomerGuard` / `AdminGuard`). Session token in the httpOnly cookie `ehans_customer` (path `/`); checkout
  links orders to the signed-in customer and prefills from the profile. Staff reset passwords on the admin customer page.
  `POST /account/login` takes `phone` **or** `email` (the account's email, case-insensitive; phone wins if both);
  `CustomerGuard` reads `Authorization: Bearer <token>` (the storefront sends the cookie's token that way, the app its own).
- **Mobile app** (Flutter, separate folder `C:\Users\hrido\Desktop\ehans_shop`, not in this repo): uses only the public
  API (`api.ehans.io`, images from `ehans.io`): catalog, `/checkout/quote` + `POST /orders` (COD and Send Money; no
  online gateways), `/account/*` with a Bearer token. API changes must keep those request/response shapes working.
  Android id `com.qualixe.ehans_shop`. **Admin app** (Flutter, `C:\Users\hrido\Desktop\ehans_admin`,
  `com.qualixe.ehans_admin`, staff accounts only, Bearer token): `admin/auth/*` (two-step too),
  `admin/reports/dashboard`, `admin/order-panel/orders[/:n[/status|/notes]]`, `admin/order-payments/:n/manual`,
  `admin/inventory`, `admin/customers`, `admin/navigation`; its tabs follow the account's permissions.
- **Admin (`/admin`), ported from the glowy Laravel app** (`C:\Users\hrido\Desktop\glowy`, reference only),
  slice by slice, matching glowy's screens and behaviour:
  - Slice 1 (done): sign-in + staff section permissions, glowy shell (sidebar, topbar, light/dark,
    collapse), dashboard (on glowy's orders schema; zeros until orders exist), Products (list + add/edit
    with media, options/variants, collections), Categories, Inventory, Reviews, admin search. Unported
    menu entries open `/admin/modules/<slug>` ("coming soon").
  - Slice 2: Orders done (list with status/date/search/channel filters, status popup, bulk status, inline
    notes, order page with fulfilment form, printable invoice at `/admin/invoice/<number>`; cancel/return
    restocks via `CatalogCheckoutService.release`; BD Courier fraud check in `modules/fraud`, results cached
    per phone in `fraud_checks`, key in Settings → Fraud checker (`/admin/settings/fraud`, app_settings `bdcourier`) else `BDCOURIER_API_KEY`) and Customers (grouped by phone from orders,
    `/admin/customers`; no storefront accounts yet) and POS (`/admin/pos`: in-store sales = delivered/POS channel,
    phone sales = confirmed/direct; up to 100 per item; each cart line can be one of the product's Bundle & Save offers (`PosProduct.bundles`, item `bundle: true` → catalog price less the bundle discount, added to `orders.discount` with the typed discount, `order_items.line_total` after it), else the typed price). Next: bKash, accounting, etc.
- **Order panel** (from the user's demo; replaces the glowy orders list and POS): 11 statuses (`ORDER_STATUSES`,
  labels in `ORDER_STATUS_LABELS`; cancelled/returned/fake put stock back). `/admin/orders`: KPIs, status +
  Duplicates + Blocked tabs, filters, confirm, notes with authors, "handled by" from `order_events`, edit/new order
  popup, block list (also refused at checkout), **Trash** ("Move to trash" in the row menu / bulk bar; `OrderTrashService`:
  the order + items, notes, history and coupon use are kept as JSON in `trashed_orders` and the `orders` row is removed, so
  lists and reports never see it; open orders put stock back; `/admin/orders/trash` restores (stock taken again, links to
  removed staff/products dropped) or deletes forever; `GET admin/order-panel/trash`, `POST …/trash/restore|delete`) ("Delete forever" is hidden for now: `SHOW_DELETE_FOREVER` in `trash-panel.tsx`), duplicates = open orders with the same phone/IP within 72 h, invoices
  and slips at `/admin/print` (default slip = the client's 3 × 4 in packing slip, `@page` 3in 4in, one per page, QR of the
  courier consignment ID else the order number from `qrMatrix()` in `@ehans/shared`, no external script). `/admin/orders/incomplete`: storefront drafts saved once a valid phone is typed
  (`incomplete_checkouts`; "recovered" only when staff make the order from it with "Make order" (that popup has no
  Order details box: Confirmed, assigned by the API to the staff member making it); when the
  shopper orders on their own the draft is deleted, `IncompleteService.completedBy`). `/admin/pos` = Manual orders. Backend:
  **Not printed** tab (`PANEL_TABS` `unprinted`, `orders.slip_printed_at`): after a courier booking the courier popup asks
  "Print the slip now?" (slip / invoice / Later); booked Ready/Shipped orders stay in the tab until `/admin/print` is printed
  (`afterprint` → `POST admin/order-panel/printed`); a new booking or removing it clears the flag.
  `OrderPanelService` (`/admin/order-panel/*`), `IncompleteService`, courier booking through `modules/couriers`
  (Steadfast + Pathao merchant APIs; keys in Settings → Couriers, app_settings key `couriers`, loaded at start and
  after each save, falling back to `STEADFAST_*` / `PATHAO_*` env; only real consignments; bulk = Steadfast).
  "Teams" are staff accounts (`orders.assigned_to_id`).
  **Who has an order open** (`OrderPresenceService`, in memory, 30 s TTL): the edit popup and `/admin/orders/<n>`
  send `POST admin/order-panel/orders/:n/viewing` every 10 s (manage access) and show "X has this order open too";
  the list polls `GET admin/order-panel/viewing` and badges the row "X is viewing" (`order-presence.tsx`).
- **Ops screens** (from the same demo; `OpsService`, `/admin/ops/*`, all on the `orders` section): `/admin/shipments`
  (Courier & COD: parcels per courier, payouts = COD − courier fee − 1%, "Mark received" sets `orders.cod_settled_at`),
  `/admin/block-list`, `/admin/fraud-checker` (any number via BD Courier + our orders), `/admin/security` (rules in
  `app_settings` key `security` via `SettingsService`: auto-hold below N% → Follow up, max orders per number per day at
  checkout, duplicate window, auto-check on/off; admin sign-ins in `admin_login_events`), `/admin/team` (from
  `order_events` + notes, last 30 days).
  More `/admin/security` rules (client's final demo pageSecurity):
  - **Advance from risky customers** (`advanceRisky`, `advanceAmount` 0 = delivery charge): `CheckoutService.riskAdvance`
    = numbers whose saved BD Courier success is below the hold %; quote returns `advanceRequired` (once a district is
    chosen), checkout/Buy now hide COD and pay just that online (`advanceOnly`), `place` refuses COD. Off when no online
    gateway is on or the check can't be made (never blocks an order it can't serve).
  - **OTP check on checkout** (`otp`): `CheckoutOtpService` (in memory, hashed codes, 10 min, 5 tries, 60 s resend,
    4/h per phone, 10/h per network), `POST /checkout/otp`, quote `otpRequired` (only when the SMS gateway is ready),
    `place` checks `otpCode`; the number stays confirmed 30 min. SMS kind `otp`, logged with the code hidden.
    **OTP for big orders** (`otpAbove`, default ৳10,000, 0 = off; used while `otp` is off): the code is asked
    when this order's products total (bundle discounts in, coupon and delivery out) plus the number's open
    orders (`OPEN_STATUSES`, subtotal − discount) reach it (`otpByAmount()`, `CheckoutService.openValue`).
    Custom HTML landing forms ask for it too (`ehc:otp` → `sendCheckoutOtp`, `otp` sent with `ehc:order`).
  - **Bangladesh numbers only**: always on (shown as a fixed switch).
  - **Sign-in limits** (`loginMaxAttempts` 5, `loginLockMinutes` 15, `loginIpMax` 30 / 0 = off; bounds
    `LOGIN_LIMIT_BOUNDS`): `LoginLimiter` (auth module, in memory) locks a staff email / customer mobile after N wrong
    passwords within the lock window, and a network after M wrong passwords across accounts; a right password clears
    only the account. Used by `AuthService.login` (and too many wrong two-step codes) and `CustomerAuthService.login`;
    pushed by `SettingsService` via `AuthService.configureLoginLimits`. Customer register keeps its own `LoginThrottle`.
  - **Two-step login for staff** (`twoFactorStaff`): TOTP (`auth/totp.ts`, RFC 6238, Node crypto only) in
    `users.totp_secret` / `totp_enabled_at`. Login returns `{ twoFactor, ticket }` → `POST admin/auth/login/two-step`.
    Setup in My account (`admin/account/two-step/setup|confirm|disable`); owner resets on Staff
    (`POST admin/staff/:id/two-step-reset`). When required, staff without it get `twoFactorSetupNeeded`: the guard
    refuses every route but `@TwoStepSetupRoute()` ones and `adminApi()` redirects to `/admin/two-step`. The rule and
    the store name (authenticator label) are pushed into `AuthService.configureTwoFactor` by `SettingsService`
    (settings depends on auth, not the reverse).
- **Contact form** (contact page; `modules/content`, `MessagesService.receive`): posts to `POST /contact` (5 per 10 min per network)
  through `lib/contact-actions.ts`; each field shows its error under it as the visitor types, Send stays disabled until all
  are valid (`page-enhancer.tsx`). Messages go to the **Inbox** "Contact form" channel (`website`, `InboxService.receiveWebsite`,
  one conversation per phone, "Subject:" / "Email:" lines on top; answered by Call / WhatsApp / Email buttons, no in-app reply)
  and are also emailed (Settings → Email). `/admin/messages` redirects to `/admin/inbox/website`; the old `contact_messages`
  rows were copied in by the `contact_form_inbox` migration and are kept read-only. **Content → FAQs** (`/admin/faqs`, `FaqsService`, public `GET /faqs`): questions
  per tab (`FAQ_CATEGORIES`), reorder, hide; plain-text answers with `{phone}` `{email}` `{delivery_inside}`
  `{delivery_outside}` filled from Store settings. The FAQ page reads them via `lib/content.ts` (tag `catalog`); the
  launch questions were copied in by the `faqs` migration. **Content → Pages** (`/admin/pages`, `PagesService`, public `GET /pages`): ordered
  pages with sanitized HTML; live pages are the sections of `/policies/privacy-policy` (anchors `#<slug>`, the menu and
  footer link to shipping/refund/exchange/privacy/terms) and each stands alone at `/pages/<slug>`. FAQ answers and pages
  share `STORE_PLACEHOLDERS` / `fillStorePlaceholders()` (`{store_name}` `{phone}` `{email}` `{delivery_inside}`
  `{delivery_outside}`); the `pages` migration copied in the launch policy text. **Content → Blog posts / Comments** (`/admin/blog`,
  `/admin/comments`, `BlogService`; public `GET /blog`, `GET /blog/:slug`, `POST /blog/:slug/comments` 3 per 10 min): articles with
  category (`BLOG_CATEGORIES`), summary, cover (`uploads/blog`), sanitized body (each h2 → "In this article"), optional
  "used in this article" product, featured flag, draft/published; comments show once approved (pending count = part of
  the Content badge). Blog bodies use `sanitizeHtml(html, { blog: true })`: also `<img>` from `/uploads/` only (editor "Image"
  button / paste / drop → `POST admin/blog-posts/images`, `uploads/blog`), figure/figcaption, and product cards
  `<div data-product="slug"></div>` (editor "Product" button; the API returns them as `PublicBlogPost.products` via
  `CatalogService.productCardsBySlug`; the storefront draws picture, price and "Order now" in place). Links in articles
  are styled in `ehans-additions.css`. Editor (`rich-text-editor.tsx`): pasting from Google Docs / Word / a web page keeps headings, bold / italic / underline, links, lists, quotes and pictures (`cleanPastedHtml`); pasted pictures are stored with our uploads (data URLs uploaded, https links copied by `POST admin/blog-posts/images/from-url`, `common/remote-image.ts`: https only, private addresses refused at connect time and on redirects, 4 MB, 15 s); photos over 3.5 MB are shrunk in the browser (longest side 2000 px); link box with product suggestions (click a link to edit / remove); click a picture for alt text, caption (figure) or remove; sticky toolbar with undo / redo. The `blog` migration copied in the one complete template article; the template's demo cards are gone. The newsletter form still says "launching soon". **Content → Home banners / Featured collections / Footer** (`/admin/home-content`, `/admin/footer`;
  `HomeContentController`, app_settings keys `home` / `footer` via `SettingsService`; public `GET /store/home-content`,
  `GET /store/footer`): hero slides (1–8, desktop + optional phone image in `uploads/home`), up to 3 grid banners, the
  home grid's collection (any collection, menu or not) and title (`CatalogService.home()`), footer text and its three
  link columns ("Get In Touch" stays Store settings). Replaced images stay in Content → Files. Defaults:
  `DEFAULT_HOME_CONTENT` / `DEFAULT_FOOTER`; the storefront reads them through `lib/content.ts` (tags `store-settings`, `home-content`, `footer`). **Never fake a success
  screen** for an action that wasn't performed.

- **Dashboard + Reports** (client's final demo `ehans-mart-panel-final.html`; `ReportsService`): the dashboard is open to
  every staff member (`GET admin/reports/dashboard` `@AdminOnly()`, every admin lands on `/admin`); the section `analytics`
  (labelled "Reports") gates only the Reports page (`GET admin/reports`; the page sends others to `/admin`):
  `/admin?preset&from&to` (`GET /admin/reports/dashboard`, `DASHBOARD_PRESETS`): sales hero + KPIs vs the same-length
  period before, order flow, daily sales / orders-by-hour line charts (`panel/line-chart.tsx`), low stock, top
  performer + monthly race (credits = order events via `classifyActivity()`, ranked by orders made Ready), top
  products, zones, sources. `/admin/reports?preset&from&to` (`GET /admin/reports`, `SalesReport`, `REPORT_PRESETS`):
  the profit sheet (received → cancelled/fake/not confirmed → confirmed → returned → sold → discount → sales → buying
  cost → profit; delivery charge collected vs paid to couriers; ads and other costs prefilled from Accounts, editable
  on screen only → final profit), products, day by day, team. Dhaka days, custom max 366. Realised profit per order is
  `orderProfit()` (product cost = variant `cost_per_item`, courier = booked fee else delivery fee, 1% COD, returns lose
  1.5× the fee). Never fill anything with sample numbers. Products missing a cost are counted and flagged.
- **Rest of the client's final demo** (same file):
  - **Team activity** (`/admin/team`, `OpsService.teamBoard` / `rankingSheet`, `TEAM_PERIODS` / `RANKING_PERIODS`;
    credits from `order_events` via `classifyActivity()`); printable ranking + CSV at `/admin/print/ranking`.
  - **Profit calculator** (`/admin/accounts/calculator`): per-product what-if using the store's delivery charges.
  - **Delivery offers** (Marketing → Coupons → Delivery tab, `/admin/coupons/delivery`; `modules/coupons`
    `DeliveryOffersService`, `bestDeliveryOffer()`): free / reduced delivery by product, zone or minimum total, with
    dates; checkout quote and order pick the best live offer (`totalsFor(..., delivery)`), `orders.delivery_offer_id`
    records it. POS/manual orders don't apply offers.
  - **Product extras** (migration `product_extras`): draft/hidden status, low-stock alert level, max per order,
    pre-order (sells past zero stock; `reserve` may go negative), FAQs (storefront FAQ tab), focus
    keyword checks, image alt. Products list tabs `PRODUCT_STATUS_FILTERS` (active/draft/hidden/low/out).
  - **Accounts hub** (tabs as the client's Accounts demo, `FinTabs`: Overview `/admin/accounts`, Cash book
    `/accounts/cash-book` (old `/accounts/bank` redirects), Income `/accounts/income`, Expenses `/accounts/expenses`,
    Suppliers, Salary; all entries stay at `/accounts/transactions` (old `?type=` links redirect), Profit & loss at
    `/accounts/profit-loss` linked from Overview; `ledger-view.tsx` serves the three ledger routes): suppliers (see Suppliers below), employees with salary/advances, monthly bills (`SuppliersService`, `PayrollService`). Each money movement
    is also an `account_transactions` row; linked entries can't be deleted from Transactions.
    Screens are being rebuilt to the client's Accounts.html one by one; its CSS is `styles/admin-accounts.css` (scoped
    under `.ehd`, loaded after admin-demo.css). Done: **Overview** (`?month=`, `GET admin/accounts/overview`): total money
    (balances at a past month's end), this month vs the same days of last month by category, monthly budgets and owner
    salary (app_settings `accounts_plan`, `PUT admin/accounts/plan`, `AccountsPlan`; owner salary counts the
    `withdrawal` category), monthly bills (`bills.due_day`) plus last month's staff salary on `plan.salaryDay`.
    **Cash book** (`GET admin/accounts/month?month=` → `AccountsMonth`: entries, opening balance per account,
    last 30 days' balances): day rows with opening / in / out / closing (all money leaves transfers out), per-account
    card with sparkline, search across all months (`transactions?q=`: note, account, category name or amount), CSV,
    print, opening balances, count cash (difference saved as other income/expense). **Income / Expenses**: same month
    data, category chips (budget bar), account cards, add money / expense / transfer pop-ups (`entry-modal.tsx`, also
    on Overview); **Monthly bills** pop-up lives on Expenses (`?bills=1`, `BillsButton`). **Salary**: sal-sum, owner
    card (withdrawals vs `ownerSalary`), Pay everyone, salary sheet and payslips (print via `ac-print.ts`). Hand cash, Bank, bKash and Nagad (৳0) are created the first time a shop with no money accounts
    opens Accounts (`ensureDefaultAccounts`, as the demo starts).
    **Issue 05 rebuild** (migration `accounts_design`, the client's Accounts artifact): **month lock**: past months are
    locked (`isMonthLocked`, plan `unlocked[]`, `PUT admin/accounts/lock`); `AccountsService.assertOpen` refuses adding,
    editing or deleting entries, supplier purchases/payments, salary and bill payments dated in a locked month (409).
    Entries are editable (`PUT admin/accounts/transactions/:id`, not linked ones) with a receipt photo (expenses,
    `POST admin/accounts/photos`, `uploads/accounts`). **Loans**: income `loan` / expense `loan_repay` need a lender
    (`account_transactions.party`), summed per lender (case-insensitive) in `AccountsMonth.loans` (Income → Loans card).
    **Own categories** (`PUT admin/accounts/categories`: plan `customExpenses` → keys `c:<name>`, always P&L;
    `hiddenExpenses`; used ones can't be removed; `expenseCategoryChoices()`). Overview → Year report
    (`GET admin/accounts/year`). Cash book "Manage accounts" adds / removes money accounts. **Salary**: drag to reorder
    (`employees.sort_order`), photos, address, let go (`left_on` / `left_reason`, past employees chips), increments
    (`salary_changes`: the month's salary = the latest change up to its end), bonus / cut / night shift per month
    (`salary_adjustments`, `PUT admin/accounts/employees/:id/adjustments` replaces the month's three), total = salary +
    bonus + night − cut.
    **Suppliers** (demo acSuppliers, migration `supplier_free_items`): photo, phone, WhatsApp, website, address, note and
    the products they supply (`suppliers.product_ids`, pop-up checklist from `GET admin/accounts/suppliers/products` =
    `SupplierProduct`). A purchase is any product names with optional pieces (0 = not given) and a line total
    (`supplier_purchase_items.line_total`), **always paid in full** from one account, for the shop's own records:
    website stock and costs are not changed. A name matching a product (case ignored) links it and adds it to the
    supplier's products. Dues / supplier payments of older purchases still count (Pay button only while due; the
    Android admin app pays them via `POST admin/accounts/suppliers/:id/payments`). Deletes ask with `DelAsk` (demo delAsk).
    Also from the demo: **low-balance warning** (`useBalanceGuard`, `.bal-w`: money out of an account holding less →
    "Save anyway", in the entry, salary, Pay everyone, supplier purchase/payment pop-ups); **owner withdrawal** pop-up
    (expense `withdrawal`: salary / already taken / left box from `loadOwnerTaken`, "Save anyway" when over);
    **lock pop-up** (`LockWarn` / `useLockGuard`: edit / delete / pay buttons of a locked month offer "Unlock <Month>");
    **supplier window** (note about the supplier, tabs Price book / Purchases, `supplierPriceBook()` from purchases by
    `priceBookKey(name)`, price per piece only when pieces were given, own note per product in `suppliers.price_notes`;
    Save = `PUT admin/accounts/suppliers/:id/price-notes` with `notes` + `note`; "Last time: ৳X/piece" under each
    purchase line). No quick-add box and no COD courier picker (the demo shows neither). Overview "This month" counts
    entries / purchases from `byCategory[].count`. bKash / Nagad cards use the demo wordmarks in
    `public/assets/accounts/`. `GET admin/accounts/plan` reads the plan.
  - **Couriers** (`/admin/shipments`, tabs Setup / Parcels): default courier + auto-send on confirm
    (`CourierService.savePreferences`, `OrderCourierService.autoSend`; Steadfast or CarryBee). Couriers: Steadfast,
    Pathao, **CarryBee** (merchant API `developers.carrybee.com` / sandbox `stage-sandbox.carrybee.com`, Client-ID /
    Client-Secret / Client-Context headers; booking finds city/zone from the address via `/api/v2/address-details`,
    weight in grams; no official public docs: built from a working open-source integration). Per courier booking
    defaults (`CourierDefaults`: weight kg for Pathao/CarryBee, rider note used when the order has none) and a
    **status webhook** (`POST /webhooks/couriers/steadfast|pathao|carrybee`, `CourierWebhookService`; secret made on
    the setup popup: Steadfast `Authorization: Bearer`, Pathao `X-PATHAO-Signature` + the 202 handshake header from
    Pathao's own plugin, CarryBee `X-Carrybee-Webhook-Signature`): saves the courier status/fee and moves the order to
    Delivered / Partial / Return via `OrderPanelService.setStatusByCourier` (history: "by Steadfast (webhook)").
  - **Marketing tabs** (demo MK_TABS, `MarketingTabs`): SEO = `/admin/marketing`, Tracking & pixels =
    `/admin/settings/tracking` (`TrackingScreen`), SMS marketing = `/admin/marketing/sms`, SMS gateway =
    `/admin/settings/sms` (`SmsGatewayScreen`, section `settings`; gateways `SMS_GATEWAY_IDS`: BulkSMSBD + Alpha SMS,
    SSL Wireless, Green Web, MiM SMS, REVE, Twilio in `sms/gateways.ts`; one `provider` sends every SMS, secrets kept
    as `••••last4`, `PUT admin/sms/gateways/:id`, `PUT admin/sms/provider`, test per gateway; balance for BulkSMSBD and
    Alpha only), plus
    Facebook history = `/admin/marketing/ads` (KPIs + read-only campaigns, kept at the owner's request).
    **SEO** (`/admin/marketing`; old `/admin/marketing/seo` redirects; app_settings key `seo`, public `GET /store/seo`, tag `seo`): home title /
    description / keywords (`generateMetadata` in `(store)/layout.tsx` and the home page), Google + Bing verification,
    share image, Organization / Product / Breadcrumb JSON-LD switches, 301 redirects applied by `src/proxy.ts` (list
    cached 60 s; files with an extension are skipped in code, not in the matcher). Tracking also takes GTM and
    Microsoft Clarity IDs. **Meta Conversions API** (app_settings key `meta_capi`, token shown as `••••last4`):
    `MetaCapiService.purchase()` sends Purchase server-side (COD when placed, online when paid) with event id = order
    number, matching the pixel. No TikTok Events API; no custom code injection (security).
    **Event delay** ("Send Purchase to Meta", `META_PURCHASE_TRIGGERS` placed / confirmed / delivered, saved in
    `meta_capi.purchaseTrigger`, default placed): `MetaPurchaseEvents` (orders module) sends Purchase through
    `MetaCapiService.sendPurchase` once per order (`orders.meta_purchase_sent_at`, claimed before sending, freed again
    when Meta refuses): at checkout / when paid for "placed", else from `OrderPanelService.notify()` when the status
    reaches `META_PURCHASE_STATUSES`. Delayed + CAPI on → `GET /store/tracking` `metaPurchaseDelayed` and the browser
    pixel skips Meta's Purchase (Google / TikTok unchanged). Event id = `order-<number>` on both sides.
    Orders table: while the Conversions API is on (`PanelOrdersPage.metaPurchase`), each row shows "Sent … / Not sent"
    (`metaPurchaseSentAt`, `meta-purchase-line.tsx`) with "Send now" while not sent (one Purchase per order, a second send is refused) (`POST admin/order-panel/orders/:n/meta-purchase`,
    `MetaPurchaseEvents.sendByHand`: refuses cancelled/returned/fake, logs a `tracking` order event; automatic sends log one
    too, so the row says "· by <staff>" or "· automatic" (`metaPurchaseBy`); `classifyActivity` gives `tracking` no credit).
    The row's status pill opens the **Change order status** pop-up (`panel/status-modal.tsx`): status select plus a
    "Purchase event (Facebook)" box (sent / not sent / not a sale / CAPI off, "Send Purchase now", link to the event delay setting).
  - **Roles & access** (`/admin/staff/roles`, owner only; `staff_roles` table, `users.staff_role_id`,
    `users.access_paused`; `admin/staff-roles`, `PUT admin/staff/:id/role|access`): roles are named section-permission
    sets (`DEFAULT_STAFF_ROLES` created on first open); giving a member a role copies its permissions, editing a role
    updates its members, hand-picked permissions make a member "Custom". Access off = signed out and sign-in refused.
  - **Fraud checker → Integrations** (`/admin/fraud-checker?tab=sources`): main source (`FRAUD_SOURCES`, app_settings
    `bdcourier.source`, `PUT admin/fraud-key/source`): BD Courier, or Steadfast (`/fraud_check/score/{phone}`, its
    merchant keys, small lookup quota) / Pathao (merchant API customer success, undocumented: counts read
    defensively, a rating-only answer is refused, `fraud/courier-sources.ts`). RedX and "Other fraud API" have no API. **On/off switch** (both tabs, settings manage; `bdcourier.on`, `PUT admin/fraud-key/on`, `FraudService.setOn`): off = `enabled` false and `check()` refuses, so no lookups on the orders list ("Fraud check off"), order page, Fraud checker page, auto-check or the risky-customer advance; saved results stay.
  - **Invoice note** (Settings → Store settings, `PanelSettings.invoiceNote`): printed at the bottom of invoices.
- **Old website customers** (Customers page box, section `customers`; `LegacyCustomersService`, `legacy_customers`,
  `GET/POST/DELETE admin/legacy-customers`): the old WooCommerce site's users / orders / customers CSV is read in the
  browser (`legacyCustomersFromCsv()` in `@ehans/shared`: phone column, Bangla digits and +88 cleaned by
  `normalizeBdMobile()`, staff roles skipped, one row = one order unless an Orders column or Order ID says otherwise) and
  only phone + order count + newest date are sent in batches of `LEGACY_IMPORT_CHUNK`; re-importing sets the counts
  again. The orders table shows "N orders" (this one included; nothing on a first order) (`PanelOrderRow.history`, `customerBadge()`): orders of
  the number placed before this one here (not cancelled / fake) + its old-site count; the order popup's hint adds
  `CustomerHint.oldSite`.
- **Coupons** (Marketing → Coupons, section `marketing`; `modules/coupons`, `/admin/coupons`): percent (optional taka
  cap), fixed taka or free delivery; minimum products total, total and per-phone limits, start/end dates (Dhaka time),
  on/off. The shopper types the code in the cart checkout, the Buy now popup or a landing page (built-in and custom HTML forms); `POST /checkout/quote` returns `coupon` /
  `couponError` and the order re-checks it under a row lock (`CouponsService.apply`). Applied after bundle discounts;
  `orders.discount` = bundle + coupon, `orders.coupon_code` keeps the code. Each use is a `coupon_redemptions` row,
  released while the order is cancelled/returned/fake (follows the stock in `OrderPanelService.transition`/`update`).
  Used coupons can't be deleted, only switched off.
- **Settings → Store settings** (`/admin/settings`, section `settings`; `SettingsService.store()`, app_settings key
  `store`; public `GET /store/settings`): name, phone, WhatsApp, email, address, online ordering live/paused (checkout
  refuses orders when paused), delivery charges per zone, dashboard AOV target, and the product page's Buy it now:
  `buyNowButton` (show it) and `quickBuy` (on = the Buy now popup, off = add to cart + `/checkout`; landing pages
  always use the popup). With `quickBuy` on, the cart drawer's Checkout opens the same popup for the whole cart
  (`mode: 'cart'`, cart emptied after the order; carts with old non-UUID lines still go to `/checkout`). The popup is
  `components/store/checkout/quick-checkout.tsx` in the landing checkout design (`.qx` rules in `ehans-additions.css`,
  copied from `landing.css`): details, district list, COD / Send Money / online gateways, coupon, recommended product
  (the order bump, now also on landing pages: the built-in landing page shows it when it has no hand-picked add-on).
- **Settings → Staff & permissions** (`/admin/staff`, owner only: `@OwnerOnly()`, `StaffService`): add staff by **invite**
  (name + email + per-section view/manage; `users.invite_token_hash` / `invite_expires_at`, `STAFF_INVITE_HOURS` 48): the
  account gets a random password and an email (Settings → Email, `EmailService.staffInvite`, registered into StaffService via
  `setInviteMailer` because settings → auth) with a one-time link `/admin/invite/<token>` (public `GET/POST admin/auth/invite`,
  first `CORS_ORIGINS` entry as host); not emailed = the owner gets the link to copy; "Resend invite" on the list
  (`POST admin/staff/:id/invite`); setting a password on edit ends the invite; edit, reset password (signs them out), sign out everywhere, remove. **My account**
  (`/admin/account`, any admin): own name/email, password change (needs the current one; other devices signed out).
  Profile photo (`POST/DELETE admin/account/avatar`, `users.avatar`, files in `uploads/avatars`, 2 MB); without one every
  admin avatar is the demo cartoon face drawn from the name (`components/admin/cartoon-face.tsx`, no beard/hijab guessed).
  Admin passwords: `ADMIN_PASSWORD_MIN` (10).
- **Settings → Branding** (`/admin/settings/branding`, `BrandingService`): logo (header, footer, admin sign-in; SVG allowed:
  `checkSvg()` in `uploads/svg-file.ts` refuses scripts/handlers/external refs, `.svg` served with a sandbox CSP) and
  browser-tab icon (square, ≤ 512 KB), saved as `logo`/`favicon` in the store settings, files in `uploads/branding`. Emails can't show SVG/WebP: on upload the browser draws a PNG copy (`emailLogo`, 600 px wide); `emailLogo()` in `email-layout.ts` uses that copy, else a PNG/JPG logo, else the bundled `DEFAULT_EMAIL_LOGO`.
  Pages link the icon as `/brand/icon`, which redirects to the current file (no favicon in `app/`). Colours stay the
  theme's.
- **Settings → SMS** (`/admin/settings/sms`, section `settings`; `modules/sms`, `SmsService`): BulkSMSBD (`bulksmsbd.ts`:
  POST `https://bulksmsbd.net/api/smsapi`, `response_code` 202 = accepted; balance `getBalanceApi`). API key + sender ID are
  saved in app_settings key `sms` (the key is never sent back, only `••••last4`). Order SMS per event (`SMS_EVENTS`: placed
  = storefront checkout, confirmed / shipped / delivered / cancelled = `OrderPanelService.notify()` after the status change
  is saved, courier booking = shipped), each on/off with editable text (`{name}` `{order}` `{total}` `{courier}` `{tracking}`
  `{store_name}` `{phone}`). Sent in the background (`void sms.orderEvent(...)`), never blocks or fails the order. Manual SMS
  from the order page and the orders list menu (section `orders`). Every attempt is a `sms_messages` row (ok / error).
- **Settings → Email** (`/admin/settings/email`, section `settings`; `modules/email`, `EmailService`): the store's own
  mailbox over SMTP (`smtp-client.ts`, Node net/tls only: SSL/TLS 465 or STARTTLS 587, certificates verified, never
  signs in unencrypted, AUTH PLAIN else LOGIN, plain-text UTF-8). Saved in app_settings key `email` (password only as
  `••••last4`); up to `EMAIL_MAX_RECIPIENTS` recipients; "Send test email". Every new contact page message is emailed
  to them (`MessagesService.receive` → `void email.contactMessage(...)`, Reply-To = the visitor's email), in the
  background: a failed send never fails the form (the message is always in Content → Messages); the last result
  shows on the screen until the settings change.
- **Settings → Payments** (`/admin/settings/payments`, section `settings`; `modules/payments`: `BkashService` +
  `bkash-client.ts`, bKash Tokenized Checkout v1.2.0-beta, glowy's `Bkash` port): username/password/app key/secret,
  sandbox/live, on/off, Test (token grant only). Saved in app_settings key `payments` (secrets never sent back, only
  `••••last4`, like SMS). Public `GET /store/payments` → checkout and Buy now offer "Pay with bKash" next to COD. The order
  is created first (`payment_method` bkash, `payment_status` pending, stock reserved, no "placed" SMS yet), the API returns
  `redirectUrl`; bKash returns to the storefront route `/payments/bkash/callback` (return URL must be that path on a
  CORS origin, `allowedReturnUrl`), which POSTs `/payments/bkash/callback` (`OrderPaymentsService`, orders module):
  claim pending→processing, execute (query on failure); paid only when Completed **and** amount = the amount asked
  (`orders.online_amount`: the checkout's payment plan 50 / 75 / 100 %, `advanceFor()`, Buy now = 100 %) → `advance` = it,
  the rest is cash on delivery (courier COD = total − advance), refunds return `advance`,
  TrxID/account saved, placed SMS. Cancelled/failed → `OrderPanelService.cancelUnpaid` (stock + coupon back). A 5-min sweep
  settles payments unfinished after 30 min.
  **Nagad + SSLCommerz** (`GatewaysService`, app_settings keys `payments_nagad` / `payments_sslcommerz`, `nagad-client.ts`
  RSA sign + encrypt v-0.2.0, `sslcommerz-client.ts` v4 + validation API): same order flow and plans; return routes
  `/payments/nagad/callback` (GET) and `/payments/sslcommerz/callback` (POST form, `?result=`), verified server-to-server;
  `ONLINE_METHODS` / `ONLINE_METHOD_LABELS`; refunds from the order page are bKash only. Order page "Online payment" box: Check with bKash, full Refund (section `orders`).
- **Accounts** (`/admin/accounts`, section `accounts`; `modules/accounts`, `AccountsService`): money accounts (cash,
  mobile banking, bank; balance = opening + entries), income / expense / transfer entries on a Dhaka calendar day
  (`occurred_on` DATE), categories in `@ehans/shared` `accounts.types.ts` with a `pl` flag (stock purchases, owner
  withdrawals, COD payouts and investment are not profit). Profit & loss (`ReportsService.profitAndLoss`,
  `/admin/accounts/profit-loss`) = realised order profit − P&L expenses + other income; Reports' Daily P&L and the
  dashboard's ad spend read `AccountsService.dailyMoney`. Accounts with entries can't be deleted, only switched off.
- **Marketing** (`/admin/marketing`, section `marketing`; `modules/marketing`, demo pageMarketing): KPIs (ads from Accounts, orders
  from ad sources), a read-only Facebook campaign history from `ad_campaigns` (no adding, editing or pausing in the admin; Meta Ads is not connected; orders counted from the linked landing page) and
  `sms_campaigns` really sent through BulkSMSBD in the background (one at a time, confirmed count, blocked numbers skipped).
- **Meta catalog feed** (`/feeds/meta-catalog.csv`, route handler; data from public `GET /catalog/feed` =
  `CatalogService.feed()`, CSV by `metaCatalogCsv()` in `@ehans/shared` `catalog-feed.types.ts`): every active product
  with a picture, `id` = product id (= the pixel's `content_ids`), price / sale_price from compare-at, links on
  `NEXT_PUBLIC_SITE_URL`, brand falls back to the store name. Meta Commerce Manager reads it by URL on a schedule;
  the route answers 503 (never an empty file) when the API fails.
- **Settings → Pixels & tracking** (`/admin/settings/tracking`, section `marketing`; app_settings key `tracking`,
  public `GET /store/tracking`): Meta Pixel, Google tag (G-/AW-) and TikTok pixel IDs (format-checked again before they
  go into a script). The storefront loads only the configured ones (`components/store/tracking`). The Meta base snippet is also an inline `<script>` in the server HTML (with `window.__ehansPixels` and a preconnect), so it starts while the page loads (≈1.5 s on slow 4G instead of 6–8 s after hydration); the afterInteractive copy stays for client-side layout changes, `window.__ehansMeta` makes it run once and sends events via
  `lib/tracking.ts`: PageView, ViewContent (product page), AddToCart, InitiateCheckout (first quote in checkout / Buy
  now), Purchase (confirmation page, once per order, event id = order number; TikTok `PlaceAnOrder`).
- **Products & stock** (demo pageProducts): the list's search follows as you type (`SearchBox instant`); **Duplicate** (row icon and the edit page, `POST admin/products/:id/duplicate`, `ProductFormService.duplicate`) makes "<name> (copy)" as a Draft with stock 0, its own URL/SKU and the same photos (same files), options, variants, bundles, collections, cross-sells, offers, FAQs and videos (no reviews/orders/sold count). Products list shows buy price (`cost_per_item` of the cheapest variant), margin,
  sold and stock with −1/+10/+50 (`PATCH /admin/inventory/:kind/:id`, mode `add`/`remove`/`set`; add/remove are atomic
  in the database and remove never goes below zero). Stock levels, Categories and Reviews use the demo list style.
- **Content → Files** (`/admin/media`, section `content`; Shopify-style media library): `media_files` (uploads module,
  `UploadsService` records every upload except staff photos; `MediaService` syncs files already on disk at start). Upload
  (images 4 MB → `uploads/library`, videos 40 MB → `uploads/product-videos`), search, type / used / not used filters,
  rename + alt text, copy link, "Used in", delete only files nothing uses. Modules report where they use files with
  `MediaService.registerUsage()` (`CatalogMediaUsage`, `ContentMediaUsage`, `LandingMediaUsage`, `SettingsMediaUsage`,
  including `/uploads/…` inside HTML); a source that can't answer blocks deleting. Files a product, banner, post, page
  or logo stops using **stay in Files** (no automatic deletes, except a failed save's new files and staff photos).
  Laid out like Shopify's Files (`media-library.tsx`): tabs All / Images / Videos / Not used, search as you type, filter
  pills (file type, size `MEDIA_SIZE_FILTERS`, used in), sort menu (`MEDIA_SORTS`), list / grid view, drop zone, bulk
  "Delete files", file window (alt text, name, details, references, ← / →, Copy link, Download, **Replace**). Replace
  (`POST admin/media/:id/replace`) saves a new file (old links are cached for a year) and every module's
  `registerUsage(…, replace)` points its uses at it (rolled back if one fails); name and alt are kept.
  Product form: the "Add media" / "Add video" tile opens Shopify's "Select file" window (files dropped on the tile still
  upload with the product) (`media-picker.tsx`, search, sort, "Add files" uploads
  through `POST admin/products/media` and selects them) for images (`libraryImages`) and videos (`GET admin/products/media`,
  products access).
- **Push notifications** (admin app, Firebase Cloud Messaging HTTP v1; `modules/push`, `PushService`, `fcm-client.ts`:
  service-account JWT signed with Node crypto, no Firebase SDK on the server): Settings → Push notifications
  (`/admin/settings/push`, section `settings`; app_settings key `push` = the service account JSON, private key never sent
  back; `GET/PUT/DELETE admin/push/settings`). Phones register with `POST admin/push/tokens` (any admin, `admin_push_tokens`,
  newest `PUSH_MAX_DEVICES` per admin, dead tokens deleted on send), `POST admin/push/tokens/remove` on sign-out,
  `POST admin/push/test`. Sent in the background (never fails the action) to the owner + staff with the section, not
  paused, not pending invite: new order (checkout, `orders`), Send Money to check (`payment`), online payment completed,
  inbox message (`orders`), review (`products`), blog comment (`content`). Data-only messages (`kind`, `title`, `body`,
  `href`, `order`, `image`, `tag`); the Kotlin admin app (`C:\Users\hrido\AndroidStudioProjects\EhansAdmin`,
  `AdminPushService`) draws them per channel and opens the order / chat on tap. The app reads `app/google-services.json`
  (git-ignored) in Gradle without the google-services plugin; without it the app runs with no push.
- **Notification bell** (admin top bar, `NotificationBell`): `GET /admin/navigation` returns the sidebar counts plus a feed
  (pending orders, unread contact messages, pending reviews and blog comments, by permission). The shell re-reads it
  every 15 s through the `pollNavigation()` server action (paused while the tab is hidden) and rebuilds the menu from
  the live counts; "read up to" is kept per admin in localStorage. New items pop up briefly.
- **Inbox** (`/admin/inbox`, section `orders`; `modules/inbox`, `InboxService`, `meta-graph.ts`): Messenger, Instagram,
  WhatsApp and the website contact form in one place. Meta's webhook `GET/POST /webhooks/meta` (verify token; every POST must carry
  `X-Hub-Signature-256` made with the app secret, checked on the raw body: `rawBody: true` in `main.ts`) fills
  `inbox_conversations` / `inbox_messages` (deduplicated by the channel's message id; echoes of replies made in Meta's
  own inbox are saved as "Meta inbox"). Replies go out through the Graph API v21.0 only within 24 h of the customer's
  last message. Settings → Inbox (section `settings`, app_settings key `inbox`): app secret, Page ID + token,
  Instagram account ID, WhatsApp phone number ID + token, per-channel on/off; the screen polls every 5 s; unread
  conversations = the Inbox badge and bell entries.
- **Product reviews** (Shopify style, `components/store/product/product-reviews.tsx`, `.ehans-rv-*` styles; replaces the
  template's Product/Category review tabs): average + 5→1 breakdown, sort (`REVIEW_SORTS`), 5 per page with "Show more"
  (`lib/review-actions.ts`), and a step popup (rate → review + optional title → name + optional email → thank you).
  Public `GET/POST /catalog/products/:slug/reviews` (`ReviewsService`, 3 per 10 min per network, `reviews.title` /
  `ip_address`); new reviews are pending until approved in Products → Reviews (which keeps the product's rating). No photos.
- **Product page = client storefront demo** (layout, sizes and fonts measured on the demo's `.pdp`; overrides scoped to
  `.product-section` at the end of `ehans-additions.css`: 1.1fr/.9fr grid, 64 px thumbs + round arrows, no ratings row
  or Returns/Care accordions, "N people viewing this now", Add to cart / Buy it now (the theme's look, Figtree 15 px, 48 px tall; Buy it now shakes now and then
  as on ehans.qualixe.com and opens the Buy now popup) full width, bundle cards in Figtree (owner's choice), Call +
  WhatsApp side by side, Description/FAQ card with `.fq` questions and the videos inside; sticky bar = the demo's
  `.sticky-bar` as `.ehans-sb`: photo, name, variant · bundle, price, Add to cart, no quantity box): Bundle & Save shows the panel demo's bundle cards (`.ehans-bundles`);
  tabs are Description + FAQ (no Specification; FAQ header switch `products.faq_source`, `PRODUCT_FAQ_SOURCES`: "Custom" = the product's own questions,
  "Default" = Content → FAQs Products topic via `defaultProductFaqs()` + "More questions"; the `product_faq_defaults`
  migration put the demo's six Bangla PDP_FAQ questions first in that topic; the old YouTube "video link" field is gone); options are buttons (`.ehans-pdp-opts`), no dropdown, or per option (product form "Show on the product page as",
  `product_options.display` `PRODUCT_OPTION_DISPLAYS`) colour swatches (`swatches`: value → "#rrggbb") or the image of a
  variant with that value; "Buy it with" / upsell lists are not shown (the thank-you offer still
  falls back to them after the checkout offer); uploaded videos (`products.videos`, max 2, MP4/WebM ≤ 40 MB via
  `POST admin/products/videos`, files in `uploads/product-videos`) show as "ভিডিওতে দেখুন" cards under the tabs.
  Videos are `{ src, poster }` (older plain paths read as no cover); the form's video grid (`product-videos.tsx`, like
  the image grid) gives each new video a cover from a random frame (browser canvas), with "Random frame" / "Upload
  cover" (`POST admin/products/video-posters`, `uploads/product-video-posters`); no cover = a product photo.
  **Bundles** are fixed-price (`product_bundles.price` / `compare_at_price` / `cost` / `per_piece_text` / `image`, product form
  "Bundle offers"); `bundleTotal()` in `@ehans/shared` prices them everywhere: always the set price, also when it is above
  its pieces one by one (`bundleSurcharge()`, added to the line subtotal, never a negative discount; else `bundleDiscount()`);
  older bundles without a price stay "N% off".
  Order lines keep the name of the offer they were priced at (`order_items.bundle_title`, `CheckoutLine.bundleTitle`,
  `bundleTitleOf()`: the tier's title, "… × 2" for two packs, null when the pieces aren't whole packs); shown next to the
  variant on the thank-you page, account orders, invoices, slips, the orders list and order page. Staff edits keep it
  on the same product/variant line even when the pieces or price change (`keptTitle` in `OrderPanelService.update`);
  orders placed before it were filled by the `order_item_bundle_title_backfill` migration (same tier rule).
- Admin forms submit with `onSubmit={submitKeepingValues(formAction)}` (`lib/admin/submit-keeping-values.ts`): React 19
  otherwise empties the form after the action even when the save failed. `adminApi()` awaits `connection()` itself.
- Don't run `pnpm build` while `pnpm dev` is running: both write `apps/frontend/.next` and the dev server then
  reloads pages in a loop (stop dev, build, delete `.next` if it loops, restart dev).
- `getStoreSettings()` / `getTrackingSettings()` are short-lived caches: call them after `await connection()` (or
  through `<WithStoreSettings>`), never during a prerender, or the dev server loops on "Date.now() while prerendering".
- **Landing pages** (`/admin/landing-pages`, section `marketing`; the editor is its own page, `/admin/landing-pages/new` and `/admin/landing-pages/<id>` (`landing-editor.tsx`): only product, status and the HTML (title from its `<title>`, link from the product slug, Bundle & Save on, catalog prices; other saved fields are kept); `modules/landing`, `LandingService`; public
  `GET /landing/:slug`, storefront `/lp/<slug>`): one product per page with headline, subheadline, optional hero image
  (`uploads/landing`), highlights, sanitized body HTML (`common/html-sanitizer.ts`, shared with products), FAQs, order
  button text. The built-in page (`landing-template.tsx`) is the client's landing design (Anti-Lost Belt file):
  `styles/landing.css` = that file's CSS scoped under `.lpd` (keyframes `lpd-*`, self-hosted Figtree/Hind Siliguri;
  extras for countdown/video/reviews/options at the end); hero packages and order-card packs = bundles, else
  variants; highlights = hero chips + feature cards; COD + bKash/Nagad Send Money; upsell = the order bump.
  **Bundle & Save switch** (`landing_pages.show_bundles`): on = the product's own bundle offers (bundle
  prices, the template's quantity choices; the offer price is not used, `LandingService.offer` returns no price), off =
  the one offer price (bundles hidden). **Package text and picture** come from the product's Bundle offers: switch `landing_pages.show_pack_text` (editor "Show each bundle's text under its package") shows the bundle's `perPieceText` (nothing when empty; no automatic per-piece price, except older % bundles); `product_bundles.image` (product form "Package picture": a product photo or a file from Files) is the package card's picture, else the variant's / product photos in turn. `landing_pages.pack_notes` is no longer used (drop later). The editor shows the bundles in the phone preview and the delivery offers that
  target the page. The page reuses the product's gallery/offer box and Buy now popup (`ProductProvider landingPageId`);
  checkout tags orders `source = "Landing page"` + `orders.landing_page_id` (only for a live page,
  `LandingService.liveId`). Per-page order counts: `GET /admin/landing-stats` (orders module). **Custom HTML** (`landing_pages.custom_html`, editor
  toggle "Use my own HTML page"): the admin's whole page, stored raw and shown at `/lp/<slug>` in a full-window
  sandboxed iframe (`landing-html.tsx`; no allow-same-origin, so its scripts can't reach the shop); the first
  `[checkout]` (`LANDING_CHECKOUT_SHORTCODE`, required) becomes a vanilla-JS order form (`checkout-embed.ts`: the landing design's whole checkout section, address area suggestions via `ehc:areas`, its CSS scoped under `.ehc`, cash on delivery + bKash/Nagad Send Money; add-on box = the page's hand-picked upsell, else the order bump, fetched
  server-side by `/lp/[slug]` before the frame is built and quoted/placed with `addBump`)
  that asks the parent by postMessage for quotes, district guesses, drafts and to place the order; the parent
  allows only the page's product, variants, bundle sizes and upsell. `EhansCheckout.selectPack(n)` /
  `selectVariant()` / `scrollTo()` for the page's own buttons; colours from the page's `--brand`.
- **Next (agreed order):** Growth (delayed purchase events, content, …). Finance needs "cost per item" on
  products for real profit (missing costs are counted and flagged).

## Hard rules

1. **Modular monolith, not microservices.** Don't add message brokers, service meshes, extra
   deployable services, or inter-service HTTP calls. Features are NestJS modules in `apps/backend/src/modules`.
2. **Frontend and backend stay independent.** Never import backend code into the frontend or vice
   versa. Share only through `packages/shared` (no Nest, Next, Prisma or Node-only APIs there).
3. **Build only what is asked, in the agreed order** (see Current scope). Don't start new business
   modules (orders, payments, admin screens) without the user asking.
4. **Never run `prisma migrate dev`, `migrate reset` or `db push` against production.** Production uses
   `prisma migrate deploy` only (`infrastructure/scripts/migrate.sh`). Never edit an applied migration.
5. **No secrets in Git, images or build args.** Only `.env.example` files are committed, with placeholders.
   `NEXT_PUBLIC_*` values are public by definition.
6. **Don't invent** production domains, IPs, credentials or API keys. Use `example.com` placeholders.
7. **No destructive or live-server actions.** Don't deploy, SSH, drop databases, delete volumes, or
   force-push.
8. **Avoid unnecessary dependencies.** Prefer Node built-ins and first-party Nest/Next features. Pin exact
   versions. Don't bypass pnpm's `minimumReleaseAge`. New install scripts must be added to
   `allowBuilds` in `pnpm-workspace.yaml` deliberately.
9. **Ask before changing the stack** (framework, ORM, database, package manager, deployment model).

## Versions and their gotchas

- **TypeScript 6.0**, not 7. TS 7's native compiler isn't supported by typescript-eslint, ts tooling or the Nest CLI yet.
- **NestJS 12 is ESM-only.** Relative imports end in `.js` (`import { X } from './x.js'`). There is no
  `__dirname` (use `import.meta.dirname`). Tests use Vitest (`vi.fn()`, not `jest.fn()`).
- **Prisma 7:** client is generated into `apps/backend/src/generated/prisma` (git-ignored). Import from
  `../generated/prisma/client.js`. The driver adapter is `@prisma/adapter-pg`. The CLI reads `prisma.config.ts`
  and does not auto-load `.env`.
- **Next.js 16 differs from older versions.** Before writing frontend code, read the relevant guide in
  `apps/frontend/node_modules/next/dist/docs/`. Cache Components are enabled: reading runtime env or
  uncached data requires `await connection()` (or another request-time API) inside a `<Suspense>` boundary.
- `NEXT_PUBLIC_*` values are inlined at **build** time and must be referenced literally (`process.env.NEXT_PUBLIC_X`).

## Commands (repository root)

```bash
pnpm install
pnpm db:up                      # local Postgres (127.0.0.1:5432)
pnpm dev                        # shared watch + backend :4000 + frontend :3000
pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build   # full verification
pnpm db:migrate --name <name>   # new migration (dev only)
pnpm db:seed                    # load the ehans-mart demo catalog (dev only)
pnpm format
```

Run the full verification line before saying a change is done.

## Backend conventions

- Feature layout: `src/modules/<feature>/{<feature>.module.ts, .controller.ts, .service.ts, dto/, *.spec.ts}`.
  Register the module in `app.module.ts`.
- Controllers: routing, DTOs, Swagger decorators only. Services: business logic and Prisma access.
- Modules interact only through **exported services**, never by querying another module's tables.
- Every request body, query and param uses a **class-validator DTO**. The global `ValidationPipe` uses
  `whitelist` and `forbidNonWhitelisted`. Annotate DTOs with `@ApiProperty` for Swagger.
- Throw Nest `HttpException`s (`NotFoundException`, …). `AllExceptionsFilter` formats every error as
  `ApiErrorResponse` (from `@ehans/shared`). Never return raw errors or stack traces.
- Log with `new Logger(Context)` and structured params: `this.logger.log('order created', { orderId })`.
  Never log secrets, tokens, passwords or full card data. Never use `console.*` (lint error).
- New env var: add it to `src/config/env.schema.ts`, both `.env.example` files, and `docs/deployment.md`.
  Read config via `ConfigService<Env, true>`, never `process.env` in feature code.
- Money is integer **taka** (BDT, whole units, same as glowy). Never floats. Multi-step writes use `prisma.$transaction`.
- Tests: unit tests beside the code (`*.spec.ts`), HTTP tests in `test/*.e2e-spec.ts` using `configureApp()`.

## Frontend conventions

- Server Components by default. Add `'use client'` only for interactivity.
- Call the API through `src/lib/api-client.ts` (`apiFetch`), which picks the internal URL on the server
  and the public URL in the browser.
- Env access goes through `src/lib/env.ts` (zod-validated). Don't read `process.env` ad hoc.
- Path alias: `@/*` → `src/*`.

### Storefront (`src/app/(store)`, `src/components/store`) — exact template design

- Markup must match the live ehansmart.com theme (same owner), else `design/ehans-mart/*.html`, **class for
  class**; styling comes only from `src/styles/store/*.css` (verbatim copies of the live theme's CSS where it ships
  the file, otherwise the template's; `live-theme.css` holds the extra live rules; loaded in a fixed order by
  `index.css`). Don't add Tailwind or new CSS to store components; don't edit/format the copied CSS.
  The one exception is `ehans-additions.css` (loaded last): small rules for ehans-only features the theme
  lacks (e.g. the cross-sell variant picker). Keep it minimal and theme-consistent.
  If a design change is needed, change it in the template CSS and re-copy (only `../fonts/` URLs are rewritten).
- Template behaviours (`design/ehans-mart/assets/js/script.js`) are re-implemented in React; keep the
  same classes/states (`active`, `loading`, `added`, `show`, body `active`) the CSS expects.
- Sliders: `components/store/slider.tsx` (vanilla Swiper 11.1.4, the template's version, with the
  template's options). `patches/swiper@11.1.4.patch` hardens its `extend()` against GHSA-hmx5-qpq5-p643
  (`pnpm audit` still lists it by version; the Dockerfiles copy `patches/` before installing). Media lives in `public/assets/**` with the template's paths.
- Data comes from the catalog API (`src/lib/catalog.ts`, `'use cache'` functions). Anything reading
  runtime data, `params`/`searchParams` or `usePathname()` must sit inside `<Suspense>` (Cache Components).
- The browser cart is `components/store/providers/cart-store.ts` (localStorage key `ehans-mart-cart`). A bundle is one
  line per pack (`pack` = pieces, `packTitle`, `price` = the pack's price, `qty` = packs, shown "Buy 3 · 3 pcs");
  checkout sends `piecesOf()` = packs × pieces, so stock and the order still count pieces.
- Store name, contact details and delivery charges come from Settings → Store settings: server components use
  `getStoreSettings()` / `<WithStoreSettings render>` (`src/lib/store-settings.tsx`, tag `store-settings`), client
  components `useStoreSettings()` (`components/store/providers/store-settings.tsx`). Never hard-code them.
  Menus, search words and category groups: **Content → Menu** (`/admin/menu`, app_settings key `menu`, `GET /store/menu`,
  `GET/PUT admin/store-menu`, defaults `DEFAULT_STORE_MENU`, limits `MENU_LIMITS`): header links, "All Categories" groups
  (also the phone menu; pictures in `uploads/home`), search box hints, popular searches and "shop by category". The
  storefront reads it with `getStoreMenu()` (`lib/content.ts`, tag `store-menu`, `WithStoreMenu` in `store-chrome.tsx`).
- The store header is the client's demo header (`layout/header.tsx` + `header-search` / `header-categories`, `dh-`
  classes in `ehans-additions.css`, fixed at the top), not the live theme's; nav links `HEADER_NAV_LINKS`.
  Also from that demo: the floating cart tab (`layout/side-cart.tsx`, `.ehans-side-cart`; the add-to-cart bubble lands
  on it), the cards' "View cart" button with the pieces of that product in the cart, and the round WhatsApp button
  (`layout/whatsapp-float.tsx`, `.wa-float`, Store settings WhatsApp; moves up while the product sticky bar shows).
- Listings filter by collection **membership** (`product_categories`); `sort=manual` = the collection's own order.
- Product cards show `ProductCard.cardPrice` / `cardCompareAtPrice` when sent (display only, `toProductCard`): the first
  Bundle & Save offer when it is more than one piece or priced other than one piece (`bundleDisplay`, as the product
  page), else the first in-stock variant when its price differs from `price`; `price` itself is unchanged.
- `<img>` is used on purpose in store components (template markup); the lint rule is disabled there.

### Admin (`/admin`): Tailwind 4 port of glowy's admin

- Styles: `src/styles/admin.tailwind.css`, a port of glowy's `resources/css/admin.css` (ink/fg theme, light by
  default, `html.dark`, `html.sidebar-collapsed`, `.admin-card`/`.admin-btn-*`/`.admin-table`, `.auth-*`).
  Ehans accent `#ff5554` in the `blue-*` slot and Figtree instead of Jost; everything else stays glowy's.
  Only `*.tailwind.css` files go through the Tailwind loader. Not shadcn: port glowy's markup and classes.
- Screens: port `resources/views/admin/**` class for class into `src/app/admin/(panel)/**`; shared pieces
  live in `src/components/admin` (icons, stat card, charts, shell) and `src/lib/admin` (menu, format).
- Auth: the API issues an opaque session token (only its hash is stored in `sessions`); the sign-in server
  action keeps it in the httpOnly cookie `ehans_admin` (path `/admin`). Admin data is fetched **server-side
  only** with `adminApi()` (`src/lib/admin/session.ts`), never from the browser. Mutations are server
  actions that call `adminApi()` again (it re-checks the session).
- Permissions are glowy's: owner = everything; staff = `{ section: 'view' | 'manage' }` (`AdminSection` in
  `@ehans/shared`). Backend routes use `@AdminOnly('<section>')` (GET needs view, writes need manage);
  the menu hides what the admin can't open (`visibleMenu`). View-only staff see read-only screens.
- Image uploads: the API stores them in `UPLOADS_DIR` (dev: `apps/backend/storage/uploads`, prod: the
  `uploads` volume) as `/uploads/<folder>/<random>.<ext>`, served by the API at `/api/v1/uploads/*`
  and proxied by the frontend route `app/uploads/[...path]`. Product descriptions are sanitized by the
  API (`html-sanitizer.ts`, glowy's allowlist).
- Every admin section folder has a `loading.tsx` (re-exporting the panel one): Cache Components needs
  a Suspense boundary around each page's data reads.
- The owner account: `pnpm db:seed` with `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` (dev), or
  `node dist/database/create-admin.js` (production, see docs/deployment.md).

## Database conventions

See `docs/database-design.md`: snake_case table and column mapping, UUIDv7 ids, `timestamptz`,
integer money, explicit relations and indexes, expand → migrate → contract for breaking changes.

## Infrastructure

- `docker-compose.yml` is **production**. `docker-compose.dev.yml` is local Postgres only.
- **Deploys** (automatic: every push to `main` runs lint, typecheck and tests, then deploys; also Actions → "CI and
  deploy" → Run workflow): `.github/workflows/deploy.yml` runs lint, typecheck and tests, then
  SSHes to the VPS (`deploy` user, key limited to `/usr/local/bin/ehans-deploy` = `infrastructure/scripts/ci-deploy.sh`)
  which fast-forwards `/opt/ehans` and runs `deploy.sh` (builds on the VPS). Run the full verification before pushing.
  Live at `https://ehansmart.com` (API `https://api.ehansmart.com`, `www` redirects; DNS at Cloudflare, records
  "DNS only" because Nginx takes the client IP from the connection). Since 2026-12-26; `ehans.io` / `api.ehans.io`
  still serve the same app (the mobile apps call `api.ehans.io`; keep it). Any other
  host name or the bare IP is refused by a catch-all Nginx server (`00-default.conf`).
- App ports bind to `127.0.0.1`. PostgreSQL publishes no port and sits on an `internal` network. Keep it that way.
- Containers run as non-root with `no-new-privileges` and `cap_drop: ALL`. The backend has a read-only root FS.
- Shell scripts use `set -Eeuo pipefail`, never `source .env`, and must pass shellcheck.
