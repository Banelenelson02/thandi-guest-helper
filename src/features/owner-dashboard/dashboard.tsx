import { useEffect, useRef, useState } from "react";
import {
  BedDouble,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  Plus,
  Settings2,
  UsersRound,
  Wallet,
} from "lucide-react";
import { todaySA } from "../../../shared/booking.mjs";
import { Button } from "@/components/ui/button";
import { BookingCalendar } from "./calendar";
import { createMockDashboard } from "./mock-service";
import {
  availableRooms,
  paymentStatus,
  revenueReport,
  shiftDate,
  type DashboardData,
  type WorkspaceOperation,
  type OwnerRoom,
  type Reservation,
} from "./model";
import { GuestDirectory, RoomCards, RoomEditor, Settings } from "./property";
import { ReservationDialog } from "./reservation-dialog";
import { Metrics, RevenueReports } from "./reports";
import { BookingList, Field, Panel, Status, control, dateLabel, money } from "./ui";

const sections = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Rooms", icon: BedDouble },
  { label: "Reservations", icon: ClipboardList },
  { label: "Calendar", icon: CalendarDays },
  { label: "Guests", icon: UsersRound },
  { label: "Payments", icon: Wallet },
  { label: "Reports", icon: ChartNoAxesCombined },
  { label: "Settings", icon: Settings2 },
] as const;

type Section = (typeof sections)[number]["label"];
type ReservationModal = {
  id?: string;
  date?: string;
  room?: string;
  guest?: string;
  payment?: boolean;
};

function updateRecord<T extends { id: string }>(items: T[], record: T): T[] {
  if (!items.some((item) => item.id === record.id)) return [...items, record];
  return items.map((item) => (item.id === record.id ? record : item));
}

function ReservationRegister({
  data,
  open,
  payments,
}: {
  data: DashboardData;
  open: (booking: Reservation) => void;
  payments?: boolean;
}) {
  const [filter, setFilter] = useState("All statuses");
  const statusOptions = payments
    ? ["Paid", "Unpaid", "Partially paid"]
    : ["Reserved", "Checked in", "Checked out", "Cancelled"];
  const bookings = data.reservations
    .filter(
      (booking) =>
        (!payments || booking.status !== "Cancelled") &&
        (filter === "All statuses" ||
          filter === (payments ? paymentStatus(booking) : booking.status)),
    )
    .sort((a, b) => b.start.localeCompare(a.start));

  return (
    <Panel
      title={payments ? "Payment register" : "Reservation register"}
      action={
        <Field label={payments ? "Payment status" : "Reservation status"}>
          <select
            className={control}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option>All statuses</option>
            {statusOptions.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </Field>
      }
    >
      {payments ? (
        <ul className="divide-y divide-white/10">
          {bookings.map((booking) => (
            <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-medium">
                  {data.guests.find((guest) => guest.id === booking.guestId)?.name}
                </p>
                <p className="mt-1 text-xs text-neutral-400">
                  {data.rooms.find((room) => room.id === booking.roomId)?.name} ·{" "}
                  {dateLabel(booking.date)}
                </p>
                <p className="mt-1 text-sm tabular-nums">
                  {money(booking.paid)} received of {money(booking.total)}
                </p>
              </div>
              <Status value={paymentStatus(booking)} />
              <Button variant="secondary" className="min-h-11" onClick={() => open(booking)}>
                Record payment
              </Button>
            </li>
          ))}
          {!bookings.length && (
            <li className="py-3 text-sm text-neutral-400">No payments match this filter.</li>
          )}
        </ul>
      ) : (
        <BookingList bookings={bookings} data={data} open={open} />
      )}
    </Panel>
  );
}

export function OwnerDashboard({
  initialData,
  persist,
  signOut,
}: {
  initialData?: DashboardData;
  persist?: (operation: WorkspaceOperation) => Promise<DashboardData>;
  signOut?: () => Promise<void>;
} = {}) {
  const [now, setNow] = useState(() => new Date());
  const today = todaySA(now);
  const [data, setData] = useState<DashboardData>(() => initialData ?? createMockDashboard(today));
  const [section, setSection] = useState<Section>("Overview");
  const [modal, setModal] = useState<ReservationModal | null>(null);
  const [room, setRoom] = useState<OwnerRoom | null>(null);
  const [notice, setNotice] = useState("");
  const saving = useRef(false);
  async function save(operation: WorkspaceOperation, next: DashboardData, message: string) {
    if (saving.current) throw new Error("A save is already in progress.");
    saving.current = true;
    try {
      setData(persist ? await persist(operation) : next);
      setNotice(message);
    } finally {
      saving.current = false;
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const saNow = new Date(now.getTime() + 7_200_000);
  const start = saNow.toISOString().slice(0, 16);
  const end = new Date(saNow.getTime() + 60_000).toISOString().slice(0, 16);
  const openRooms = availableRooms(data.rooms, data.reservations, { start, end });
  const occupiedIds = new Set(
    data.reservations
      .filter((booking) => booking.status === "Checked in")
      .map((booking) => booking.roomId),
  );
  const availableIds = new Set(
    openRooms.filter((item) => !occupiedIds.has(item.id)).map((item) => item.id),
  );
  const roomStatus = (id: string) =>
    occupiedIds.has(id) ? "Occupied" : availableIds.has(id) ? "Available" : "Reserved";
  const arrivals = data.reservations
    .filter((item) => item.status === "Reserved" && item.end > start)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 5);
  const lastWeek = revenueReport(data.reservations, shiftDate(today, -6), today);
  const booking = data.reservations.find((item) => item.id === modal?.id);

  function navigate(next: Section) {
    setSection(next);
    setNotice("");
  }

  function viewBooking(item: Reservation) {
    setModal({ id: item.id });
  }

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-100 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <a
        href="#owner-main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-gold focus:p-3 focus:text-black"
      >
        Skip to dashboard content
      </a>
      <aside className="sticky top-0 z-10 border-b border-white/10 bg-neutral-950 lg:h-dvh lg:border-r lg:border-b-0">
        <div className="flex items-center gap-3 px-4 py-3 lg:px-5 lg:py-6">
          <div
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-lg border border-gold/40 bg-gold/10 font-display text-xl font-semibold text-gold-light"
          >
            CC
          </div>
          <div className="min-w-0">
            <p className="font-display text-xl leading-none font-semibold text-gold-light">
              Cosy Corner
            </p>
            <p className="mt-1 text-xs font-medium text-neutral-300">Owner dashboard</p>
          </div>
        </div>
        <div className="px-4 pb-3 lg:hidden">
          <select
            aria-label="Dashboard section"
            className={control}
            value={section}
            onChange={(event) => navigate(event.target.value as Section)}
          >
            {sections.map(({ label }) => (
              <option key={label}>{label}</option>
            ))}
          </select>
        </div>
        <nav aria-label="Owner dashboard" className="hidden gap-1 px-3 lg:flex lg:flex-col lg:py-4">
          {sections.map(({ label, icon: Icon }) => (
            <button
              type="button"
              key={label}
              aria-current={section === label ? "page" : undefined}
              onClick={() => navigate(label)}
              className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg border border-transparent px-3 text-left text-sm font-medium text-neutral-300 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-gold aria-[current=page]:border-gold/20 aria-[current=page]:bg-gold/10 aria-[current=page]:text-gold-light"
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main
        id="owner-main"
        tabIndex={-1}
        className="mx-auto w-full min-w-0 max-w-[100rem] space-y-5 px-3 py-4 sm:px-6 lg:px-8 lg:py-6"
      >
        <div className="flex items-start gap-2 rounded-lg border border-gold/25 bg-gold/8 px-3 py-2.5 text-xs font-medium leading-relaxed text-gold-light">
          <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {persist
            ? "Connected test dashboard. Use fictional data only."
            : "Development prototype. Use fictional data only. Session changes reset on refresh."}
          {signOut && (
            <Button
              className="ml-auto"
              variant="secondary"
              onClick={() => {
                void signOut().catch(() => setNotice("Sign-out failed. Try again."));
              }}
            >
              Sign out
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-neutral-400">
              {dateLabel(today)} · South Africa time
            </p>
            <h1 className="mt-1 text-4xl font-semibold sm:text-5xl">{section}</h1>
          </div>
          <Button className="min-h-11" onClick={() => setModal({})}>
            <Plus /> New reservation
          </Button>
        </div>
        <div
          role="status"
          className={
            notice
              ? "rounded-lg border border-emerald-400/25 bg-emerald-400/5 px-3 py-2 text-sm text-emerald-300"
              : "sr-only"
          }
        >
          {notice}
        </div>
        {section === "Overview" && (
          <>
            <Metrics
              items={[
                {
                  label: "Available now",
                  value: String(availableIds.size),
                  detail: `of ${data.rooms.length} rooms`,
                },
                {
                  label: "Occupancy",
                  value: `${Math.round((occupiedIds.size / data.rooms.length) * 100)}%`,
                  detail: `${occupiedIds.size} checked in`,
                },
                {
                  label: "Upcoming stays",
                  value: String(
                    data.reservations.filter(
                      (item) => item.status === "Reserved" && item.end > start,
                    ).length,
                  ),
                },
                {
                  label: "Revenue collected",
                  value: money(lastWeek.collected),
                  detail: "Arrivals in the last 7 days",
                },
              ]}
            />
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <Panel
                title="Room availability"
                action={
                  <Button
                    className="min-h-11"
                    variant="secondary"
                    onClick={() => navigate("Rooms")}
                  >
                    View rooms
                  </Button>
                }
              >
                <ul className="divide-y divide-white/10">
                  {data.rooms.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-3 text-sm"
                    >
                      <span className="break-words font-medium">{item.name}</span>
                      <Status value={roomStatus(item.id)} />
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel
                title="Upcoming reservations"
                action={
                  <Button
                    className="min-h-11"
                    variant="secondary"
                    onClick={() => navigate("Calendar")}
                  >
                    Open calendar
                  </Button>
                }
              >
                <BookingList bookings={arrivals} data={data} open={viewBooking} />
              </Panel>
            </div>
          </>
        )}
        {section === "Rooms" && (
          <RoomCards
            rooms={data.rooms}
            roomStatus={roomStatus}
            create={(id) => setModal({ room: id })}
            edit={setRoom}
          />
        )}
        {section === "Reservations" && <ReservationRegister data={data} open={viewBooking} />}
        {section === "Calendar" && (
          <BookingCalendar
            today={today}
            data={data}
            open={viewBooking}
            create={(date, room) => setModal({ date, room })}
          />
        )}
        {section === "Guests" && (
          <GuestDirectory
            data={data}
            reserve={(guest) => setModal({ guest: guest.id })}
            open={viewBooking}
            save={(guest) =>
              save(
                { kind: "guest", guest },
                { ...data, guests: updateRecord(data.guests, guest) },
                "Demo guest saved.",
              )
            }
          />
        )}
        {section === "Payments" && (
          <ReservationRegister
            data={data}
            payments
            open={(item) => setModal({ id: item.id, payment: true })}
          />
        )}
        {section === "Reports" && <RevenueReports reservations={data.reservations} today={today} />}
        {section === "Settings" && (
          <Settings
            data={data}
            edit={setRoom}
            save={(settings) =>
              save({ kind: "settings", settings }, { ...data, ...settings }, "Settings saved.")
            }
          />
        )}
      </main>
      {modal && (
        <ReservationDialog
          data={data}
          booking={booking}
          initialDate={modal.date ?? today}
          initialRoom={modal.room}
          initialGuest={modal.guest}
          payment={modal.payment}
          close={() => setModal(null)}
          commit={async (item, operation) => {
            await save(
              operation,
              { ...data, reservations: updateRecord(data.reservations, item) },
              booking ? "Reservation updated." : "Reservation created.",
            );
            if (!booking) setModal({ id: item.id });
          }}
        />
      )}
      {room && (
        <RoomEditor
          room={room}
          close={() => setRoom(null)}
          save={(item) =>
            save(
              {
                kind: "room",
                room: {
                  id: item.id,
                  name: item.name,
                  description: item.description,
                  notes: item.notes,
                },
              },
              { ...data, rooms: updateRecord(data.rooms, item) },
              "Room details saved.",
            )
          }
        />
      )}
    </div>
  );
}
