-- This account has the supervisor role for the app only and gets rooms like a cleaner.
-- Set once: afterwards the switch on the admin page (Benutzer → Bearbeiten) decides.
UPDATE "User" SET "plannedAsCleaner" = true WHERE "id" = 'cmqz8g5yh004j6ha9mvsfarwu';
