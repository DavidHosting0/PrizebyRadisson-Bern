-- Five more water bottles, each saying with a code of its own.
INSERT INTO "ReviewQrCode" ("id", "slug", "name", "placement", "material", "design", "updatedAt") VALUES
    ('reviewqr_fluessig', 'fluessig', 'Wasserflasche «Bleiben Sie flüssig»',             'CHECKOUT', 'BOTTLE', 'BOTTLE_LIQUID', CURRENT_TIMESTAMP),
    ('reviewqr_traene',   'traene',   'Wasserflasche «Wir sind nah am Wasser gebaut»',   'CHECKOUT', 'BOTTLE', 'BOTTLE_TEARS',  CURRENT_TIMESTAMP),
    ('reviewqr_gin',      'gin',      'Wasserflasche «Leider kein Gin drin»',            'CHECKOUT', 'BOTTLE', 'BOTTLE_GIN',    CURRENT_TIMESTAMP),
    ('reviewqr_heimweh',  'heimweh',  'Wasserflasche «Durst ist schlimmer als Heimweh»', 'CHECKOUT', 'BOTTLE', 'BOTTLE_THIRST', CURRENT_TIMESTAMP),
    ('reviewqr_taucher',  'taucher',  'Wasserflasche «Kurz mal abgetaucht»',             'CHECKOUT', 'BOTTLE', 'BOTTLE_DIVE',   CURRENT_TIMESTAMP)
-- Codes can also be created in the app, so one of these addresses may already be taken.
ON CONFLICT ("slug") DO NOTHING;
