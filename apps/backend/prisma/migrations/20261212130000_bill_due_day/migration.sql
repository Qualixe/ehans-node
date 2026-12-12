-- Accounts Overview "Monthly bills": the day of the month each bill is due.
ALTER TABLE "bills" ADD COLUMN "due_day" INTEGER NOT NULL DEFAULT 1;
