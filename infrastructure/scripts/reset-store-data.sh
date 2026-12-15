#!/usr/bin/env bash
# Wipes the shop's activity data and keeps the catalog, content, settings and staff (DESTRUCTIVE).
#
# Usage (on the server, from the repo root):
#   ./infrastructure/scripts/reset-store-data.sh
#
# Takes a backup first (backup-db.sh), asks you to type the database name, then runs everything in
# ONE transaction: if any step fails, nothing is deleted.
#
# Wiped: orders (items, notes, history, trash), incomplete checkouts, coupon uses, admin login
#        history, fraud checks, block list, customer accounts and all sign-in sessions (staff sign
#        in again), accounts / finance (entries, suppliers + purchases, employees + salary, bills;
#        money accounts stay with opening balance ৳0), inbox, contact messages, SMS log, SMS
#        campaigns, Facebook campaign history.
# Kept:  products (images, variants, bundles, collections, reviews), content (pages, FAQs, blog
#        posts + comments, landing pages, files), settings (store, menus, couriers, payments, ...),
#        coupons and delivery offers (their use counts start again), staff accounts and roles.
#
# Undo: ./infrastructure/scripts/restore-db.sh with the backup this script made.

source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

require_cmd docker
require_env_file
cd "${REPO_ROOT}"

DB_NAME="$(env_value POSTGRES_DB)"
[[ -n "${DB_NAME}" ]] || die "POSTGRES_DB is not set in ${ENV_FILE}"
[[ -n "$(compose ps -q postgres)" ]] || die "postgres container is not running"

log "Step 1/2: backup"
"${SCRIPT_DIR}/backup-db.sh"

cat <<'EOF'

This deletes ALL orders, customers, login history, finance, messages and logs.
Products, content, settings and staff accounts are kept. A backup was just made (above).
EOF
read -r -p "Type the database name to continue: " CONFIRM
[[ "${CONFIRM}" == "${DB_NAME}" ]] || die "Cancelled: nothing was deleted"

log "Step 2/2: wiping activity data in one transaction"
# TRUNCATE without CASCADE: Postgres refuses if a table that is NOT listed still points at one
# of these, so nothing outside this list can be emptied by accident.
# shellcheck disable=SC2016  # variables must expand inside the container, not here
compose exec -T postgres sh -c 'psql --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" -v ON_ERROR_STOP=1 --single-transaction' <<'SQL'
TRUNCATE TABLE
  order_items, order_notes, order_events, coupon_redemptions, orders, trashed_orders,
  incomplete_checkouts, admin_login_events, fraud_checks, blocked_contacts,
  account_transactions, supplier_purchase_items, supplier_purchases, supplier_payments,
  suppliers, salary_payments, employees, bill_payments, bills,
  inbox_messages, inbox_conversations, contact_messages, sms_messages, sms_campaigns,
  ad_campaigns, sessions
  RESTRICT;
UPDATE money_accounts SET opening_balance = 0;
DELETE FROM users WHERE is_admin = false;
SELECT
  (SELECT count(*) FROM products) AS products_kept,
  (SELECT count(*) FROM users) AS staff_kept,
  (SELECT count(*) FROM orders) AS orders_left;
SQL

log "Done. Staff must sign in again (all sessions were cleared)."
