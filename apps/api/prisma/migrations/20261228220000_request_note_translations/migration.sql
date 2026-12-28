-- The note of a service request in the other languages of the app. Older versions ignore the column.
ALTER TABLE "ServiceRequest" ADD COLUMN "descriptionTranslations" JSONB;
