import { BOOKING_TYPES, ROOMS } from "@/data/rooms";
import {
  recordPayment,
  saveReservation,
  shiftDate,
  type DashboardData,
  type PackagePrices,
  type ReservationDraft,
  type ReservationStatus,
} from "./model";

export function createEmptyDashboard(): DashboardData {
  return {
    rooms: ROOMS.map((room) => ({ ...room, notes: "" })),
    prices: Object.fromEntries(BOOKING_TYPES.map(({ id, price }) => [id, price])) as PackagePrices,
    reception: { opens: "09:00", closes: "17:00" },
    guests: [],
    reservations: [],
  };
}

export function createMockDashboard(today: string): DashboardData {
  const data = createEmptyDashboard();
  data.guests = [
    "Lerato Demo",
    "Sipho Example",
    "Naledi Sample",
    "Thabo Fiction",
    "Zinhle Test",
  ].map((name, index) => ({
    id: `guest-${index + 1}`,
    name,
    email: `demo${index + 1}@example.test`,
  }));
  const examples: Array<
    [number, number, number, ReservationDraft["packageId"], string, ReservationStatus, number]
  > = [
    [-5, 4, 5, "full", "10:00", "Checked out", 625],
    [-2, 5, 4, "night", "", "Checked out", 450],
    [-1, 1, 1, "night", "", "Checked in", 450],
    [0, 2, 2, "day", "", "Reserved", 150],
    [0, 2, 3, "night", "", "Reserved", 0],
    [0, 3, 4, "short", "10:30", "Reserved", 200],
    [1, 4, 5, "full", "10:00", "Reserved", 0],
    [2, 1, 1, "day", "", "Reserved", 350],
  ];
  examples.forEach(([offset, room, guest, packageId, time, status, paid], index) => {
    const reservation = saveReservation(
      data,
      {
        roomId: `room-${room}`,
        guestId: `guest-${guest}`,
        packageId,
        date: shiftDate(today, offset),
        time,
        guests: 2,
      },
      `demo-${index + 1}`,
    );
    data.reservations.push({ ...recordPayment(reservation, paid), status });
  });
  return data;
}
