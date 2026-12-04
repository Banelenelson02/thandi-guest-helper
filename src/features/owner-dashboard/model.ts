import type { BookingType, Room } from "../../data/rooms.ts";

export type ReservationStatus = "Reserved" | "Checked in" | "Checked out" | "Cancelled";
export type PaymentStatus = "Paid" | "Unpaid" | "Partially paid";
export type OwnerRoom = Room & { notes: string };
export type PackagePrices = Record<BookingType, number>;

export interface Guest {
  id: string;
  name: string;
  email: string;
}

export interface ReservationDraft {
  roomId: string;
  guestId: string;
  packageId: BookingType;
  date: string;
  time: string;
  guests: number;
}

export interface Interval {
  start: string;
  end: string;
}

export interface Reservation extends ReservationDraft, Interval {
  id: string;
  status: ReservationStatus;
  total: number;
  paid: number;
}

export interface DashboardData {
  rooms: OwnerRoom[];
  guests: Guest[];
  reservations: Reservation[];
  prices: PackagePrices;
  reception: { opens: string; closes: string };
}

export type WorkspaceOperation =
  | { kind: "guest"; guest: Guest }
  | { kind: "room"; room: Pick<OwnerRoom, "id" | "name" | "description" | "notes"> }
  | { kind: "settings"; settings: Pick<DashboardData, "prices" | "reception"> }
  | { kind: "reservation"; id: string; draft: ReservationDraft }
  | { kind: "status"; id: string; status: ReservationStatus }
  | { kind: "payment"; id: string; amount: number; reference: string };

export function shiftDate(date: string, days: number): string {
  const shifted = new Date(date + "T00:00:00Z");
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function bookingInterval(packageId: BookingType, date: string, time: string): Interval {
  const timestamp = Date.parse(date + "T00:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(timestamp) ||
    shiftDate(date, 0) !== date
  ) {
    throw new Error("Choose a valid arrival date.");
  }
  switch (packageId) {
    case "day":
      return { start: date + "T10:00", end: date + "T16:00" };
    case "night":
      return { start: date + "T17:00", end: shiftDate(date, 1) + "T09:00" };
    case "full":
    case "short": {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
        throw new Error("Choose an arrival time.");
      }
      if (packageId === "full") {
        return { start: date + "T" + time, end: shiftDate(date, 1) + "T" + time };
      }
      if (time < "09:00" || time > "14:00") {
        throw new Error("Short stays must start between 09:00 and 14:00 and end by 17:00.");
      }
      const endHour = String(Number(time.slice(0, 2)) + 3).padStart(2, "0");
      return { start: date + "T" + time, end: date + "T" + endHour + time.slice(2) };
    }
    default:
      throw new Error("Choose a booking package.");
  }
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function roomConflict(
  reservations: Reservation[],
  roomId: string,
  interval: Interval,
  excludeId?: string,
) {
  return reservations.find(
    (booking) =>
      booking.roomId === roomId &&
      booking.id !== excludeId &&
      (booking.status === "Reserved" || booking.status === "Checked in") &&
      overlaps(booking, interval),
  );
}

export function availableRooms(
  rooms: OwnerRoom[],
  reservations: Reservation[],
  interval: Interval,
) {
  return rooms.filter((room) => !roomConflict(reservations, room.id, interval));
}

export function paymentStatus({ total, paid }: Pick<Reservation, "total" | "paid">): PaymentStatus {
  if (paid >= total) return "Paid";
  return paid === 0 ? "Unpaid" : "Partially paid";
}

export function validateAmount(amount: number) {
  if (!Number.isFinite(amount) || amount < 0 || Number(amount.toFixed(2)) !== amount) {
    throw new Error("Enter a valid rand amount with up to two decimal places.");
  }
}

export function recordPayment(booking: Reservation, amount: number): Reservation {
  validateAmount(amount);
  if (booking.status === "Cancelled") throw new Error("This reservation was cancelled.");
  if (amount > booking.total)
    throw new Error("The amount received cannot exceed the booking total.");
  return { ...booking, paid: amount };
}

export function saveReservation(
  data: DashboardData,
  draft: ReservationDraft,
  id: string,
): Reservation {
  const previous = data.reservations.find((booking) => booking.id === id);
  if (previous && previous.status !== "Reserved")
    throw new Error("Only pending reservations can be edited.");
  if (!data.rooms.some((room) => room.id === draft.roomId)) throw new Error("Choose a room.");
  if (!data.guests.some((guest) => guest.id === draft.guestId))
    throw new Error("Choose a demo guest.");
  if (draft.guests !== 1 && draft.guests !== 2)
    throw new Error("Each room accommodates one or two guests.");
  const interval = bookingInterval(draft.packageId, draft.date, draft.time);
  if (roomConflict(data.reservations, draft.roomId, interval, id)) {
    throw new Error("This room already has a reservation during the selected time.");
  }
  const total =
    previous?.packageId === draft.packageId ? previous.total : data.prices[draft.packageId];
  return recordPayment(
    { ...draft, ...interval, id, total, paid: 0, status: "Reserved" },
    previous?.paid ?? 0,
  );
}

export function changeStatus(
  booking: Reservation,
  status: ReservationStatus,
  reservations: Reservation[],
): Reservation {
  if (booking.status === "Reserved" && status === "Cancelled") return { ...booking, status };
  if (booking.status === "Checked in" && status === "Checked out") return { ...booking, status };
  if (booking.status === "Reserved" && status === "Checked in") {
    if (
      reservations.some((other) => other.roomId === booking.roomId && other.status === "Checked in")
    ) {
      throw new Error("Check out the current guest in this room first.");
    }
    return { ...booking, status };
  }
  throw new Error("This reservation cannot move to that status.");
}

export function revenueReport(reservations: Reservation[], from: string, to: string) {
  const byDate = new Map<string, { date: string; booked: number; collected: number }>();
  let booked = 0;
  let collected = 0;
  for (const booking of reservations) {
    if (booking.status === "Cancelled" || booking.date < from || booking.date > to) continue;
    const day = byDate.get(booking.date) ?? { date: booking.date, booked: 0, collected: 0 };
    const totalCents = Math.round(booking.total * 100);
    const paidCents = Math.round(booking.paid * 100);
    day.booked += totalCents;
    day.collected += paidCents;
    byDate.set(booking.date, day);
    booked += totalCents;
    collected += paidCents;
  }
  return {
    booked: booked / 100,
    collected: collected / 100,
    outstanding: (booked - collected) / 100,
    days: [...byDate.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => ({ ...day, booked: day.booked / 100, collected: day.collected / 100 })),
  };
}
