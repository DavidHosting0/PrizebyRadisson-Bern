-- Activity log v2: readable sentences, simple areas, importance (drives retention),
-- views of sensitive data, device and session columns.

-- CreateEnum
CREATE TYPE "ActivityLogArea" AS ENUM ('AUTH', 'ROOMS', 'GUESTS', 'TEAM', 'USERS', 'SETTINGS', 'INTEGRATIONS', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ActivityLogImportance" AS ENUM ('IMPORTANT', 'NORMAL', 'TECHNICAL');

-- CreateEnum
CREATE TYPE "ActivityLogKind" AS ENUM ('CHANGE', 'VIEW');

-- CreateEnum
CREATE TYPE "ActivityLogSource" AS ENUM ('USER', 'SYSTEM');

-- DropIndex
DROP INDEX "ActivityLog_actorUserId_idx";

-- AlterTable
ALTER TABLE "ActivityLog" ADD COLUMN     "area" "ActivityLogArea",
ADD COLUMN     "device" TEXT,
ADD COLUMN     "importance" "ActivityLogImportance" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "kind" "ActivityLogKind" NOT NULL DEFAULT 'CHANGE',
ADD COLUMN     "sessionId" TEXT,
ADD COLUMN     "source" "ActivityLogSource" NOT NULL DEFAULT 'USER',
ADD COLUMN     "summary" TEXT,
ADD COLUMN     "targetLabel" TEXT,
ALTER COLUMN "category" DROP NOT NULL;

-- Backfill: area from the old category
UPDATE "ActivityLog" SET "area" = (CASE "category"
  WHEN 'AUTH' THEN 'AUTH'
  WHEN 'USER' THEN 'USERS'
  WHEN 'ROLE' THEN 'USERS'
  WHEN 'ROOM' THEN 'ROOMS'
  WHEN 'CHECKLIST' THEN 'ROOMS'
  WHEN 'PHOTO' THEN 'ROOMS'
  WHEN 'SERVICE_REQUEST' THEN 'ROOMS'
  WHEN 'LOST_FOUND' THEN 'ROOMS'
  WHEN 'DAMAGE' THEN 'ROOMS'
  WHEN 'ASSIGNMENT' THEN 'ROOMS'
  WHEN 'INSPECTION' THEN 'ROOMS'
  WHEN 'ROOM_MANAGEMENT' THEN 'ROOMS'
  WHEN 'SETTINGS' THEN 'SETTINGS'
  WHEN 'FLOOR_PLAN' THEN 'SETTINGS'
  WHEN 'TEAM_CHAT' THEN 'TEAM'
  WHEN 'SHIFT' THEN 'TEAM'
  WHEN 'GUIDE' THEN 'TEAM'
  WHEN 'SHIFT_HANDOVER' THEN 'TEAM'
  WHEN 'NOTIFICATION' THEN 'TEAM'
  WHEN 'RESERVATION' THEN 'GUESTS'
  WHEN 'ARRIVAL_CHECK' THEN 'GUESTS'
  WHEN 'EMMA' THEN 'INTEGRATIONS'
  WHEN 'MONITOR_MAP' THEN 'INTEGRATIONS'
  WHEN 'INTEGRATION' THEN 'INTEGRATIONS'
  ELSE 'SYSTEM'
END)::"ActivityLogArea"
WHERE "area" IS NULL;

-- Backfill: noise becomes technical (kept 14 days)
UPDATE "ActivityLog" SET "importance" = 'TECHNICAL'
WHERE "action" LIKE '%presign%'
   OR "action" IN (
     'auth.refresh',
     'notifications.read',
     'notifications.read_all',
     'push.subscribe',
     'push.unsubscribe',
     'assignments.suggestions',
     'checklists.task.update',
     'team_chat.reaction',
     'users.locale.update',
     'puzzle.connection.test',
     'puzzle.ticket.messages.refresh',
     'puzzle.ticket.analysis',
     'mirus.sync.unlock',
     'emma.session.refresh',
     'departures.refresh',
     'arrival_check.sync'
   );

-- Backfill: logins, accounts, roles, settings and money moves are important (kept 12 months)
UPDATE "ActivityLog" SET "importance" = 'IMPORTANT'
WHERE "importance" = 'NORMAL'
  AND (
    ("category" IN ('AUTH', 'USER', 'ROLE', 'SETTINGS')
      AND "action" NOT LIKE 'users.avatar%')
    OR "action" IN (
      'reservations.move_folio_charge',
      'puzzle.ticket.reply',
      'mirus.config.update',
      'emma.backup_mode'
    )
  );

-- Backfill: folio and reservation detail loads were views
UPDATE "ActivityLog" SET "kind" = 'VIEW'
WHERE "action" IN ('reservations.fetch_detail', 'reservations.fetch_folio');

-- CreateIndex
CREATE INDEX "ActivityLog_actorUserId_createdAt_idx" ON "ActivityLog"("actorUserId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ActivityLog_area_createdAt_idx" ON "ActivityLog"("area", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ActivityLog_importance_createdAt_idx" ON "ActivityLog"("importance", "createdAt");
