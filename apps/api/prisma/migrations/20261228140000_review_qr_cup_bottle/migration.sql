-- Coffee cups and water bottles to take along. A new enum value can only be used once this migration
-- is committed, so the codes themselves follow in the next one.
ALTER TYPE "ReviewQrMaterial" ADD VALUE 'CUP';
ALTER TYPE "ReviewQrMaterial" ADD VALUE 'BOTTLE';
