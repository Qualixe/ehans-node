-- CreateEnum
CREATE TYPE "money_account_kind" AS ENUM ('CASH', 'MOBILE', 'BANK');

-- CreateEnum
CREATE TYPE "transaction_type" AS ENUM ('INCOME', 'EXPENSE', 'TRANSFER');

-- CreateTable
CREATE TABLE "money_accounts" (
    "id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "kind" "money_account_kind" NOT NULL,
    "note" VARCHAR(200),
    "opening_balance" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "money_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_transactions" (
    "id" UUID NOT NULL,
    "type" "transaction_type" NOT NULL,
    "account_id" UUID NOT NULL,
    "to_account_id" UUID,
    "amount" INTEGER NOT NULL,
    "category" VARCHAR(30),
    "note" VARCHAR(300),
    "occurred_on" DATE NOT NULL,
    "created_by_id" UUID,
    "created_by_name" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "money_accounts_name_key" ON "money_accounts"("name");

-- CreateIndex
CREATE INDEX "account_transactions_occurred_on_idx" ON "account_transactions"("occurred_on");

-- CreateIndex
CREATE INDEX "account_transactions_account_id_occurred_on_idx" ON "account_transactions"("account_id", "occurred_on");

-- CreateIndex
CREATE INDEX "account_transactions_to_account_id_idx" ON "account_transactions"("to_account_id");

-- CreateIndex
CREATE INDEX "account_transactions_type_category_occurred_on_idx" ON "account_transactions"("type", "category", "occurred_on");

-- AddForeignKey
ALTER TABLE "account_transactions" ADD CONSTRAINT "account_transactions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "money_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_transactions" ADD CONSTRAINT "account_transactions_to_account_id_fkey" FOREIGN KEY ("to_account_id") REFERENCES "money_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_transactions" ADD CONSTRAINT "account_transactions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
