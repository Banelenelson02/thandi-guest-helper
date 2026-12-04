import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

const socket = process.env.COSY_TEST_PG_SOCKET;
assert.ok(socket?.startsWith("/"), "Set COSY_TEST_PG_SOCKET to a disposable local PostgreSQL socket directory");
const port = process.env.COSY_TEST_PG_PORT ?? "5432";
const run = promisify(execFile);
const connect = (database, statement) => run("psql", [
  "-XqAt", "-v", "ON_ERROR_STOP=1", "-h", socket, "-p", port, "-d", database, "-c", statement,
]).then(({ stdout }) => stdout.trim());

const database = `cosy_security_${process.pid}`;
const ownerA = "00000000-0000-4000-8000-000000000001";
const ownerB = "00000000-0000-4000-8000-000000000002";
const operator = "00000000-0000-4000-8000-000000000004";
const ordinary = "00000000-0000-4000-8000-000000000003";
const migration = (path) => readFile(new URL(`../../${path}`, import.meta.url), "utf8");
const sql = (statement) => connect(database, statement);
const as = (user, statement) => sql(`set role authenticated; set request.jwt.claim.sub = '${user}'; ${statement}`);
const operation = (user, revision, payload) =>
  as(user, `select dashboard from public.apply_owner_workspace_operation(${revision}, '${JSON.stringify(payload).replaceAll("'", "''")}'::jsonb)`).then(JSON.parse);
const quota = (key) => sql(`set role service_role; select public.consume_chat_quota('${key}');`);

await connect("postgres", `create database ${database}`);
try {
  // On a Supabase local stack the roles already exist. Bare PostgreSQL uses
  // these same role and auth.uid() contracts with fictional JWT subjects.
  await sql(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
    end $$;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon, service_role;
  `);
  await sql(await migration("supabase/migrations/20261203043839_owner_dashboard_workspace.sql"));
  await sql(`
    insert into auth.users values ('${ownerA}'), ('${ownerB}'), ('${ordinary}'), ('${operator}');
    insert into public.owner_dashboard_workspace (owner_id, dashboard, revision)
      values ('${ownerA}', '{"rooms":[],"guests":[],"reservations":[],"prices":{"day":360,"night":450,"short":200,"full":625},"reception":{"opens":"09:00","closes":"17:00"}}', 3),
             ('${ownerB}', null, 0);
    update public.owner_dashboard_workspace
    set dashboard = dashboard || '{
      "guests": [{"id":"legacy-guest","name":"Legacy Fixture","email":"legacy@example.test"}],
      "reservations": [{
        "id":"legacy-booking","roomId":"room-2","guestId":"legacy-guest","packageId":"day",
        "date":"2099-02-28","time":"","guests":2,"start":"2099-02-28T10:00","end":"2099-02-28T16:00",
        "status":"Checked out","total":345,"paid":50
      }]
    }', revision = 4 where owner_id = '${ownerA}';

  `);
  const legacyWorkspace = await as(ownerA, "select dashboard, payment_entries from public.owner_dashboard_workspace");
  await sql(await migration("supabase/migrations/20261204000100_owner_workspace_operations.sql"));
  assert.equal(await as(ownerA, "select dashboard, payment_entries from public.owner_dashboard_workspace"), legacyWorkspace);
  await sql(await migration("drizzle/migrations/0000_chat_rate_limit.sql"));
  await sql(await migration("drizzle/migrations/0001_chat_quota_network_first.sql"));

  const select = "select owner_id from public.owner_dashboard_workspace";
  await assert.rejects(sql(`set role anon; ${select}`), /permission denied/);
  await assert.rejects(sql("set role anon; select public.apply_owner_workspace_operation(0, '{}')"), /permission denied/);
  assert.equal(await as(ordinary, select), "");
  await assert.rejects(operation(ordinary, 0, {}), /Owner access required/);
  assert.equal(await as(ownerA, select), ownerA);
  assert.equal(await as(ownerB, select), ownerB);
  await assert.rejects(as(ownerA, "update public.owner_dashboard_workspace set dashboard = '{}'"), /permission denied/);
  await assert.rejects(as(ownerA, `insert into public.owner_dashboard_workspace (owner_id) values ('${ordinary}')`), /permission denied/);
  await assert.rejects(as(ownerA, `update public.owner_dashboard_workspace set owner_id = '${ordinary}'`), /permission denied/);
  await assert.rejects(as(ownerA, "update public.owner_dashboard_workspace set payment_entries = '[]'"), /permission denied/);
  await assert.rejects(as(ordinary, "select * from public.chat_rate_limits"), /permission denied/);
  await assert.rejects(as(ordinary, `select public.consume_chat_quota('${"0".repeat(64)}')`), /permission denied/);

  const guest = { kind: "guest", guest: { id: "guest-a", name: "<b>Fictional Guest</b>", email: "fictional@example.test" } };
  await operation(ownerA, 4, guest);
  assert.equal((await operation(ownerB, 0, { ...guest, guest: { ...guest.guest, id: "guest-b" } })).guests[0].id, "guest-b");
  assert.equal(await as(ownerB, `${select} where owner_id = '${ownerA}'`), "");
  const reservation = { kind: "reservation", id: "booking-a", draft: {
    roomId: "room-1", guestId: "guest-a", packageId: "day", date: "2099-03-01", time: "", guests: 2,
    total: 1, paid: 1, status: "Checked out", end: "2000-01-01T00:00",
  }};
  for (const overrides of [{ guests: -1 }, { guests: 1.5 }, { guestId: "unknown" }, { roomId: "room-7" }, { date: "2099-02-30" }]) {
    await assert.rejects(operation(ownerA, 5, { ...reservation, draft: { ...reservation.draft, ...overrides } }));
  }
  await assert.rejects(operation(ownerB, 1, reservation), /Invalid reservation/);
  const state = await operation(ownerA, 5, reservation);
  assert.deepEqual(state.reservations.filter(({ id }) => id === "booking-a").map(({ total, paid, status, end }) => ({ total, paid, status, end })), [
    { total: 360, paid: 0, status: "Reserved", end: "2099-03-01T16:00" },
  ]);
  await assert.rejects(operation(ownerA, 6, { ...reservation, id: "overlap" }), /overlap/);
  await assert.rejects(operation(ownerA, 6, { kind: "status", id: "booking-a", status: "Checked out" }), /transition/);
  const settings = { kind: "settings", settings: {
    prices: { day: 380, night: 450, short: 200, full: 625 }, reception: { opens: "09:00", closes: "17:00" },
  }};
  await operation(ownerA, 6, settings);
  const { reservations } = await operation(ownerA, 7, reservation);
  assert.equal(reservations.find(({ id }) => id === "booking-a").total, 360);

  const payment = { kind: "payment", id: "booking-a", amount: 120, reference: "Fictional receipt" };
  await assert.rejects(operation(ownerA, 8, { ...payment, amount: 361 }), /Invalid payment amount/);
  await assert.rejects(operation(ownerA, 8, { ...payment, reference: "" }), /Invalid payment/);
  const attempts = await Promise.allSettled([
    operation(ownerA, 8, payment), operation(ownerA, 8, payment),
  ]);
  assert.equal(attempts.filter(({ status }) => status === "fulfilled").length, 1);
  assert.match(attempts.find(({ status }) => status === "rejected").reason.message, /Stale workspace revision/);
  await operation(ownerA, 9, { ...payment, amount: 100, reference: "Fictional correction" });
  const ledger = JSON.parse(await as(ownerA, "select payment_entries from public.owner_dashboard_workspace"));
  assert.equal(ledger[0].reservationId, "legacy-booking");
  assert.equal(ledger[0].amount, 50);
  assert.deepEqual(ledger.slice(1).map(({ amount, actorId, source, reference }) => ({ amount, actorId, source, reference })), [
    { amount: 120, actorId: ownerA, source: "manual", reference: "Fictional receipt" },
    { amount: -20, actorId: ownerA, source: "manual", reference: "Fictional correction" },
  ]);
  assert.ok(ledger.every(({ recordedAt }) => Number.isFinite(Date.parse(recordedAt))));

  await sql(await migration("supabase/migrations/20261204000200_share_owner_workspace.sql"));
  await assert.rejects(operation(operator, 10, { ...payment, amount: 110 }), /Owner access required/);
  await sql(`insert into owner_dashboard_internal.workspace_operator (workspace_id, operator_id)
    select id, '${operator}' from public.owner_dashboard_workspace where owner_id = '${ownerA}'`);
  assert.equal(await as(operator, select), ownerA);
  assert.equal(await as(ordinary, select), "");
  assert.equal(await as(ownerB, select), ownerB);
  await assert.rejects(as(ordinary, "select * from owner_dashboard_internal.workspace_operator"), /permission denied/);
  await assert.rejects(sql(`insert into owner_dashboard_internal.workspace_operator (workspace_id, operator_id)
    select id, '${ordinary}' from public.owner_dashboard_workspace where owner_id = '${ownerA}'`), /duplicate key/);
  await operation(operator, 10, { ...payment, amount: 110, reference: "Operator receipt" });
  const sharedLedger = JSON.parse(await as(ownerA, "select payment_entries from public.owner_dashboard_workspace"));
  assert.equal(sharedLedger.at(-1).actorId, operator);
  assert.equal(sharedLedger.at(-1).amount, 10);
  await assert.rejects(operation(ownerA, 10, payment), /Stale workspace revision/);
  await sql(`delete from owner_dashboard_internal.workspace_operator where operator_id = '${operator}'`);
  assert.equal(await as(operator, select), "");
  await assert.rejects(operation(operator, 11, payment), /Owner access required/);

  await sql(await migration("supabase/migrations/20261204000300_lindo_room_availability.sql"));
  const capability = "a".repeat(64);
  const checkDate = await sql("select ((current_timestamp at time zone 'Africa/Johannesburg')::date + 7)::text");
  const available = (token, bookingPackage = "day", time = null) => sql(
    `set role anon; select public.lindo_available_rooms('${checkDate}', '${bookingPackage}', ${time ? "'" + time + "'" : "null"}, 2, '${token}')`,
  );
  assert.equal(await available(capability), "");
  await sql(`insert into owner_dashboard_internal.lindo_availability(workspace_id, capability_hash)
    select id, sha256(convert_to('${capability}', 'UTF8')) from public.owner_dashboard_workspace where owner_id = '${ownerA}'`);
  assert.equal(await available("b".repeat(64)), "");
  await assert.rejects(sql("set role anon; select * from public.owner_dashboard_workspace"), /permission denied/);
  await assert.rejects(sql("set role anon; select * from owner_dashboard_internal.lindo_availability"), /permission denied/);
  const rooms = ["room-1", "room-2", "room-3", "room-4", "room-5"];
  assert.deepEqual(JSON.parse(await available(capability)), rooms);
  await operation(ownerA, 11, { ...reservation, id: "availability-one", draft: { ...reservation.draft, date: checkDate } });
  await operation(ownerB, 1, { ...reservation, id: "other-workspace", draft: { ...reservation.draft, date: checkDate, roomId: "room-2", guestId: "guest-b" } });
  assert.deepEqual(JSON.parse(await available(capability)), rooms.slice(1));
  assert.deepEqual(JSON.parse(await available(capability, "night")), rooms);
  assert.equal(await available(capability, "short", "08:00"), "");
  assert.deepEqual(JSON.parse(await available(capability, "full", "16:00")), rooms);
  await operation(ownerA, 12, { kind: "status", id: "availability-one", status: "Cancelled" });
  assert.deepEqual(JSON.parse(await available(capability)), rooms);

  const sameNetwork = await Promise.all(Array.from({ length: 16 }, () => quota("a".repeat(64))));
  assert.equal(sameNetwork.filter((result) => result === "t").length, 12);
  const globalHits = () => sql("select hits from public.chat_rate_limits where bucket_key like 'global:%'");
  assert.equal(await globalHits(), "12");
  assert.equal(await quota("b".repeat(64)), "t");
  assert.equal(await globalHits(), "13");

  await sql("update public.chat_rate_limits set hits = 98 where bucket_key like 'global:%'");
  const moreNetworks = await Promise.all(["c", "d", "e", "f"].map((letter) => quota(letter.repeat(64))));
  assert.equal(moreNetworks.filter((result) => result === "t").length, 2);
  assert.equal(await globalHits(), "100");
  assert.equal(await quota("0".repeat(64)), "f");
  console.log("Owner permissions, reservation integrity, ledger corrections and concurrent quotas passed.");
} finally {
  await connect("postgres", `drop database ${database}`);
}
