-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BlockReason" AS ENUM ('MAINTENANCE', 'OFFLINE_BOOKING');

-- CreateTable
CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startHour" INTEGER NOT NULL,
    "hours" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "priceBreakdown" JSONB NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occupied_slots" (
    "id" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "hour" INTEGER NOT NULL,
    "bookingId" TEXT,
    "blockId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "occupied_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "slot_blocks" (
    "id" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startHour" INTEGER NOT NULL,
    "hours" INTEGER NOT NULL,
    "reason" "BlockReason" NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "slot_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bookings_playerId_status_idx" ON "bookings"("playerId", "status");

-- CreateIndex
CREATE INDEX "bookings_fieldId_date_idx" ON "bookings"("fieldId", "date");

-- CreateIndex
CREATE INDEX "bookings_status_expiresAt_idx" ON "bookings"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "occupied_slots_bookingId_idx" ON "occupied_slots"("bookingId");

-- CreateIndex
CREATE INDEX "occupied_slots_blockId_idx" ON "occupied_slots"("blockId");

-- CreateIndex
CREATE UNIQUE INDEX "occupied_slots_fieldId_date_hour_key" ON "occupied_slots"("fieldId", "date", "hour");

-- CreateIndex
CREATE INDEX "slot_blocks_fieldId_date_idx" ON "slot_blocks"("fieldId", "date");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occupied_slots" ADD CONSTRAINT "occupied_slots_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occupied_slots" ADD CONSTRAINT "occupied_slots_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occupied_slots" ADD CONSTRAINT "occupied_slots_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "slot_blocks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "slot_blocks" ADD CONSTRAINT "slot_blocks_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "slot_blocks" ADD CONSTRAINT "slot_blocks_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Added by hand: every taken hour belongs to exactly one booking OR one owner block.
ALTER TABLE "occupied_slots" ADD CONSTRAINT "occupied_slots_one_owner_check"
  CHECK (("bookingId" IS NULL) <> ("blockId" IS NULL));

-- Added by hand: hours are 0-29 (24-29 = after midnight on the same business date).
ALTER TABLE "occupied_slots" ADD CONSTRAINT "occupied_slots_hour_check"
  CHECK ("hour" BETWEEN 0 AND 29);
