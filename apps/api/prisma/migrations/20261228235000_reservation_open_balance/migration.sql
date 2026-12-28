-- The open amount of a reservation in columns of its own, so the EMMA list sync cannot wipe it. Older versions ignore them.
ALTER TABLE "ReservationSnapshot" ADD COLUMN "openBalance" DECIMAL(12,2),
ADD COLUMN "openBalanceByFolio" JSONB,
ADD COLUMN "openBalanceCurrency" TEXT,
ADD COLUMN "openBalanceFetchedAt" TIMESTAMP(3);
