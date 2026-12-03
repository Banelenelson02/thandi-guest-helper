import type { ReactNode } from "react";
import { BOOKING_TYPES } from "@/data/rooms";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { poolAccessStatus } from "../../../supabase/functions/thandi-chat/pool-policy.mjs";
import { paymentStatus, type DashboardData, type Reservation } from "./model";

export const control =
  "min-h-11 w-full min-w-0 rounded-md border border-white/15 bg-neutral-950 px-3 py-2 text-sm font-medium text-white [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-gold";
export const money = (amount: number) =>
  "R" + amount.toLocaleString("en-ZA", { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat("en-ZA", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export const dateLabel = (date: string) => dateFormatter.format(new Date(date + "T00:00:00Z"));
export const stayLabel = (timestamp: string) =>
  dateLabel(timestamp.slice(0, 10)) + ", " + timestamp.slice(11);
export const bookingName = (id: Reservation["packageId"]) =>
  BOOKING_TYPES.find((pkg) => pkg.id === id)?.label;

export function poolLabel(id: Reservation["packageId"]) {
  const access = poolAccessStatus(id);
  if (access === "daytime_only") return "Pool access during permitted daytime hours only.";
  return access === "closed"
    ? "The pool is closed at night."
    : "Pool access is excluded from Short Stay.";
}

export function Panel({
  children,
  title,
  action,
}: {
  children: ReactNode;
  title?: string;
  action?: ReactNode;
}) {
  return (
    <Card className="min-w-0 border-white/10 bg-neutral-900 p-4 shadow-none sm:p-6">
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </Card>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

export function Status({ value }: { value: string }) {
  const green = ["Available", "Paid", "Checked out"].includes(value);
  const gold = ["Reserved", "Partially paid", "Occupied", "Checked in"].includes(value);
  return (
    <Badge
      variant="outline"
      className={
        green
          ? "border-emerald-400/25 text-emerald-300"
          : gold
            ? "border-gold/30 text-gold-light"
            : "border-white/15 text-neutral-300"
      }
    >
      {value}
    </Badge>
  );
}

export function BookingList({
  bookings,
  data,
  open,
  empty = "No reservations to show.",
}: {
  bookings: Reservation[];
  data: DashboardData;
  open: (booking: Reservation) => void;
  empty?: string;
}) {
  if (!bookings.length) return <p className="py-3 text-sm text-neutral-400">{empty}</p>;
  return (
    <ul className="divide-y divide-white/10">
      {bookings.map((booking) => (
        <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0 flex-1 basis-40">
            <p className="break-words font-medium">
              {data.guests.find((guest) => guest.id === booking.guestId)?.name}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-neutral-400">
              {data.rooms.find((room) => room.id === booking.roomId)?.name} ·{" "}
              {bookingName(booking.packageId)}
              <br />
              {stayLabel(booking.start)} to {stayLabel(booking.end)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Status value={booking.status} />
            {booking.status !== "Cancelled" && <Status value={paymentStatus(booking)} />}
            <Button
              type="button"
              variant="outline"
              className="min-h-11 border-white/15 bg-transparent"
              onClick={() => open(booking)}
              aria-label={`View ${booking.id}`}
            >
              View
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
