INSERT INTO "ReviewQrCode" ("id", "slug", "name", "placement", "material", "design", "updatedAt") VALUES
    ('reviewqr_schluck',  'schluck',  'Kaffeebecher «Noch ein Schluck Bern»',     'CHECKOUT', 'CUP',    'CLASSIC',   CURRENT_TIMESTAMP),
    ('reviewqr_becher',   'becher',   'Kaffeebecher «Koffer zu. Becher auf.»',    'CHECKOUT', 'CUP',    'CUP_OPEN',  CURRENT_TIMESTAMP),
    ('reviewqr_haustuer', 'haustuer', 'Kaffeebecher «Wach bis zur Haustür»',      'CHECKOUT', 'CUP',    'CUP_ROUTE', CURRENT_TIMESTAMP),
    ('reviewqr_wasser',   'wasser',   'Wasserflasche «Keine trockene Heimreise»', 'CHECKOUT', 'BOTTLE', 'CLASSIC',   CURRENT_TIMESTAMP)
-- Codes can also be created in the app, so one of these addresses may already be taken.
ON CONFLICT ("slug") DO NOTHING;
