-- Aviso de reservas pagadas a Hub de Viajes (aditivo: no modifica tablas existentes).
-- Requiere el enum "CrmSyncStatus", creado en prisma/quote-requests.sql.
BEGIN;

CREATE TABLE "ReservationCrmSync" (
    "reservationId" TEXT NOT NULL,
    "status" "CrmSyncStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReservationCrmSync_pkey" PRIMARY KEY ("reservationId")
);

CREATE INDEX "ReservationCrmSync_status_idx" ON "ReservationCrmSync"("status");

ALTER TABLE "ReservationCrmSync" ADD CONSTRAINT "ReservationCrmSync_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
