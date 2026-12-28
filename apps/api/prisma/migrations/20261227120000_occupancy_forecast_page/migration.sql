-- Occupancy Forecast page: who may open it, and how many guests arrive, leave and stay.
-- Only adds a value to the PermissionCode type and nullable columns; no rows change.
ALTER TYPE "PermissionCode" ADD VALUE 'OCCUPANCY_FORECAST_READ';

-- AlterTable
ALTER TABLE "OccupancyForecastSnapshot" ADD COLUMN "guestsIn" INTEGER,
ADD COLUMN "guestsOut" INTEGER,
ADD COLUMN "adults" INTEGER,
ADD COLUMN "children" INTEGER,
ADD COLUMN "infants" INTEGER;
