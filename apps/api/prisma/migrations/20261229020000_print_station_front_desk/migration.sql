-- The print computer at the front desk. Its USB stick brings the code along, so nobody has to
-- create the computer on the page «Drucker» first. Here is only the SHA-256 of the code
-- (24 random letters and digits). It works once; the date only means "until it is used".
INSERT INTO "PrintStation" ("id", "name", "pairingCodeHash", "pairingExpiresAt")
VALUES ('front-desk', 'Rezeption', '07671682276bb9b3eea67792ce74257e6affa5af0af258199d4802ed637b218f', '2099-12-31')
ON CONFLICT DO NOTHING;
