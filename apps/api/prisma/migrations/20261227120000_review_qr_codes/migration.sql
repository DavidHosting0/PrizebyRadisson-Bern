-- CreateEnum
CREATE TYPE "ReviewQrPlacement" AS ENUM ('ROOM', 'HOUSEKEEPING', 'CHECKIN', 'CHECKOUT', 'BREAKFAST', 'BAR', 'ELEVATOR', 'OTHER');

-- CreateEnum
CREATE TYPE "ReviewQrMaterial" AS ENUM ('CARD_A7', 'TENT', 'POSTER', 'VOUCHER', 'LUGGAGE');

-- CreateTable
CREATE TABLE "ReviewQrCode" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "placement" "ReviewQrPlacement" NOT NULL,
    "material" "ReviewQrMaterial" NOT NULL,
    "design" TEXT NOT NULL DEFAULT 'CLASSIC',
    "quantity" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "partOfId" TEXT,
    "numbersUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewQrCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewQrScan" (
    "id" TEXT NOT NULL,
    "codeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewQrScan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReviewQrCode_slug_key" ON "ReviewQrCode"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewQrCode_partOfId_key" ON "ReviewQrCode"("partOfId");

-- CreateIndex
CREATE INDEX "ReviewQrScan_codeId_createdAt_idx" ON "ReviewQrScan"("codeId", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewQrScan_createdAt_idx" ON "ReviewQrScan"("createdAt");

-- AddForeignKey
ALTER TABLE "ReviewQrCode" ADD CONSTRAINT "ReviewQrCode_partOfId_fkey" FOREIGN KEY ("partOfId") REFERENCES "ReviewQrCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewQrScan" ADD CONSTRAINT "ReviewQrScan_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "ReviewQrCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The codes printed on the first cards, table tents and vouchers. They come with the migration,
-- so every printed code works as soon as the update is live.
INSERT INTO "ReviewQrCode" ("id", "slug", "name", "placement", "material", "updatedAt") VALUES
    ('reviewqr_zimmer',  'zimmer',  'Aufsteller im Zimmer',          'ROOM',         'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_sauber',  'sauber',  'Karte vom Housekeeping',        'HOUSEKEEPING', 'CARD_A7', CURRENT_TIMESTAMP),
    ('reviewqr_lobby',   'lobby',   'Aufsteller an der Rezeption',   'CHECKIN',      'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_ciao',    'ciao',    'Check-out-Karte «Wie war’s?»',  'CHECKOUT',     'CARD_A7', CURRENT_TIMESTAMP),
    ('reviewqr_zmorge',  'zmorge',  'Aufsteller beim Frühstück',     'BREAKFAST',    'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_rooftop', 'rooftop', 'Aufsteller in der Rooftop-Bar', 'BAR',          'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_drink',   'drink',   'Getränke-Voucher',              'CHECKIN',      'VOUCHER', CURRENT_TIMESTAMP);

INSERT INTO "ReviewQrCode" ("id", "slug", "name", "placement", "material", "design", "updatedAt") VALUES
    ('reviewqr_danke',   'danke',   'Check-out-Karte «Danke»',                    'CHECKOUT', 'CARD_A7', 'THANKS',     CURRENT_TIMESTAMP),
    ('reviewqr_reise',   'reise',   'Check-out-Karte «Gute Reise»',               'CHECKOUT', 'CARD_A7', 'JOURNEY',    CURRENT_TIMESTAMP),
    ('reviewqr_bisbald', 'bisbald', 'Check-out-Karte «Bis bald in Bern»',         'CHECKOUT', 'CARD_A7', 'SEE_YOU',    CURRENT_TIMESTAMP),
    ('reviewqr_minuten', 'minuten', 'Check-out-Karte «Zwei Minuten Zeit?»',  'CHECKOUT', 'CARD_A7', 'TWO_MINUTES', CURRENT_TIMESTAMP),
    ('reviewqr_etage',    'etage',    'Plakat Lift «Welche Etage darf’s sein?»',         'ELEVATOR',  'POSTER', 'FLOOR',    CURRENT_TIMESTAMP),
    ('reviewqr_stille',   'stille',   'Plakat Lift «Peinliche Stille?»',                 'ELEVATOR',  'POSTER', 'SILENCE',  CURRENT_TIMESTAMP),
    ('reviewqr_ei',       'ei',       'Plakat Frühstück «Das Gelbe vom Ei?»',            'BREAKFAST', 'POSTER', 'EGG',      CURRENT_TIMESTAMP),
    ('reviewqr_kaffee',   'kaffee',   'Plakat Frühstück «Erst der Kaffee»',              'BREAKFAST', 'POSTER', 'COFFEE',   CURRENT_TIMESTAMP),
    ('reviewqr_aussicht', 'aussicht', 'Plakat Rooftop-Bar «Die Aussicht bleibt»',        'BAR',       'POSTER', 'VIEW',     CURRENT_TIMESTAMP),
    ('reviewqr_shaken',   'shaken',   'Plakat Rooftop-Bar «Geschüttelt oder gerührt?»',  'BAR',       'POSTER', 'SHAKEN',   CURRENT_TIMESTAMP),
    ('reviewqr_kissen',   'kissen',   'Aufsteller Zimmer «Das Kissen schweigt»',         'ROOM',      'TENT',   'PILLOW',   CURRENT_TIMESTAMP),
    ('reviewqr_schaf',    'schaf',    'Aufsteller Zimmer «Wie viele Schäfchen?»',        'ROOM',      'TENT',   'SHEEP',    CURRENT_TIMESTAMP),
    ('reviewqr_taxi',     'taxi',     'Aufsteller Rezeption «Nicht nur im Taxi»',        'CHECKIN',   'TENT',   'TAXI',     CURRENT_TIMESTAMP),
    ('reviewqr_gipfeli',  'gipfeli',  'Aufsteller Frühstück «Mit vollem Mund»',          'BREAKFAST', 'TENT',   'MOUTHFUL', CURRENT_TIMESTAMP),
    ('reviewqr_oben',     'oben',     'Aufsteller Rooftop-Bar «Was hier oben passiert»', 'BAR',       'TENT',   'UP_HERE',  CURRENT_TIMESTAMP);

-- The first 240 luggage tags were printed from files made before this update, so counting starts after them.
INSERT INTO "ReviewQrCode" ("id", "slug", "name", "placement", "material", "partOfId", "numbersUsed", "updatedAt") VALUES
    ('reviewqr_koffer',  'koffer',  'Gepäckanhänger, am Koffer',   'CHECKOUT', 'LUGGAGE', NULL,              240, CURRENT_TIMESTAMP),
    ('reviewqr_abholen', 'abholen', 'Gepäckanhänger, Abholschein', 'CHECKOUT', 'LUGGAGE', 'reviewqr_koffer', 0,   CURRENT_TIMESTAMP);
