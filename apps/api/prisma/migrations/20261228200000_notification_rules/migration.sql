-- Notifications: own chat setting, reminder for urgent requests, push ends with the login.
-- Only adds columns and enum values, so the API before this one runs on it too. When going
-- back to that API later, first remove what it cannot read, or the bell stays empty:
--   DELETE FROM "Notification" WHERE "type" IN ('SERVICE_REQUEST_URGENT_OPEN', 'SERVICE_REQUEST_CANCELLED');

ALTER TYPE "NotificationType" ADD VALUE 'SERVICE_REQUEST_URGENT_OPEN';
ALTER TYPE "NotificationType" ADD VALUE 'SERVICE_REQUEST_CANCELLED';

CREATE TYPE "ChatNotificationMode" AS ENUM ('ALL', 'MENTIONS', 'OFF');
ALTER TABLE "User" ADD COLUMN "chatNotifications" "ChatNotificationMode" NOT NULL DEFAULT 'ALL';

-- Stays empty for existing requests, so nobody is reminded of old ones after the update.
ALTER TABLE "ServiceRequest" ADD COLUMN "urgentSince" TIMESTAMP(3),
ADD COLUMN "urgentReminderAt" TIMESTAMP(3);

-- Filled by the devices themselves the next time the app is opened.
ALTER TABLE "PushSubscription" ADD COLUMN "sessionId" TEXT;
CREATE INDEX "PushSubscription_sessionId_idx" ON "PushSubscription"("sessionId");

-- Chat messages that were deleted earlier must not stay readable under the bell.
DELETE FROM "Notification" n
USING "TeamChatMessage" m
WHERE n."type" = 'TEAM_CHAT_MENTION'
  AND m."deletedAt" IS NOT NULL
  AND n."metadata"->>'messageId' = m."id";
