-- Three more coffee cups, each design with a code of its own.
INSERT INTO "ReviewQrCode" ("id", "slug", "name", "placement", "material", "design", "updatedAt") VALUES
    ('reviewqr_baer',     'baer',     'Kaffeebecher «Bärenstark»',          'CHECKOUT', 'CUP', 'CUP_BEAR',    CURRENT_TIMESTAMP),
    ('reviewqr_abschied', 'abschied', 'Kaffeebecher «Ein warmer Abschied»', 'CHECKOUT', 'CUP', 'CUP_WARM',    CURRENT_TIMESTAMP),
    ('reviewqr_gepaeck',  'gepaeck',  'Kaffeebecher «Handgepäck»',          'CHECKOUT', 'CUP', 'CUP_LUGGAGE', CURRENT_TIMESTAMP)
-- Codes can also be created in the app, so one of these addresses may already be taken.
ON CONFLICT ("slug") DO NOTHING;
