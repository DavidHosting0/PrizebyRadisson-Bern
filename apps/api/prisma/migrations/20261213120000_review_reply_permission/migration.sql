-- Booking review replies: who may let the AI suggest a reply on admin.booking.com.
-- Only adds a value to the PermissionCode type; no rows change. Admins get it
-- through their role; everyone else needs it granted.
ALTER TYPE "PermissionCode" ADD VALUE 'REVIEW_REPLY_DRAFT';
