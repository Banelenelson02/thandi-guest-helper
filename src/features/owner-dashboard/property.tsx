import { useState, type FormEvent } from "react";
import { BedDouble, Bath, Plus, Search } from "lucide-react";
import { BOOKING_TYPES } from "@/data/rooms";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { validateAmount, type DashboardData, type Guest, type OwnerRoom } from "./model";
import { BookingList, Field, Panel, Status, control, poolLabel } from "./ui";
import type { Reservation } from "./model";

export function RoomCards({
  rooms,
  roomStatus,
  create,
  edit,
}: {
  rooms: OwnerRoom[];
  roomStatus: (id: string) => string;
  create: (id: string) => void;
  edit: (room: OwnerRoom) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rooms.map((room) => (
        <Panel key={room.id}>
          <img
            className="mb-4 aspect-[16/9] w-full rounded-lg object-cover"
            src={room.images[0]}
            alt={room.name}
            loading="lazy"
          />
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-semibold">{room.name}</h2>
            <Status value={roomStatus(room.id)} />
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-gold-light">
            <span className="inline-flex items-center gap-1">
              <BedDouble size={14} /> Up to 2 guests
            </span>
            <span className="inline-flex items-center gap-1">
              <Bath size={14} />{" "}
              {room.ensuite
                ? "Private toilet and shower"
                : `Shares a toilet with ${rooms.find((other) => other.id !== room.id && !other.ensuite)?.name}`}
            </span>
          </div>
          <p className="mt-3 break-words text-sm leading-relaxed text-neutral-300">
            {room.description}
          </p>
          {room.notes && <p className="mt-2 break-words text-xs text-neutral-400">{room.notes}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button className="min-h-11" variant="secondary" onClick={() => edit(room)}>
              Edit details
            </Button>
            <Button className="min-h-11" onClick={() => create(room.id)}>
              Reserve
            </Button>
          </div>
        </Panel>
      ))}
    </div>
  );
}

export function RoomEditor({
  room,
  close,
  save,
}: {
  room: OwnerRoom;
  close: () => void;
  save: (room: OwnerRoom) => Promise<void>;
}) {
  const [error, setError] = useState("");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] overflow-y-auto rounded-xl border-white/15 bg-neutral-900">
        <DialogTitle className="text-3xl font-semibold">Edit {room.name}</DialogTitle>
        <DialogDescription>Update the room description and owner notes.</DialogDescription>
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const name = String(data.get("name")).trim();
            const description = String(data.get("description")).trim();
            if (!name || !description) {
              setError("Enter a room name and description.");
              return;
            }
            try {
              await save({ ...room, name, description, notes: String(data.get("notes")).trim() });
              close();
            } catch (failure) {
              setError(failure instanceof Error ? failure.message : "Unable to save room.");
            }
          }}
        >
          <Field label="Display name">
            <input
              className={control}
              name="name"
              defaultValue={room.name}
              maxLength={50}
              required
            />
          </Field>
          <Field label="Description">
            <textarea
              className={control}
              name="description"
              defaultValue={room.description}
              rows={3}
              maxLength={400}
              required
            />
          </Field>
          <Field label="Owner notes">
            <textarea
              className={control}
              name="notes"
              defaultValue={room.notes}
              rows={2}
              maxLength={400}
            />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          <Button className="min-h-11" type="submit">
            Save room details
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GuestDirectory({
  data,
  save,
  open,
  reserve,
}: {
  data: DashboardData;
  save: (guest: Guest) => Promise<void>;
  open: (booking: Reservation) => void;
  reserve: (guest: Guest) => void;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Guest | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const guests = data.guests.filter((guest) =>
    (guest.name + " " + guest.email).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const guest = data.guests.find((item) => item.id === selected);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name")).trim();
    const alias = String(fields.get("alias")).trim().toLowerCase();
    if (!name || !/^[a-z0-9][a-z0-9._-]*$/.test(alias)) {
      setError(
        "Enter a fictional name and an email alias using letters, numbers, dots, underscores or hyphens.",
      );
      return;
    }
    const email = alias + "@example.test";
    if (data.guests.some((item) => item.id !== editing.id && item.email === email)) {
      setError("This alias is already in use.");
      return;
    }
    const id = editing.id || crypto.randomUUID();
    try {
      await save({ id, name, email });
      setSelected(id);
      setEditing(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to save guest.");
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel
        title="Guest directory"
        action={
          <Button
            className="min-h-11"
            onClick={() => {
              setError("");
              setEditing({ id: "", name: "", email: "" });
            }}
          >
            <Plus /> Add demo guest
          </Button>
        }
      >
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-3.5 text-neutral-400"
          />
          <input
            type="search"
            className={control + " pl-9"}
            aria-label="Search guests"
            placeholder="Search demo guests"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <ul className="mt-2 divide-y divide-white/10">
          {guests.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={selected === item.id}
                onClick={() => setSelected(item.id)}
                className="w-full rounded-md px-2 py-3 text-left text-sm hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-gold aria-pressed:bg-gold/10"
              >
                <span className="block break-words font-medium">{item.name}</span>
                <span className="block break-all text-xs text-neutral-400">{item.email}</span>
              </button>
            </li>
          ))}
        </ul>
        {!guests.length && <p className="py-4 text-sm text-neutral-400">No matching guests.</p>}
      </Panel>
      {guest && (
        <Panel
          title={guest.name}
          action={
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" onClick={() => reserve(guest)}>
                New reservation for guest
              </Button>
              <Button
                variant="secondary"
                className="min-h-11"
                onClick={() => {
                  setError("");
                  setEditing(guest);
                }}
              >
                Edit guest
              </Button>
            </div>
          }
        >
          <h3 className="text-xl font-semibold">Reservation history</h3>
          <BookingList
            bookings={data.reservations
              .filter((booking) => booking.guestId === guest.id)
              .sort((a, b) => b.start.localeCompare(a.start))}
            data={data}
            open={open}
          />
        </Panel>
      )}
      {editing && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        >
          <DialogContent className="w-[calc(100%-1rem)] rounded-xl border-white/15 bg-neutral-900">
            <DialogTitle className="text-3xl font-semibold">
              {editing.id ? "Edit demo guest" : "Add demo guest"}
            </DialogTitle>
            <DialogDescription>
              Use a fictional name and email alias. Email addresses end in @example.test.
            </DialogDescription>
            <form className="grid gap-4" onSubmit={submit}>
              <Field label="Fictional name">
                <input
                  className={control}
                  name="name"
                  defaultValue={editing.name}
                  maxLength={70}
                  required
                />
              </Field>
              <Field label="Email alias">
                <input
                  className={control}
                  name="alias"
                  defaultValue={editing.email.split("@")[0]}
                  maxLength={50}
                  autoCapitalize="none"
                  required
                />
              </Field>
              {error && (
                <p role="alert" className="text-sm text-red-300">
                  {error}
                </p>
              )}
              <Button className="min-h-11" type="submit">
                Save guest
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export function Settings({
  data,
  save,
  edit,
}: {
  data: DashboardData;
  save: (settings: Pick<DashboardData, "prices" | "reception">) => Promise<void>;
  edit: (room: OwnerRoom) => void;
}) {
  const [feedback, setFeedback] = useState({ error: false, message: "" });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const opens = String(fields.get("opens"));
    const closes = String(fields.get("closes"));
    const prices = { ...data.prices };
    try {
      if (opens >= closes) throw new Error("Reception must close after it opens.");
      for (const { id } of BOOKING_TYPES) {
        const price = Number(fields.get(id));
        validateAmount(price);
        if (price === 0) throw new Error("Package prices must be greater than R0.");
        prices[id] = price;
      }
      await save({ prices, reception: { opens, closes } });
      setFeedback({ error: false, message: "Settings saved." });
    } catch (failure) {
      setFeedback({
        error: true,
        message: failure instanceof Error ? failure.message : "Unable to save settings.",
      });
    }
  }
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel title="Packages and operating hours">
        <form
          className="grid gap-5"
          onSubmit={submit}
          onChange={() => setFeedback({ error: false, message: "" })}
        >
          <p className="text-sm text-neutral-400">
            Price changes apply to new reservations and package changes. Reception hours are
            internal. Package time rules stay fixed.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {BOOKING_TYPES.map((pkg) => (
              <div key={pkg.id} className="grid gap-1.5 rounded-lg border border-white/10 p-3">
                <Field label={pkg.label + " (R)"}>
                  <input
                    name={pkg.id}
                    className={control}
                    type="number"
                    min="0.01"
                    step="0.01"
                    defaultValue={data.prices[pkg.id]}
                    required
                  />
                </Field>
                <p className="text-xs text-neutral-300">
                  {pkg.hours}
                  {pkg.id === "night" && " next day"}
                </p>
                <p className="text-xs text-neutral-400">{poolLabel(pkg.id)}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reception opens">
              <input
                className={control}
                name="opens"
                type="time"
                defaultValue={data.reception.opens}
                required
              />
            </Field>
            <Field label="Reception closes">
              <input
                className={control}
                name="closes"
                type="time"
                defaultValue={data.reception.closes}
                required
              />
            </Field>
          </div>
          {feedback.message && (
            <p
              role={feedback.error ? "alert" : "status"}
              className={feedback.error ? "text-sm text-red-300" : "text-sm text-emerald-300"}
            >
              {feedback.message}
            </p>
          )}
          <Button className="min-h-11 justify-self-start" type="submit">
            Save settings
          </Button>
        </form>
      </Panel>
      <Panel title="Room information">
        <ul className="divide-y divide-white/10">
          {data.rooms.map((room) => (
            <li key={room.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 break-words">{room.name}</span>
              <Button
                className="min-h-11"
                variant="secondary"
                onClick={() => edit(room)}
                aria-label={`Edit ${room.name}`}
              >
                Edit
              </Button>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
