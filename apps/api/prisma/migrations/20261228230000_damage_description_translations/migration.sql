-- The description of a damage report in the other languages of the app. Older versions ignore the column.
ALTER TABLE "RoomDamageReport" ADD COLUMN "descriptionTranslations" JSONB;
