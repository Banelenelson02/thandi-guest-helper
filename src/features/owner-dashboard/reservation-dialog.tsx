import { useState, type FormEvent } from "react";
import { BOOKING_TYPES } from "@/data/rooms";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  bookingInterval,
  changeStatus,
  paymentStatus,
  recordPayment,
  saveReservation,
  type DashboardData,
  type Reservation,
  type ReservationDraft,
  type ReservationStatus,
  type WorkspaceOperation,
} from "./model";
import { Field, Status, bookingName, control, money, poolLabel, stayLabel } from "./ui";

interface Props {
  data: DashboardData;
  booking?: Reservation;
  initialDate: string;
  initialRoom?: string;
  initialGuest?: string;
  payment?: boolean;
  close: () => void;
  commit: (booking: Reservation, operation: WorkspaceOperation) => Promise<void>;
}

export function ReservationDialog({
  data,
  booking,
  initialDate,
  initialRoom,
  initialGuest,
  payment,
  close,
  commit,
}: Props) {
  const [mode, setMode] = useState(booking ? (payment ? "payment" : "details") : "edit");
  const [error, setError] = useState("");
  const [packageId, setPackageId] = useState<ReservationDraft["packageId"]>(
    booking?.packageId ?? "day",
  );
  const [date, setDate] = useState(booking?.date ?? initialDate);
  const [time, setTime] = useState(booking?.time || "10:00");
  let interval;
  try {
    interval = bookingInterval(packageId, date, time);
  } catch {
    interval = undefined;
  }
  const price = booking?.packageId === packageId ? booking.total : data.prices[packageId];

  async function apply(operation: WorkspaceOperation, update: () => Reservation) {
    try {
      await commit(update(), operation);
      if (operation.kind === "reservation") show("details");
      else close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to update this reservation.");
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const draft = {
      date,
      time,
      packageId,
      roomId: String(values.get("room")),
      guestId: String(values.get("guest")),
      guests: Number(values.get("guests")),
    };
    const id = booking?.id ?? crypto.randomUUID();
    void apply({ kind: "reservation", id, draft }, () => saveReservation(data, draft, id));
  }

  function updateStatus(status: ReservationStatus) {
    if (booking) {
      void apply({ kind: "status", id: booking.id, status }, () =>
        changeStatus(booking, status, data.reservations),
      );
    }
  }

  function show(next: string) {
    setError("");
    setMode(next);
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] overflow-y-auto rounded-xl border-white/15 bg-neutral-900">
        <DialogTitle className="text-3xl font-semibold">
          {mode === "payment"
            ? "Record payment"
            : mode === "edit"
              ? booking
                ? "Edit reservation"
                : "New reservation"
              : "Reservation details"}
        </DialogTitle>
        <DialogDescription className="text-neutral-300">
          Use fictional guest information in this prototype.
        </DialogDescription>
        {mode === "edit" && (
          <form onSubmit={save} className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Room">
                <select
                  className={control}
                  name="room"
                  defaultValue={booking?.roomId ?? initialRoom}
                >
                  {data.rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Demo guest">
                <select
                  className={control}
                  name="guest"
                  defaultValue={booking?.guestId ?? initialGuest}
                >
                  {data.guests.map((guest) => (
                    <option key={guest.id} value={guest.id}>
                      {guest.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Package">
                <select
                  className={control}
                  value={packageId}
                  onChange={(event) =>
                    setPackageId(event.target.value as ReservationDraft["packageId"])
                  }
                >
                  {BOOKING_TYPES.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Guests">
                <select className={control} name="guests" defaultValue={booking?.guests ?? 1}>
                  <option value="1">1 guest</option>
                  <option value="2">2 guests</option>
                </select>
              </Field>
              <Field label="Arrival date">
                <input
                  className={control}
                  type="date"
                  required
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </Field>
              {(packageId === "short" || packageId === "full") && (
                <Field label="Arrival time">
                  <input
                    className={control}
                    type="time"
                    required
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    min={packageId === "short" ? "09:00" : undefined}
                    max={packageId === "short" ? "14:00" : undefined}
                  />
                </Field>
              )}
            </div>
            <div className="rounded-lg border border-gold/20 bg-gold/5 p-3 text-sm leading-relaxed">
              <p className="font-semibold text-gold-light">{money(price)}</p>
              {interval && (
                <p>
                  {stayLabel(interval.start)} to {stayLabel(interval.end)}
                </p>
              )}
              <p className="text-neutral-300">{poolLabel(packageId)}</p>
            </div>
            <Button className="min-h-11" type="submit">
              Save reservation
            </Button>
          </form>
        )}
        {booking && mode === "payment" && (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const amount = Number(values.get("received"));
              const reference = String(values.get("reference")).trim();
              void apply({ kind: "payment", id: booking.id, amount, reference }, () =>
                recordPayment(booking, amount),
              );
            }}
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Booking total {money(booking.total)}</span>
              <Status value={paymentStatus(booking)} />
            </div>
            <Field label="Total amount received (R)">
              <input
                className={control}
                name="received"
                type="number"
                step="0.01"
                min="0"
                max={booking.total}
                defaultValue={booking.paid}
                required
              />
            </Field>
            <Field label="Payment reference or correction reason">
              <input className={control} name="reference" maxLength={120} required />
            </Field>
            <Button className="min-h-11" type="submit">
              Save payment record
            </Button>
          </form>
        )}
        {booking && mode === "details" && (
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <Status value={booking.status} />
              {booking.status !== "Cancelled" && <Status value={paymentStatus(booking)} />}
            </div>
            <div className="space-y-1 text-sm leading-relaxed">
              <p className="font-semibold">
                {data.guests.find((guest) => guest.id === booking.guestId)?.name}
              </p>
              <p>
                {data.rooms.find((room) => room.id === booking.roomId)?.name} ·{" "}
                {bookingName(booking.packageId)} · {booking.guests}{" "}
                {booking.guests === 1 ? "guest" : "guests"}
              </p>
              <p>
                {stayLabel(booking.start)} to {stayLabel(booking.end)}
              </p>
              <p>
                {money(booking.paid)} received of {money(booking.total)}
              </p>
              <p className="text-neutral-300">{poolLabel(booking.packageId)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {booking.status === "Reserved" && (
                <>
                  <Button className="min-h-11" onClick={() => updateStatus("Checked in")}>
                    Check in
                  </Button>
                  <Button className="min-h-11" variant="secondary" onClick={() => show("edit")}>
                    Edit
                  </Button>
                  <Button className="min-h-11" variant="secondary" onClick={() => show("cancel")}>
                    Cancel reservation
                  </Button>
                </>
              )}
              {booking.status === "Checked in" && (
                <Button className="min-h-11" onClick={() => updateStatus("Checked out")}>
                  Check out
                </Button>
              )}
              {booking.status !== "Cancelled" && (
                <Button className="min-h-11" variant="secondary" onClick={() => show("payment")}>
                  Record payment
                </Button>
              )}
            </div>
          </div>
        )}
        {booking && mode === "cancel" && (
          <div className="grid gap-4">
            <p className="text-sm">Cancel this reservation and release its time slot?</p>
            <div className="flex flex-wrap gap-2">
              <Button
                className="min-h-11"
                variant="destructive"
                onClick={() => updateStatus("Cancelled")}
              >
                Confirm cancellation
              </Button>
              <Button className="min-h-11" variant="secondary" onClick={() => show("details")}>
                Keep reservation
              </Button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-red-300">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
