import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { overlaps, shiftDate, type DashboardData, type Reservation } from "./model";
import { BookingList, Field, Panel, control, dateLabel } from "./ui";

type View = "Day" | "Week" | "Month";
const views: View[] = ["Day", "Week", "Month"];

export function BookingCalendar({
  today,
  data,
  open,
  create,
}: {
  today: string;
  data: DashboardData;
  open: (booking: Reservation) => void;
  create: (date: string, roomId?: string) => void;
}) {
  const [view, setView] = useState<View>("Week");
  const [date, setDate] = useState(today);
  const [room, setRoom] = useState("");
  const monthStart = date.slice(0, 7) + "-01";
  const dayOfWeek = (day: string) => (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
  const weekStart = shiftDate(date, -dayOfWeek(date));
  const monthLabel = new Intl.DateTimeFormat("en-ZA", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(monthStart + "T00:00:00Z"));
  const days =
    view === "Day"
      ? [date]
      : view === "Week"
        ? Array.from({ length: 7 }, (_, index) => shiftDate(weekStart, index))
        : Array.from({ length: 42 }, (_, index) =>
            shiftDate(monthStart, index - dayOfWeek(monthStart)),
          );

  function move(direction: number) {
    if (view === "Month") {
      const month = new Date(monthStart + "T00:00:00Z");
      month.setUTCMonth(month.getUTCMonth() + direction);
      setDate(month.toISOString().slice(0, 10));
    } else {
      setDate(shiftDate(date, direction * (view === "Week" ? 7 : 1)));
    }
  }

  function bookingsOn(day: string) {
    return data.reservations
      .filter(
        (booking) =>
          booking.status !== "Cancelled" &&
          (!room || booking.roomId === room) &&
          overlaps(booking, { start: day + "T00:00", end: shiftDate(day, 1) + "T00:00" }),
      )
      .sort((a, b) => a.start.localeCompare(b.start));
  }

  return (
    <Panel
      title={
        view === "Month"
          ? monthLabel
          : view === "Week"
            ? `${dateLabel(weekStart)} to ${dateLabel(shiftDate(weekStart, 6))}`
            : dateLabel(date)
      }
    >
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="flex gap-1" aria-label="Calendar period">
          <Button
            aria-label="Previous period"
            variant="secondary"
            className="size-11"
            size="icon"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button variant="secondary" className="min-h-11" onClick={() => setDate(today)}>
            Today
          </Button>
          <Button
            aria-label="Next period"
            variant="secondary"
            className="size-11"
            size="icon"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <Field label="Go to date">
          <input
            className={control}
            type="date"
            value={date}
            onChange={(event) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) setDate(event.target.value);
            }}
          />
        </Field>
        <Field label="Room">
          <select
            className={control}
            value={room}
            onChange={(event) => setRoom(event.target.value)}
          >
            <option value="">All rooms</option>
            {data.rooms.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div
        className="mb-4 flex gap-1 rounded-lg border border-white/10 bg-neutral-950 p-1 sm:w-fit"
        aria-label="Calendar view"
      >
        {views.map((item) => (
          <Button
            key={item}
            aria-pressed={view === item}
            className="min-h-11 flex-1"
            variant={view === item ? "default" : "ghost"}
            onClick={() => setView(item)}
          >
            {item}
          </Button>
        ))}
      </div>
      {view === "Month" ? (
        <div className="grid grid-cols-7 gap-1">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
            <span
              key={day}
              className="py-2 text-center text-[0.65rem] font-medium text-neutral-400 sm:text-xs"
            >
              {day}
            </span>
          ))}
          {days.map((day) => {
            const count = bookingsOn(day).length;
            return (
              <button
                key={day}
                type="button"
                aria-label={`${dateLabel(day)}, ${count} reservations`}
                aria-current={day === today ? "date" : undefined}
                onClick={() => {
                  setDate(day);
                  setView("Day");
                }}
                className={`flex min-h-12 min-w-0 flex-col items-center justify-center rounded-md border text-sm font-medium transition-colors hover:bg-gold/15 focus-visible:outline-2 focus-visible:outline-gold sm:min-h-16 ${day === today ? "border-gold/60" : "border-white/10"} ${day.slice(0, 7) === date.slice(0, 7) ? "bg-neutral-950 text-white" : "text-neutral-500"}`}
              >
                {Number(day.slice(8))}
                {count > 0 && (
                  <span className="rounded-full bg-gold/15 px-1.5 text-[0.65rem] text-gold-light">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-white/10">
          {days.map((day) => (
            <section key={day} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-semibold">
                  {dateLabel(day)}
                  {day === today && (
                    <span className="ml-2 font-sans text-xs text-gold-light">Today</span>
                  )}
                </h3>
                <Button
                  className="min-h-11"
                  variant="secondary"
                  onClick={() => create(day, room || undefined)}
                  aria-label={`Add reservation for ${dateLabel(day)}`}
                >
                  <Plus /> Add
                </Button>
              </div>
              <BookingList
                bookings={bookingsOn(day)}
                data={data}
                open={open}
                empty="No bookings scheduled."
              />
            </section>
          ))}
        </div>
      )}
    </Panel>
  );
}
