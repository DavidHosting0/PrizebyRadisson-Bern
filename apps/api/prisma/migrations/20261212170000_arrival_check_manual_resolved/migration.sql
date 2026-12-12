-- Arrival check start page: open manual cases can be clicked away ("Erledigt") for everyone.
ALTER TABLE "ArrivalCheckRunItem" ADD COLUMN "manualResolvedAt" TIMESTAMP(3);
ALTER TABLE "ArrivalCheckRunItem" ADD COLUMN "manualResolvedByUserId" TEXT;

-- Lookups for the open-cases list (by status, and all checks of one reservation).
CREATE INDEX "ArrivalCheckRunItem_hotelId_status_idx" ON "ArrivalCheckRunItem"("hotelId", "status");
CREATE INDEX "ArrivalCheckRunItem_hotelId_reservationId_idx" ON "ArrivalCheckRunItem"("hotelId", "reservationId");

ALTER TABLE "ArrivalCheckRunItem" ADD CONSTRAINT "ArrivalCheckRunItem_manualResolvedByUserId_fkey" FOREIGN KEY ("manualResolvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
