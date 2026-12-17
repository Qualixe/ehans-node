-- Order panel "Not printed" tab: when the slip / invoice of a booked parcel was printed.
ALTER TABLE "orders" ADD COLUMN "slip_printed_at" TIMESTAMPTZ(3);

-- Parcels booked before this tab existed count as printed (only new bookings start "Not printed").
UPDATE "orders" SET "slip_printed_at" = "courier_sent_at"
WHERE "consignment_id" IS NOT NULL AND "courier_sent_at" IS NOT NULL;
