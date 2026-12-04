import assert from "node:assert/strict";
import test from "node:test";
import { availabilityReply } from "../supabase/functions/thandi-chat/availability.mjs";

const now = new Date("2026-12-04T12:00:00Z");
const draft = { bookingType: "night", checkIn: "2026-12-10", guests: "2", room: "room-1" };
const settings = {
  OWNER_AVAILABILITY_URL: "https://fixture.supabase.co",
  OWNER_AVAILABILITY_PUBLISHABLE_KEY: "sb_publishable_fixture",
  OWNER_AVAILABILITY_TOKEN: "a".repeat(64),
};
const env = (name) => settings[name];

test("Lindo suggests only available alternatives and sends no guest fields", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(String(url), "https://fixture.supabase.co/rest/v1/rpc/lindo_available_rooms");
    assert.deepEqual(JSON.parse(options.body), {
      arrival_date: draft.checkIn,
      package_key: "night",
      arrival_time: null,
      guest_count: 2,
      availability_token: settings.OWNER_AVAILABILITY_TOKEN,
    });
    return Response.json(["room-2", "room-5"]);
  });
  const reply = await availabilityReply({ ...draft, name: "Private Fixture", notes: "test" }, env, now);
  assert.match(reply, /Room 1 does not show as available/);
  assert.match(reply, /Room 2, Room 5/);
  assert.match(reply, /owner confirms/);
  assert.doesNotMatch(reply, /Private Fixture|aaaaaaaa/);
});

test("Lindo asks for missing information and redirects group and multi-day stays", async (t) => {
  const request = t.mock.method(globalThis, "fetch");
  assert.match(await availabilityReply({ ...draft, checkIn: "" }, env, now), /arrival date/);
  assert.match(await availabilityReply({ ...draft, bookingType: "short" }, env, now), /What time/);
  assert.match(await availabilityReply({ ...draft, guests: "4" }, env, now), /multiple rooms/);
  assert.match(await availabilityReply({ ...draft, checkOut: "2026-12-13" }, env, now), /full period/);
  assert.equal(request.mock.callCount(), 0);
});

test("Lindo distinguishes no availability from an unavailable data source", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  assert.match(await availabilityReply(draft, env, now), /No rooms show as available/);
  request.mock.mockImplementation(async () => Response.json({ guests: [{ name: "Private fixture" }] }));
  assert.match(await availabilityReply(draft, env, now), /can’t verify room availability/);
  assert.match(await availabilityReply(draft, () => undefined, now), /can’t verify room availability/);
});
