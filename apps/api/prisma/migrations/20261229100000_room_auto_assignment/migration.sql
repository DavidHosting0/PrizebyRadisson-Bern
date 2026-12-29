-- Rooms the server gave to arriving guests in EMMA by itself. One new table; nothing else is changed.

CREATE TABLE "RoomAutoAssignment" (
    "id" TEXT NOT NULL,
    "hotelId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "roomNumber" TEXT,
    "previousRoom" TEXT,
    "pendingRoom" TEXT,
    "state" TEXT NOT NULL DEFAULT 'auto',
    "preview" BOOLEAN NOT NULL DEFAULT false,
    "moves" INTEGER NOT NULL DEFAULT 0,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "keptByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomAutoAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RoomAutoAssignment_hotelId_reservationId_key" ON "RoomAutoAssignment"("hotelId", "reservationId");

CREATE INDEX "RoomAutoAssignment_hotelId_updatedAt_idx" ON "RoomAutoAssignment"("hotelId", "updatedAt");
