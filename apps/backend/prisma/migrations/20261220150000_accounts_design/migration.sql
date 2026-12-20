-- Accounts rebuilt to the client's Accounts design: loans / courier on entries, receipt photos,
-- employee details, salary raises, night shift / bonus / cut, supplier contact details.
-- Only adds columns and tables; nothing existing changes.

ALTER TABLE "account_transactions"
  ADD COLUMN "party" VARCHAR(100),
  ADD COLUMN "receipt" VARCHAR(300);

ALTER TABLE "employees"
  ADD COLUMN "address" VARCHAR(200),
  ADD COLUMN "photo" VARCHAR(300),
  ADD COLUMN "left_on" DATE,
  ADD COLUMN "left_reason" VARCHAR(200),
  ADD COLUMN "night_rate" INTEGER,
  ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "suppliers"
  ADD COLUMN "whatsapp" VARCHAR(20),
  ADD COLUMN "website" VARCHAR(200),
  ADD COLUMN "photo" VARCHAR(300);

CREATE TABLE "salary_changes" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "effective_on" DATE NOT NULL,
    "salary" INTEGER NOT NULL,
    "note" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salary_changes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "salary_changes_employee_id_effective_on_idx" ON "salary_changes"("employee_id", "effective_on");
ALTER TABLE "salary_changes" ADD CONSTRAINT "salary_changes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "salary_adjustments" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "month" VARCHAR(7) NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "amount" INTEGER NOT NULL,
    "nights" INTEGER,
    "rate" INTEGER,
    "note" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salary_adjustments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "salary_adjustments_employee_id_month_idx" ON "salary_adjustments"("employee_id", "month");
CREATE INDEX "salary_adjustments_month_idx" ON "salary_adjustments"("month");
ALTER TABLE "salary_adjustments" ADD CONSTRAINT "salary_adjustments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
