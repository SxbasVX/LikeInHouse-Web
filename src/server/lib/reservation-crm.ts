import "server-only";
import { after } from "next/server";
import type { Client, Reservation, ReservationCrmSync, Tour, TourDeparture } from "@prisma/client";
import { db } from "./db";
import { crmPhone, isCrmConfigured, sendCrmLead, type CrmLead } from "./crm";

/**
 * Avisa a Hub de Viajes cuando una reserva queda pagada.
 *
 * `ReservationCrmSync` tiene una fila por reserva: es lo que garantiza que se
 * envíe una sola vez aunque el pago se confirme por dos vías (cobro + webhook),
 * y lo que permite reintentar los envíos fallidos desde el cron.
 *
 * Nada de aquí lanza: el pago ya se registró y un CRM caído no puede afectarlo.
 */

const LOCK_MS = 2 * 60 * 1000;
const RETRY_BATCH = 5;
// Las reservas anteriores a esta integración no se envían al CRM.
const INTEGRATION_START = new Date("2026-12-31T05:00:00Z");

type PaidReservation = Pick<
  Reservation,
  "referenceCode" | "travelDate" | "adults" | "children" | "currency" | "paymentCurrency" | "totalAmount" | "customDescEs"
> & {
  client: Pick<Client, "firstName" | "lastName" | "email" | "phone">;
  tour: Pick<Tour, "nameEs">;
  departure: Pick<TourDeparture, "departureDate"> | null;
};

export function buildPaidReservationLead(r: PaidReservation, linkDate?: Date | null): CrmLead {
  const date = r.departure?.departureDate ?? r.travelDate ?? linkDate;
  return {
    nombre: `${r.client.firstName} ${r.client.lastName}`.trim(),
    telefono: crmPhone(r.client.phone),
    email: r.client.email,
    destino: r.customDescEs || r.tour.nameEs,
    fecha_salida: date?.toISOString().slice(0, 10),
    adultos: r.adults,
    ninos: r.children,
    mensaje: `PAGADO - reserva ${r.referenceCode} - ${r.paymentCurrency || r.currency} ${Number(r.totalAmount).toFixed(2)}`,
  };
}

/** Envía una reserva ya encolada, si nadie más la envió ni la está enviando. */
export async function syncPaidReservation(reservationId: string): Promise<void> {
  try {
    const now = new Date();
    // Tomar el turno de forma atómica: sólo un proceso obtiene count = 1
    const claim = await db.reservationCrmSync.updateMany({
      where: {
        reservationId,
        status: { not: "SENT" },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
      },
      data: { lockedUntil: new Date(now.getTime() + LOCK_MS) },
    });
    if (claim.count === 0) return;

    const reservation = await db.reservation.findUnique({
      where: { id: reservationId },
      include: { client: true, tour: { select: { nameEs: true } }, departure: { select: { departureDate: true } } },
    });
    if (!reservation) return;
    // Se canceló antes de poder enviarla: ya no corresponde avisar "PAGADO"
    if (reservation.status !== "PAID" && reservation.status !== "COMPLETED") {
      await db.reservationCrmSync.delete({ where: { reservationId } });
      return;
    }

    // En los links de pago la fecha del viaje vive en el link, no en la reserva
    const link = reservation.paymentLinkId
      ? await db.paymentLink.findUnique({ where: { id: reservation.paymentLinkId }, select: { departureDate: true } })
      : null;

    const result = await sendCrmLead(buildPaidReservationLead(reservation, link?.departureDate));
    await db.reservationCrmSync.update({
      where: { reservationId },
      data: result.ok
        ? { status: "SENT", error: null, syncedAt: new Date(), lockedUntil: null, attempts: { increment: 1 } }
        : {
            status: result.disabled ? "DISABLED" : "FAILED",
            error: result.error,
            lockedUntil: null,
            attempts: { increment: result.disabled ? 0 : 1 },
          },
    });
  } catch (error) {
    console.error("[CRM] No se pudo avisar la reserva pagada:", reservationId, error);
  }
}

/**
 * Llamar justo después de marcar una reserva como PAID. Deja el envío anotado en
 * la base antes de responder y lo ejecuta después de la respuesta, así el
 * viajero no espera al CRM.
 */
export async function notifyReservationPaid(reservationId: string): Promise<void> {
  try {
    await db.reservationCrmSync.createMany({ data: [{ reservationId }], skipDuplicates: true });
    after(() => syncPaidReservation(reservationId));
  } catch (error) {
    console.error("[CRM] No se pudo encolar la reserva pagada:", reservationId, error);
  }
}

/**
 * Reintenta los avisos pendientes o fallidos, y rescata las reservas pagadas que
 * no llegaron a encolarse. Lo llaman los cron diarios.
 */
export async function retryPaidReservations(): Promise<void> {
  if (!isCrmConfigured()) return;
  try {
    const missed = await db.reservation.findMany({
      where: { status: "PAID", crmSync: null, createdAt: { gte: INTEGRATION_START } },
      select: { id: true },
    });
    if (missed.length > 0) {
      await db.reservationCrmSync.createMany({ data: missed.map((r) => ({ reservationId: r.id })), skipDuplicates: true });
    }

    const pending: Pick<ReservationCrmSync, "reservationId">[] = await db.reservationCrmSync.findMany({
      where: { status: { not: "SENT" } },
      orderBy: { updatedAt: "asc" },
      take: RETRY_BATCH,
      select: { reservationId: true },
    });
    for (const { reservationId } of pending) await syncPaidReservation(reservationId);
  } catch (error) {
    console.error("[CRM] Falló el reintento de reservas pagadas:", error);
  }
}
