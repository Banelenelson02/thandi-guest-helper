import { todaySA } from "./booking.mjs";

const packageNames = Object.freeze({
  day: "Day Booking",
  night: "Night Booking",
  short: "Short Stay",
  full: "Full Day & Night",
});
const roomIds = new Set(["room-1", "room-2", "room-3", "room-4", "room-5"]);
const unknown = "I can’t verify room availability right now. Please ask the owner on WhatsApp before making any payment.";

export async function availabilityReply(input, env, now = new Date()) {
  const { bookingType, checkIn, checkOut, checkInTime, guests, room } =
    input && typeof input === "object" ? input : {};
  if (guests === "3" || guests === "4") {
    return "For three or more guests, please ask the owner on WhatsApp to check how multiple rooms can be arranged.";
  }
  if (bookingType === "pool") {
    return "Room availability applies to accommodation. Please ask the owner on WhatsApp about daytime pool availability.";
  }
  if (typeof bookingType !== "string" || !Object.hasOwn(packageNames, bookingType)) {
    return "Which stay would you like me to check: Day, Night, Short Stay or Full Day & Night?";
  }
  if (!["1", "2"].includes(guests)) return "How many guests will share the room?";
  if (typeof checkIn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) {
    return "What arrival date would you like me to check?";
  }
  const arrival = new Date(checkIn + "T00:00:00Z");
  if (!Number.isFinite(+arrival) || arrival.toISOString().slice(0, 10) !== checkIn || checkIn < todaySA(now)) {
    return "Please choose today or a future arrival date.";
  }
  const latest = new Date(todaySA(now) + "T00:00:00Z");
  latest.setUTCDate(latest.getUTCDate() + 365);
  if (arrival > latest) return "Please choose a date within the next year.";
  const tomorrow = new Date(+arrival + 86_400_000).toISOString().slice(0, 10);
  if (checkOut && (typeof checkOut !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) || checkOut < checkIn)) {
    return "Please confirm the departure date so I can check the correct stay.";
  }
  if (checkOut && checkOut > tomorrow) {
    return "For a stay spanning multiple days, please ask the owner on WhatsApp to check availability for the full period.";
  }
  const timed = bookingType === "short" || bookingType === "full";
  if (timed && (typeof checkInTime !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkInTime))) {
    return "What time would you like to arrive, in South African time?";
  }
  if (bookingType === "short" && (checkInTime < "09:00" || checkInTime > "14:00")) {
    return "Short stays start between 09:00 and 14:00. What time would suit you?";
  }

  try {
    const url = new URL(env("OWNER_AVAILABILITY_URL") ?? "");
    const key = env("OWNER_AVAILABILITY_PUBLISHABLE_KEY");
    const token = env("OWNER_AVAILABILITY_TOKEN");
    if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co") ||
      url.username || url.password || !key?.startsWith("sb_publishable_") || !/^[a-f0-9]{64}$/.test(token ?? "")) {
      return unknown;
    }
    const response = await fetch(new URL("/rest/v1/rpc/lindo_available_rooms", url), {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        arrival_date: checkIn,
        package_key: bookingType,
        arrival_time: timed ? checkInTime : null,
        guest_count: Number(guests),
        availability_token: token,
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return unknown;
    const available = await response.json();
    if (!Array.isArray(available) || available.length > roomIds.size
      || available.some((id) => !roomIds.has(id)) || new Set(available).size !== available.length) return unknown;

    const when = `${packageNames[bookingType]} on ${checkIn}${timed ? ` at ${checkInTime} SAST` : ""}`;
    const label = (id) => `Room ${id.slice(-1)}`;
    const names = available.map(label).join(", ");
    const confirmation = "This is current availability. The owner confirms the reservation on WhatsApp.";
    if (available.length === 0) {
      return `No rooms show as available for ${when}. Would you like to check a different date or stay type?`;
    }
    if (!roomIds.has(room)) return `For ${when}, these rooms show as available: ${names}. ${confirmation}`;
    if (available.includes(room)) return `${label(room)} shows as available for ${when}. ${confirmation}`;
    const alternatives = available.length === 1 ? `${names} shows as available.` : `These alternatives show as available: ${names}.`;
    return `${label(room)} does not show as available for ${when}. ${alternatives} ${confirmation}`;
  } catch {
    return unknown;
  }
}
