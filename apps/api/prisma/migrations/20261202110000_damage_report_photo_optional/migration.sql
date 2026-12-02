-- Damage reports may now be created without a photo.
ALTER TABLE "RoomDamageReport" ALTER COLUMN "photoS3Key" DROP NOT NULL;
