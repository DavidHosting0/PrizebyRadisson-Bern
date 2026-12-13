-- CreateTable
CREATE TABLE "OccupancyForecastSnapshot" (
    "id" TEXT NOT NULL,
    "hotelId" TEXT NOT NULL,
    "stayDate" DATE NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "confirmed" INTEGER NOT NULL,
    "tentative" INTEGER NOT NULL,
    "available" INTEGER NOT NULL,
    "blocked" INTEGER NOT NULL,
    "arrivals" INTEGER NOT NULL,
    "departures" INTEGER NOT NULL,
    "individualConfirmed" INTEGER NOT NULL,
    "individualProvisional" INTEGER NOT NULL,
    "groupConfirmed" INTEGER NOT NULL,
    "groupProvisional" INTEGER NOT NULL,
    "occupancyPercent" INTEGER NOT NULL,
    "guests" INTEGER,

    CONSTRAINT "OccupancyForecastSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OccupancyForecastRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "fromDate" DATE,
    "toDate" DATE,
    "rowCount" INTEGER,
    "error" TEXT,

    CONSTRAINT "OccupancyForecastRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OccupancyForecastSnapshot_capturedAt_idx" ON "OccupancyForecastSnapshot"("capturedAt");

-- CreateIndex
CREATE UNIQUE INDEX "OccupancyForecastSnapshot_hotelId_stayDate_capturedAt_key" ON "OccupancyForecastSnapshot"("hotelId", "stayDate", "capturedAt");

-- CreateIndex
CREATE INDEX "OccupancyForecastRun_startedAt_idx" ON "OccupancyForecastRun"("startedAt");

