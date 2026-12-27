-- CreateEnum
CREATE TYPE "ReviewQrPlacement" AS ENUM ('ROOM', 'HOUSEKEEPING', 'CHECKIN', 'CHECKOUT', 'BREAKFAST', 'BAR', 'ELEVATOR', 'OTHER');

-- CreateEnum
CREATE TYPE "ReviewQrMaterial" AS ENUM ('CARD_A7', 'TENT', 'VOUCHER');

-- CreateEnum
CREATE TYPE "ReviewQrEventKind" AS ENUM ('SCAN', 'BOOKING_CLICK', 'GOOGLE_CLICK', 'CONTACT_CLICK');

-- CreateTable
CREATE TABLE "ReviewQrCode" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "placement" "ReviewQrPlacement" NOT NULL,
    "material" "ReviewQrMaterial" NOT NULL,
    "quantity" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewQrCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewQrEvent" (
    "id" TEXT NOT NULL,
    "codeId" TEXT NOT NULL,
    "kind" "ReviewQrEventKind" NOT NULL,
    "language" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewQrEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReviewQrCode_slug_key" ON "ReviewQrCode"("slug");

-- CreateIndex
CREATE INDEX "ReviewQrEvent_codeId_createdAt_idx" ON "ReviewQrEvent"("codeId", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewQrEvent_createdAt_idx" ON "ReviewQrEvent"("createdAt");

-- AddForeignKey
ALTER TABLE "ReviewQrEvent" ADD CONSTRAINT "ReviewQrEvent_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "ReviewQrCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The codes printed on the first cards, table tents and vouchers. They come with the migration,
-- so every printed code works as soon as the update is live.
INSERT INTO "ReviewQrCode" ("id", "slug", "name", "placement", "material", "updatedAt") VALUES
    ('reviewqr_zimmer',  'zimmer',  'Aufsteller im Zimmer',          'ROOM',         'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_sauber',  'sauber',  'Karte vom Housekeeping',        'HOUSEKEEPING', 'CARD_A7', CURRENT_TIMESTAMP),
    ('reviewqr_lobby',   'lobby',   'Aufsteller an der Rezeption',   'CHECKIN',      'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_ciao',    'ciao',    'Karte beim Check-out',          'CHECKOUT',     'CARD_A7', CURRENT_TIMESTAMP),
    ('reviewqr_zmorge',  'zmorge',  'Aufsteller beim Frühstück',     'BREAKFAST',    'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_rooftop', 'rooftop', 'Aufsteller in der Rooftop-Bar', 'BAR',          'TENT',    CURRENT_TIMESTAMP),
    ('reviewqr_drink',   'drink',   'Getränke-Voucher',              'CHECKIN',      'VOUCHER', CURRENT_TIMESTAMP);
