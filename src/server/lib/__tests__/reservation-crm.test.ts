import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db, sendCrmLead, pendingAfter } = vi.hoisted(() => ({
  db: {
    reservationCrmSync: { createMany: vi.fn(), updateMany: vi.fn(), update: vi.fn(), delete: vi.fn(), findMany: vi.fn() },
    reservation: { findUnique: vi.fn(), findMany: vi.fn() },
    paymentLink: { findUnique: vi.fn() },
  },
  sendCrmLead: vi.fn(),
  pendingAfter: [] as (() => Promise<void>)[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => Promise<void>) => pendingAfter.push(fn) }));
vi.mock("../db", () => ({ db }));
vi.mock("../crm", async (original) => ({
  ...(await original<typeof import("../crm")>()),
  isCrmConfigured: () => true,
  sendCrmLead,
}));

import { crmPhone } from "../crm";
import { notifyReservationPaid, retryPaidReservations, syncPaidReservation } from "../reservation-crm";

const reservation = {
  status: "PAID",
  paymentLinkId: null as string | null,
  referenceCode: "LIH-2026-0001",
  travelDate: new Date("2027-01-15T00:00:00Z"),
  adults: 2,
  children: 0,
  currency: "USD",
  paymentCurrency: null,
  totalAmount: 90,
  customDescEs: null,
  client: { firstName: "Ana", lastName: "Pérez", email: "ana@example.com", phone: "+51 999 888 777" },
  tour: { nameEs: "Machu Picchu" },
  departure: null,
};

describe("aviso de reservas pagadas al CRM", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.reservationCrmSync.updateMany.mockResolvedValue({ count: 1 });
    db.reservation.findUnique.mockResolvedValue(reservation);
    db.reservation.findMany.mockResolvedValue([]);
    sendCrmLead.mockResolvedValue({ ok: true });
  });
  afterEach(() => {
    vi.resetAllMocks();
    pendingAfter.length = 0;
  });

  it("envía exactamente los campos acordados y marca SENT", async () => {
    await syncPaidReservation("r1");
    expect(sendCrmLead).toHaveBeenCalledWith({
      nombre: "Ana Pérez",
      telefono: "51999888777",
      email: "ana@example.com",
      destino: "Machu Picchu",
      fecha_salida: "2027-01-15",
      adultos: 2,
      ninos: 0,
      mensaje: "PAGADO - reserva LIH-2026-0001 - USD 90.00",
    });
    expect(db.reservationCrmSync.update.mock.calls[0][0].data).toMatchObject({ status: "SENT", error: null });
  });

  it("no envía si ya se envió o lo está enviando otro proceso", async () => {
    db.reservationCrmSync.updateMany.mockResolvedValue({ count: 0 });
    await syncPaidReservation("r1");
    expect(sendCrmLead).not.toHaveBeenCalled();
  });

  it("guarda el error y libera el turno para poder reintentar", async () => {
    sendCrmLead.mockResolvedValue({ ok: false, error: "HTTP 500" });
    await syncPaidReservation("r1");
    expect(db.reservationCrmSync.update.mock.calls[0][0].data).toMatchObject({
      status: "FAILED",
      error: "HTTP 500",
      lockedUntil: null,
    });
  });

  it("encola antes de responder y envía después", async () => {
    await notifyReservationPaid("r1");
    expect(db.reservationCrmSync.createMany).toHaveBeenCalledWith({ data: [{ reservationId: "r1" }], skipDuplicates: true });
    expect(sendCrmLead).not.toHaveBeenCalled();
    await pendingAfter[0]();
    expect(sendCrmLead).toHaveBeenCalledTimes(1);
  });

  it("nunca lanza aunque falle la base", async () => {
    db.reservationCrmSync.createMany.mockRejectedValue(new Error("tabla inexistente"));
    db.reservationCrmSync.findMany.mockRejectedValue(new Error("tabla inexistente"));
    await expect(notifyReservationPaid("r1")).resolves.toBeUndefined();
    await expect(retryPaidReservations()).resolves.toBeUndefined();
  });

  it("no avisa PAGADO si la reserva se canceló antes del envío", async () => {
    db.reservation.findUnique.mockResolvedValue({ ...reservation, status: "CANCELLED" });
    await syncPaidReservation("r1");
    expect(sendCrmLead).not.toHaveBeenCalled();
    expect(db.reservationCrmSync.delete).toHaveBeenCalled();
  });

  it("toma la fecha del link de pago cuando la reserva no la tiene", async () => {
    db.reservation.findUnique.mockResolvedValue({ ...reservation, travelDate: null, paymentLinkId: "l1" });
    db.paymentLink.findUnique.mockResolvedValue({ departureDate: new Date("2027-02-10T00:00:00Z") });
    await syncPaidReservation("r1");
    expect(sendCrmLead.mock.calls[0][0].fecha_salida).toBe("2027-02-10");
  });

  it("el cron encola las reservas pagadas que se quedaron sin fila", async () => {
    db.reservation.findMany.mockResolvedValue([{ id: "r9" }]);
    db.reservationCrmSync.findMany.mockResolvedValue([{ reservationId: "r9" }]);
    await retryPaidReservations();
    expect(db.reservationCrmSync.createMany).toHaveBeenCalledWith({ data: [{ reservationId: "r9" }], skipDuplicates: true });
    expect(sendCrmLead).toHaveBeenCalledTimes(1);
  });

  it("el cron reintenta los pendientes", async () => {
    db.reservationCrmSync.findMany.mockResolvedValue([{ reservationId: "r1" }, { reservationId: "r2" }]);
    await retryPaidReservations();
    expect(sendCrmLead).toHaveBeenCalledTimes(2);
  });
});

describe("crmPhone", () => {
  it.each([
    ["+51 999 888 777", "51999888777"],
    ["999 888 777", "51999888777"],
    ["0051999888777", "51999888777"],
    ["+34 612 345 678", "34612345678"],
    [null, undefined],
    ["", undefined],
  ])("%s → %s", (input, expected) => expect(crmPhone(input)).toBe(expected));
});
