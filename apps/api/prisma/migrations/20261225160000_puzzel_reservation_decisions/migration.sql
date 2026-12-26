-- Puzzel stage 4: a person says which reservation a ticket is about. One new
-- Puzzel table; no existing table, column or row is changed.

CREATE TYPE "PuzzelReservationDecision" AS ENUM ('CONFIRMED', 'REJECTED');

-- What a person decided about a reservation of a ticket, and what the search
-- had made of it (for the hit rate).
CREATE TABLE "PuzzelTicketReservation" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "decision" "PuzzelReservationDecision" NOT NULL,
    "requestIndex" INTEGER NOT NULL DEFAULT 0,
    "searchStatus" TEXT,
    "searchVia" TEXT,
    "suggested" BOOLEAN NOT NULL DEFAULT false,
    "decidedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelTicketReservation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PuzzelTicketReservation_ticketId_reservationId_key" ON "PuzzelTicketReservation"("ticketId", "reservationId");
CREATE INDEX "PuzzelTicketReservation_reservationId_idx" ON "PuzzelTicketReservation"("reservationId");

ALTER TABLE "PuzzelTicketReservation" ADD CONSTRAINT "PuzzelTicketReservation_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "PuzzelTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
