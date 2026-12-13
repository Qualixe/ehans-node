-- Landing pages: the text under each Bundle & Save pack on this page, by pack size ({"2": "৳740/Pcs"}).
ALTER TABLE "landing_pages" ADD COLUMN "pack_notes" JSONB NOT NULL DEFAULT '{}';
