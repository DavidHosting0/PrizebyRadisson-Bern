-- The hotel's new checklists. Tasks are found by their old text and keep their id. What an admin
-- added or reworded in the meantime stays, at the end of the list.
CREATE TEMP TABLE "NewChecklist" (
    "shift" "ReceptionHandoverShift" NOT NULL,
    "sortOrder" INTEGER,
    "code" TEXT NOT NULL,
    -- NULL: a new task
    "oldLabel" TEXT,
    -- NULL: the task goes
    "label" TEXT,
    "essential" BOOLEAN NOT NULL DEFAULT false
);

INSERT INTO "NewChecklist" ("shift", "sortOrder", "code", "oldLabel", "label", "essential") VALUES
    ('MORNING', 0, 'handover_night', 'Übergabe Nachtschicht entgegennehmen', 'Übergabe Nachtschicht entgegennehmen', true),
    ('MORNING', 1, 'start_arrival_check', NULL, 'Anreisecheck starten und manuelle Reservierungen überprüfen', false),
    ('MORNING', 2, 'lobby_light', NULL, 'Licht in der Lobby korrekt einstellen', false),
    ('MORNING', 3, 'check_handover_notes', NULL, 'Übergabe in Hotelkit und PrizeBern überprüfen', false),
    ('MORNING', 4, 'alarm_system', NULL, 'Alarmanlage prüfen: Leuchtet das Männchen für «Person vor Ort»?', false),
    ('MORNING', 5, 'check_coffee_machine', NULL, 'Kaffeemaschine prüfen: sauber und vollständig (Milch, Tassen usw.)', false),
    ('MORNING', 6, 'checkout_folios', 'Check-outs durchführen — alle Folios bezahlt?', 'Check-outs durchführen — alle Folios bezahlt?', true),
    ('MORNING', 7, 'keep_fo_clean', 'Front Office und Lobby-Bar sauber halten', 'Front Office und Lobby-Bar sauber halten', false),
    ('MORNING', 8, 'clean_tables', NULL, 'Tische reinigen', false),
    ('MORNING', 9, 'ashtrays', NULL, 'Aschenbecher draussen prüfen und reinigen', false),
    ('MORNING', 10, 'charge_breakfast_parking', 'Frühstück und Parkplatz verrechnen', 'Frühstück und Parkplatz verrechnen', true),
    ('MORNING', 11, 'assign_day_use', 'Day-Use-Zimmer zuweisen', 'Day-Use-Zimmer zuweisen', false),
    ('MORNING', 12, 'post_day_plan', 'Dienstplan sichtbar halten und an alle Beteiligten weiterleiten', 'Tagesplan in Hotelkit posten', true),
    ('MORNING', 13, 'assign_todays_rooms', 'Zimmer für Folgetage zuweisen', 'Zimmer für heute zuteilen (längste Aufenthalte weiter oben, 3 Personen in 08er- und 11er-Zimmer usw.)', true),
    ('MORNING', 14, 'prepare_vip', NULL, 'Premium- und VIP-Gäste vorbereiten: Meldescheine, Keycards, VIP-Treatment, Zimmer zuteilen (falls frei)', false),
    ('MORNING', 15, 'group_arrivals', NULL, 'Housekeeping über Gruppenanreisen informieren (falls vorhanden)', false),
    ('MORNING', 16, 'kiosk_stand', 'Kiosk sauber und gefüllt halten', 'Kioske sauber und gefüllt halten und desinfizieren', false),
    ('MORNING', 17, 'puzzle_requests', 'Puzzle: mind. 5 Anfragen pro Person beantworten', 'Puzzle: mind. 5 Anfragen pro Person beantworten', false),
    ('MORNING', 18, 'bern_city_mail', NULL, 'Bern-City-E-Mails auf neue Gästeanfragen prüfen und beantworten', false),
    ('MORNING', 19, 'okay_app', 'Okay-App: Gästewünsche prüfen und beantworten', 'Okay-App: Gästewünsche prüfen und beantworten', true),
    ('MORNING', 20, 'mailbox', NULL, 'Briefkasten auf Post und Pakete prüfen', false),
    ('MORNING', NULL, 'bern_ticket_upload', 'Eingecheckte Gäste für Bern Ticket hochladen', NULL, false);

DELETE FROM "ShiftHandoverTemplateTask" task USING "NewChecklist" new
WHERE task."shift" = new."shift" AND task."label" = new."oldLabel" AND new."label" IS NULL;

-- Tasks of an admin go behind the new list.
UPDATE "ShiftHandoverTemplateTask" SET "sortOrder" = "sortOrder" + 100
WHERE "shift" IN (SELECT "shift" FROM "NewChecklist");

UPDATE "ShiftHandoverTemplateTask" task
SET "label" = new."label", "sortOrder" = new."sortOrder", "code" = CASE WHEN new."label" = new."oldLabel" THEN task."code" ELSE new."code" END
FROM "NewChecklist" new
WHERE task."shift" = new."shift" AND task."label" = new."oldLabel";

-- New tasks, and changed ones whose old text is gone. A database without a checklist gets it from the seed.
INSERT INTO "ShiftHandoverTemplateTask" ("id", "shift", "label", "code", "sortOrder", "essential")
SELECT gen_random_uuid()::text, new."shift", new."label", new."code", new."sortOrder", new."essential"
FROM "NewChecklist" new
WHERE new."label" IS DISTINCT FROM new."oldLabel" AND new."label" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "ShiftHandoverTemplateTask" task WHERE task."shift" = new."shift")
  AND NOT EXISTS (SELECT 1 FROM "ShiftHandoverTemplateTask" task WHERE task."shift" = new."shift" AND task."label" = new."label")
ON CONFLICT ("shift", "code") DO NOTHING;

DROP TABLE "NewChecklist";
