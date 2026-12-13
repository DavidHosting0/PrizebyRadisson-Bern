-- Puzzel hotel switch: who may see and handle the tickets of the other hotels
-- (e.g. Hamburg-City) besides Bern. Only adds a value to the PermissionCode
-- type; no rows change. Admins get it through their role; everyone else needs
-- it granted.
ALTER TYPE "PermissionCode" ADD VALUE 'PUZZEL_HOTEL_SWITCH';
