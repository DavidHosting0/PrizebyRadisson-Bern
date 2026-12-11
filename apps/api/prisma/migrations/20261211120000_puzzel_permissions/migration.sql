-- Puzzel joins the permission system: see the section, open tickets, handle tickets.
-- Only adds values to the PermissionCode type; no rows change.
ALTER TYPE "PermissionCode" ADD VALUE 'PUZZEL_ACCESS';
ALTER TYPE "PermissionCode" ADD VALUE 'PUZZEL_TICKETS_READ';
ALTER TYPE "PermissionCode" ADD VALUE 'PUZZEL_TICKETS_WRITE';
