-- Room plan: who works as a cleaner despite the supervisor role.
ALTER TABLE "User" ADD COLUMN "plannedAsCleaner" BOOLEAN NOT NULL DEFAULT false;

-- Room plan: what the supervisor sets for one person, for one day only.
ALTER TABLE "DailyWorkingStaff" ADD COLUMN "roomDelta" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "floors" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- Public areas: several times a day, minutes for one time.
ALTER TABLE "PublicArea" ADD COLUMN "timesPerDay" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "durationMinutes" INTEGER;

-- First version of the master list. The room plan does not use it yet.
INSERT INTO "PublicArea" ("id", "key", "name", "floor", "kind", "frequencyDays", "timesPerDay", "durationMinutes", "updatedAt") VALUES
  ('public-list-lobby',          'list:lobby',          'Lobby und Eingang',                      0,    'custom',   1,  1, 60,  CURRENT_TIMESTAMP),
  ('public-list-lobby-toilets',  'list:lobby-toilets',  'Lobby-Toiletten',                        0,    'custom',   1,  3, 20,  CURRENT_TIMESTAMP),
  ('public-list-lifts',          'list:lifts',          'Lifte',                                  NULL, 'elevator', 1,  3, 15,  CURRENT_TIMESTAMP),
  ('public-list-garage',         'list:garage',         'Garage',                                 NULL, 'custom',   1,  1, 15,  CURRENT_TIMESTAMP),
  ('public-list-corridors',      'list:corridors',      'Korridore, 1 bis 2 Stockwerke pro Tag',  NULL, 'corridor', 1,  1, 90,  CURRENT_TIMESTAMP),
  ('public-list-staff-rooms',    'list:staff-rooms',    'Personalräume',                          NULL, 'staff',    1,  1, 20,  CURRENT_TIMESTAMP),
  ('public-list-staff-toilets',  'list:staff-toilets',  'Personaltoiletten',                      NULL, 'staff',    1,  1, 15,  CURRENT_TIMESTAMP),
  ('public-list-bar',            'list:bar',            'Bar',                                    NULL, 'custom',   1,  1, 20,  CURRENT_TIMESTAMP),
  ('public-list-bar-toilets',    'list:bar-toilets',    'Bar-Toiletten',                          NULL, 'custom',   1,  1, 15,  CURRENT_TIMESTAMP),
  ('public-list-trash',          'list:trash',          'Müllplatz',                              NULL, 'custom',   1,  1, 15,  CURRENT_TIMESTAMP),
  ('public-list-laundry',        'list:laundry',        'Wäscherei',                              NULL, 'staff',    1,  1, 20,  CURRENT_TIMESTAMP),
  ('public-list-storage',        'list:storage',        'Lager',                                  NULL, 'staff',    7,  1, 30,  CURRENT_TIMESTAMP),
  ('public-list-glass',          'list:glass',          'Glastüren und Glasflächen',              NULL, 'glass',    7,  1, 90,  CURRENT_TIMESTAMP),
  ('public-list-stairs',         'list:stairs',         'Treppenhaus',                            NULL, 'custom',   14, 1, 90,  CURRENT_TIMESTAMP),
  ('public-list-windows',        'list:windows',        'Fenster',                                NULL, 'glass',    90, 1, 240, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
