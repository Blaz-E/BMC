-- Hanya menambah kolom (bukan membangun ulang tabel) supaya data lama tidak tersentuh.
ALTER TABLE "Tournament" ADD COLUMN "packageTier" TEXT NOT NULL DEFAULT 'BASIC';
