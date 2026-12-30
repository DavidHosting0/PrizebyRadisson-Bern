-- An announcement in the other languages of the app. Older versions ignore the column.
ALTER TABLE "TeamChatAnnouncement" ADD COLUMN "translations" JSONB;
