-- Rooms or floors that must stay empty for a while. One new table; nothing else is changed.

CREATE TABLE "RoomHold" (
    "id" TEXT NOT NULL,
    "hotelId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "floors" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "roomNumbers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" TEXT,
    "allowDepartureOnFirstDay" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomHold_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RoomHold_hotelId_toDate_idx" ON "RoomHold"("hotelId", "toDate");
