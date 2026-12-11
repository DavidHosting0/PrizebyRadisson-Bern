-- The Puzzel admin page's own list of who may act is replaced by the
-- PUZZEL_TICKETS_WRITE permission. Users on that list keep their access as
-- per-user grants of all three Puzzel permissions; then the list goes.
-- Separate from the previous migration: Postgres can use new enum values
-- only after the transaction that added them has committed.
INSERT INTO "UserPermissionGrant" ("id", "userId", "permission")
SELECT 'pzl' || md5(u."id" || p.code || clock_timestamp()::text), u."id", p.code::"PermissionCode"
FROM "PuzzelSettings" s
CROSS JOIN LATERAL unnest(s."actorUserIds") AS a(user_id)
JOIN "User" u ON u."id" = a.user_id
CROSS JOIN (VALUES ('PUZZEL_ACCESS'), ('PUZZEL_TICKETS_READ'), ('PUZZEL_TICKETS_WRITE')) AS p(code)
ON CONFLICT ("userId", "permission") DO NOTHING;

-- AlterTable
ALTER TABLE "PuzzelSettings" DROP COLUMN "actorUserIds";
