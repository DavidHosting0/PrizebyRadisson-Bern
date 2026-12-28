-- The hotel's new checklists. Tasks are found by their old text and keep their id. What an admin
-- added or reworded in the meantime stays, at the end of the list.
CREATE TEMP TABLE "NewChecklist" (
    "shift" "ReceptionHandoverShift" NOT NULL,
    "sortOrder" INTEGER,
    "code" TEXT NOT NULL,
    -- NULL: a new task
    "oldLabel" TEXT,
    -- NULL: the task goes
    "label" TEXT
);

INSERT INTO "NewChecklist" ("shift", "sortOrder", "code", "oldLabel", "label") VALUES
    ('MORNING', 0, 'handover_night', 'Übergabe Nachtschicht entgegennehmen', 'Übergabe Nachtschicht entgegennehmen'),
    ('MORNING', 1, 'start_arrival_check', NULL, 'Anreisecheck starten und manuelle Reservierungen überprüfen'),
    ('MORNING', 2, 'lobby_light', NULL, 'Licht in der Lobby korrekt einstellen'),
    ('MORNING', 3, 'check_handover_notes', NULL, 'Übergabe in Hotelkit und PrizeBern überprüfen'),
    ('MORNING', 4, 'alarm_system', NULL, 'Alarmanlage prüfen: Leuchtet das Männchen für «Person vor Ort»?'),
    ('MORNING', 5, 'check_coffee_machine', NULL, 'Kaffeemaschine prüfen: sauber und vollständig (Milch, Tassen usw.)'),
    ('MORNING', 6, 'checkout_folios', 'Check-outs durchführen — alle Folios bezahlt?', 'Check-outs durchführen — alle Folios bezahlt?'),
    ('MORNING', 7, 'keep_fo_clean', 'Front Office und Lobby-Bar sauber halten', 'Front Office und Lobby-Bar sauber halten'),
    ('MORNING', 8, 'clean_tables', NULL, 'Tische reinigen'),
    ('MORNING', 9, 'ashtrays', NULL, 'Aschenbecher draussen prüfen und reinigen'),
    ('MORNING', 10, 'charge_breakfast_parking', 'Frühstück und Parkplatz verrechnen', 'Frühstück und Parkplatz verrechnen'),
    ('MORNING', 11, 'assign_day_use', 'Day-Use-Zimmer zuweisen', 'Day-Use-Zimmer zuweisen'),
    ('MORNING', 12, 'post_day_plan', 'Dienstplan sichtbar halten und an alle Beteiligten weiterleiten', 'Tagesplan in Hotelkit posten'),
    ('MORNING', 13, 'assign_todays_rooms', 'Zimmer für Folgetage zuweisen', 'Zimmer für heute zuteilen (längste Aufenthalte weiter oben, 3 Personen in 08er- und 11er-Zimmer usw.)'),
    ('MORNING', 14, 'prepare_vip', NULL, 'Premium- und VIP-Gäste vorbereiten: Meldescheine, Keycards, VIP-Treatment, Zimmer zuteilen (falls frei)'),
    ('MORNING', 15, 'group_arrivals', NULL, 'Housekeeping über Gruppenanreisen informieren (falls vorhanden)'),
    ('MORNING', 16, 'kiosk_stand', 'Kiosk sauber und gefüllt halten', 'Kioske sauber und gefüllt halten und desinfizieren'),
    ('MORNING', 17, 'puzzle_requests', 'Puzzle: mind. 5 Anfragen pro Person beantworten', 'Puzzle: mind. 5 Anfragen pro Person beantworten'),
    ('MORNING', 18, 'bern_city_mail', NULL, 'Bern-City-E-Mails auf neue Gästeanfragen prüfen und beantworten'),
    ('MORNING', 19, 'okay_app', 'Okay-App: Gästewünsche prüfen und beantworten', 'Okay-App: Gästewünsche prüfen und beantworten'),
    ('MORNING', 20, 'mailbox', NULL, 'Briefkasten auf Post und Pakete prüfen'),
    ('MORNING', NULL, 'bern_ticket_upload', 'Eingecheckte Gäste für Bern Ticket hochladen', NULL),
    ('LATE', 0, 'handover_morning', 'Übergabe Frühschicht entgegennehmen', 'Übergabe Frühschicht entgegennehmen'),
    ('LATE', 1, 'checkin_checkout', 'Check-in und Check-out durchführen', 'Check-in und Check-out durchführen'),
    ('LATE', 2, 'check_auto_assignment', NULL, 'Automatische Zimmeraufteilung überprüfen'),
    ('LATE', 3, 'assign_all_rooms', 'Allen Gästen Zimmer zuweisen', 'Allen Gästen Zimmer zuweisen'),
    ('LATE', 4, 'keep_fo_tidy', 'Front Office sauber und ordentlich halten', 'Front Office sauber und ordentlich halten'),
    ('LATE', 5, 'check_cleanliness', NULL, 'Auf Sauberkeit prüfen, sichtbaren Schmutz reinigen'),
    ('LATE', 6, 'clean_tables', NULL, 'Tische reinigen'),
    ('LATE', 7, 'coffee_station', 'Kaffeestation auffüllen und reinigen', 'Kaffeestation auffüllen und reinigen'),
    ('LATE', 8, 'water_drained', NULL, 'Wasser abgelaufen?'),
    ('LATE', 9, 'water_station', 'Wasserstation auffüllen und reinigen', 'Wasserstation auffüllen und reinigen'),
    ('LATE', 10, 'kettle', NULL, 'Wasserkocher auffüllen'),
    ('LATE', 11, 'wash_cups', NULL, 'Tassen spülen'),
    ('LATE', 12, 'smoking_area', 'Raucherbereich sauber halten', 'Raucherbereich sauber halten'),
    ('LATE', 13, 'ashtrays', NULL, 'Aschenbecher draussen prüfen und reinigen'),
    ('LATE', 14, 'lights_candles', NULL, 'Lichter dimmen und Kerzen an'),
    ('LATE', 15, 'bern_city_mail', NULL, 'Bern-City-E-Mails auf neue Gästeanfragen prüfen und beantworten'),
    ('LATE', 16, 'reply_emails', 'E-Mails beantworten', 'E-Mails beantworten'),
    ('LATE', 17, 'puzzle_requests', 'Puzzle: mind. 5 Anfragen pro Person beantworten', 'Puzzle: mind. 5 Anfragen pro Person beantworten'),
    ('LATE', 18, 'okay_app', 'Okay-App: Gästewünsche prüfen und beantworten', 'Okay-App: Gästewünsche prüfen und beantworten'),
    ('LATE', 19, 'guest_profiles', NULL, 'Alle Gästeprofile erstellt?'),
    ('LATE', 20, 'guests_enrolled', NULL, 'Alle Gäste enrolled?'),
    ('LATE', 21, 'all_paid', NULL, 'Alles bezahlt? Sonst Zimmerkarte sperren, Karte ins Zimmer bringen und Nachtschicht informieren'),
    ('LATE', 22, 'print_final_lists', 'Finale Anreise- und Inhouse-Liste drucken', 'Finale Anreise- und Inhouse-Liste drucken');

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
INSERT INTO "ShiftHandoverTemplateTask" ("id", "shift", "label", "code", "sortOrder")
SELECT gen_random_uuid()::text, new."shift", new."label", new."code", new."sortOrder"
FROM "NewChecklist" new
WHERE new."label" IS DISTINCT FROM new."oldLabel" AND new."label" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "ShiftHandoverTemplateTask" task WHERE task."shift" = new."shift")
  AND NOT EXISTS (SELECT 1 FROM "ShiftHandoverTemplateTask" task WHERE task."shift" = new."shift" AND task."label" = new."label")
ON CONFLICT ("shift", "code") DO NOTHING;

DROP TABLE "NewChecklist";
