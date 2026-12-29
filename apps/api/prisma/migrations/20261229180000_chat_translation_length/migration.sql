-- A translation can be longer than the message, which may have 2000 characters.
ALTER TABLE "TeamChatMessageTranslation" ALTER COLUMN "body" SET DATA TYPE TEXT;
