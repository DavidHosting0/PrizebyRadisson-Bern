-- Notifications for finished requests, damage reports, found items, announcements and EMMA outages.
-- Only adds enum values, so the API before this one runs on it too. When going back to that API
-- later, first remove what it cannot read, or the bell stays empty:
--   DELETE FROM "Notification" WHERE "type" NOT IN ('SERVICE_REQUEST_CREATED', 'TEAM_CHAT_MENTION');

ALTER TYPE "NotificationType" ADD VALUE 'SERVICE_REQUEST_RESOLVED';
ALTER TYPE "NotificationType" ADD VALUE 'DAMAGE_REPORT_CREATED';
ALTER TYPE "NotificationType" ADD VALUE 'LOST_FOUND_CREATED';
ALTER TYPE "NotificationType" ADD VALUE 'TEAM_CHAT_ANNOUNCEMENT';
ALTER TYPE "NotificationType" ADD VALUE 'EMMA_DOWN';
ALTER TYPE "NotificationType" ADD VALUE 'EMMA_RESTORED';
