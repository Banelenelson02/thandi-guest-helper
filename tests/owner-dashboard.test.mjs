import test from "node:test";
import assert from "node:assert/strict";
import {
  availableRooms,
  bookingInterval,
  changeStatus,
  paymentStatus,
  recordPayment,
  revenueReport,
  roomConflict,
  saveReservation,
} from "../src/features/owner-dashboard/model.ts";

const date = "2026-12-31";
const draft = { roomId: "room-1", guestId: "guest-1", packageId: "day", date, time: "", guests: 2 };
function fixture() {
  return {
    rooms: ["room-1", "room-2"].map((id) => ({ id })),
    guests: [{ id: "guest-1" }],
    reservations: [],
    prices: { short: 200, day: 350, night: 450, full: 625 },
    reception: { opens: "09:00", closes: "17:00" },
  };
}
function reserve(data, fields = {}, id = "booking-1") {
  return saveReservation(data, { ...draft, ...fields }, id);
}

test("booking packages enforce fixed hours and handle overnight and year rollover", () => {
  assert.deepEqual(bookingInterval("day", date, ""), {
    start: date + "T10:00",
    end: date + "T16:00",
  });
  assert.deepEqual(bookingInterval("night", date, ""), {
    start: date + "T17:00",
    end: "2027-01-01T09:00",
  });
  assert.deepEqual(bookingInterval("full", date, "13:15"), {
    start: date + "T13:15",
    end: "2027-01-01T13:15",
  });
  assert.deepEqual(bookingInterval("short", date, "09:30"), {
    start: date + "T09:30",
    end: date + "T12:30",
  });
  assert.equal(bookingInterval("short", date, "14:00").end, date + "T17:00");
  assert.throws(() => bookingInterval("short", date, "08:59"), /Short stays/);
  assert.throws(() => bookingInterval("short", date, "14:01"), /Short stays/);
  assert.throws(() => bookingInterval("full", date, "25:00"), /arrival time/);
  assert.throws(() => bookingInterval("day", "2026-02-30", ""), /arrival date/);
});

test("overlaps are blocked for the same room, including across midnight", () => {
  const data = fixture();
  data.reservations.push(reserve(data, { packageId: "full", time: "17:00" }));
  assert.throws(() => reserve(data, { date: "2027-01-01" }, "other"), /already has a reservation/);
  assert.doesNotThrow(() => reserve(data, { date: "2027-01-01", roomId: "room-2" }, "other"));
  assert.doesNotThrow(() => reserve(data, { packageId: "full", time: "17:00" }));
});

test("a room can be reserved repeatedly on the same day with adjacent times", () => {
  const data = fixture();
  data.reservations.push(reserve(data, { packageId: "short", time: "09:00" }));
  assert.throws(
    () => reserve(data, { packageId: "short", time: "11:59" }, "second"),
    /already has a reservation/,
  );
  data.reservations.push(reserve(data, { packageId: "short", time: "12:00" }, "second"));
  assert.doesNotThrow(() => reserve(data, { packageId: "night" }, "third"));
  assert.throws(() => reserve(data, { guests: 3 }, "third"), /one or two guests/);
});

test("availability follows active reservations and cancellations release the room", () => {
  const data = fixture();
  const booking = reserve(data);
  const checkedIn = changeStatus(booking, "Checked in", []);
  assert.equal(roomConflict([checkedIn], "room-1", booking)?.id, booking.id);
  assert.deepEqual(
    availableRooms(data.rooms, [checkedIn], booking).map(({ id }) => id),
    ["room-2"],
  );
  const cancelled = changeStatus(booking, "Cancelled", []);
  assert.equal(availableRooms(data.rooms, [cancelled], booking).length, 2);
  const checkedOut = changeStatus(checkedIn, "Checked out", []);
  assert.equal(availableRooms(data.rooms, [checkedOut], booking).length, 2);
  assert.throws(
    () => changeStatus(booking, "Checked in", [{ ...checkedIn, id: "another" }]),
    /Check out/,
  );
  assert.throws(() => changeStatus(cancelled, "Checked in", []), /cannot move/);
});

test("pricing uses package rates and preserves the reserved price on edits to the same package", () => {
  const data = fixture();
  assert.equal(reserve(data, { packageId: "short", time: "10:00" }).total, 200);
  assert.equal(reserve(data).total, 350);
  assert.equal(reserve(data, { packageId: "night" }).total, 450);
  assert.equal(reserve(data, { packageId: "full", time: "10:00" }).total, 625);
  data.reservations.push(reserve(data));
  data.prices.day = 399.99;
  assert.equal(reserve(data, { guests: 1 }).total, 350);
  assert.equal(reserve(data, { packageId: "night" }).total, 450);
  assert.equal(reserve(data, { roomId: "room-2" }, "new").total, 399.99);
});

test("payments distinguish unpaid, partial and paid and reject invalid amounts", () => {
  const booking = reserve(fixture());
  assert.equal(paymentStatus(booking), "Unpaid");
  assert.equal(paymentStatus(recordPayment(booking, 50.01)), "Partially paid");
  assert.equal(paymentStatus(recordPayment(booking, 350)), "Paid");
  for (const amount of [-1, 350.01, NaN, 1.005])
    assert.throws(() => recordPayment(booking, amount));
  assert.throws(() => recordPayment(changeStatus(booking, "Cancelled", []), 10), /cancelled/);
});

test("revenue uses inclusive arrival dates, excludes cancellations, and rounds in cents", () => {
  const data = fixture();
  const day = recordPayment(reserve(data), 100.01);
  const night = recordPayment(reserve(data, { packageId: "night" }, "night"), 250.02);
  const outsideDate = recordPayment(reserve(data, { date: "2027-01-01" }, "later"), 350);
  const cancelled = changeStatus(
    recordPayment(reserve(data, { roomId: "room-2" }, "cancel"), 350),
    "Cancelled",
    [],
  );
  const reservations = [day, night, outsideDate, cancelled];
  assert.deepEqual(revenueReport(reservations, date, date), {
    booked: 800,
    collected: 350.03,
    outstanding: 449.97,
    days: [{ date, booked: 800, collected: 350.03 }],
  });
  assert.equal(revenueReport(reservations, date, "2027-01-01").collected, 700.03);
});
