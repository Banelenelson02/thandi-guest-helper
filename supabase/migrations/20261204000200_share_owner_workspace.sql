-- A workspace may have one extra operator in addition to its primary owner.
begin;

create table owner_dashboard_internal.workspace_operator (
  workspace_id uuid primary key references public.owner_dashboard_workspace(id) on delete cascade,
  operator_id uuid not null unique references auth.users(id) on delete cascade
);
alter table owner_dashboard_internal.workspace_operator enable row level security;
revoke all on owner_dashboard_internal.workspace_operator from public, anon, authenticated;

-- Resolve one workspace per login. An existing workspace owner retains access
-- to their own workspace even if an administrator also lists them as an operator.
create function public.owner_dashboard_workspace_for_actor()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select id from public.owner_dashboard_workspace where owner_id = (select auth.uid())),
    (select workspace_id from owner_dashboard_internal.workspace_operator where operator_id = (select auth.uid()))
  );
$$;
revoke all on function public.owner_dashboard_workspace_for_actor() from public, anon, authenticated;
grant execute on function public.owner_dashboard_workspace_for_actor() to authenticated;

alter policy owner_workspace_read on public.owner_dashboard_workspace
  using (id = (select public.owner_dashboard_workspace_for_actor()));

create or replace function public.apply_owner_workspace_operation(expected_revision integer, operation jsonb)
returns table (id uuid, revision integer, dashboard jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  workspace public.owner_dashboard_workspace%rowtype;
  state jsonb;
  ledger jsonb;
  item jsonb;
  prior jsonb;
  entries jsonb;
  entry_index integer;
  collection text;
  operation_kind text := operation->>'kind';
  record_id text;
  package_key text;
  arrival date;
  arrival_time time;
  starts_at timestamp;
  ends_at timestamp;
  total numeric;
  received numeric;
  reference text;
begin
  if actor is null then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  select w.* into workspace from public.owner_dashboard_workspace w
    where w.id = public.owner_dashboard_workspace_for_actor()
    for update;
  if not found then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if workspace.revision is distinct from expected_revision then
    raise exception 'Stale workspace revision' using errcode = '40001';
  end if;
  if jsonb_typeof(operation) is distinct from 'object' or octet_length(operation::text) > 12000 then
    raise exception 'Invalid operation' using errcode = '22023';
  end if;

  state := coalesce(workspace.dashboard, '{
    "rooms": [], "guests": [], "reservations": [],
    "prices": {"day":350,"night":450,"short":200,"full":625},
    "reception": {"opens":"09:00","closes":"17:00"}
  }'::jsonb);
  ledger := workspace.payment_entries;

  case operation_kind
    when 'guest' then
      collection := 'guests';
      item := operation->'guest';
      record_id := item->>'id';
      if not coalesce(record_id ~ '^[a-zA-Z0-9-]{1,64}$'
        and length(btrim(item->>'name')) between 1 and 100
        and length(item->>'email') <= 254
        and item->>'email' ~ '^[a-z0-9][a-z0-9._-]*@example[.]test$'
        and not exists (select 1 from jsonb_array_elements(state->'guests') other
          where other->>'id' <> record_id and other->>'email' = item->>'email'), false) then
        raise exception 'Invalid guest';
      end if;
      item := jsonb_build_object('id', record_id, 'name', btrim(item->>'name'), 'email', item->>'email');
    when 'room' then
      collection := 'rooms';
      item := operation->'room';
      record_id := item->>'id';
      if not coalesce(record_id ~ '^room-[1-5]$'
        and length(btrim(item->>'name')) between 1 and 120
        and length(btrim(item->>'description')) between 1 and 1000
        and length(item->>'notes') <= 1000, false) then
        raise exception 'Invalid room';
      end if;
      item := jsonb_build_object('id', record_id, 'name', btrim(item->>'name'),
        'description', btrim(item->>'description'), 'notes', item->>'notes');
    when 'settings' then
      item := operation->'settings';
      foreach package_key in array array['day', 'night', 'short', 'full'] loop
        if jsonb_typeof(item->'prices'->package_key) is distinct from 'number' then
          raise exception 'Invalid package rate';
        end if;
        total := (item->'prices'->>package_key)::numeric;
        if total <= 0 or total > 100000 or total <> round(total, 2) then
          raise exception 'Invalid package rate';
        end if;
      end loop;
      if not coalesce(item->'reception'->>'opens' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and item->'reception'->>'closes' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and item->'reception'->>'opens' < item->'reception'->>'closes', false) then
        raise exception 'Invalid reception hours';
      end if;
      state := state || jsonb_build_object(
        'prices', jsonb_build_object('day', item->'prices'->'day', 'night', item->'prices'->'night',
          'short', item->'prices'->'short', 'full', item->'prices'->'full'),
        'reception', jsonb_build_object('opens', item->'reception'->>'opens', 'closes', item->'reception'->>'closes'));
    when 'reservation', 'status', 'payment' then
      collection := 'reservations';
      record_id := operation->>'id';
      if not coalesce(record_id ~ '^[a-zA-Z0-9-]{1,64}$', false) then
        raise exception 'Invalid reservation identifier';
      end if;
      select value into prior from jsonb_array_elements(state->'reservations') where value->>'id' = record_id;
      if operation_kind = 'reservation' then
        item := operation->'draft';
        package_key := item->>'packageId';
        if (prior is not null and prior->>'status' is distinct from 'Reserved')
          or not coalesce(package_key in ('day', 'night', 'short', 'full')
            and item->>'roomId' ~ '^room-[1-5]$'
            and item->'guests' in ('1'::jsonb, '2'::jsonb)
            and item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
            and item->>'time' ~ '^(|([01][0-9]|2[0-3]):[0-5][0-9])$'
            and exists (select 1 from jsonb_array_elements(state->'guests') guest where guest->>'id' = item->>'guestId'), false) then
          raise exception 'Invalid reservation';
        end if;
        arrival := (item->>'date')::date;
        if to_char(arrival, 'YYYY-MM-DD') <> item->>'date' or arrival > date '9998-12-31' then
          raise exception 'Invalid arrival date';
        end if;
        arrival_time := nullif(item->>'time', '')::time;
        case package_key
          when 'day' then starts_at := arrival + time '10:00'; ends_at := arrival + time '16:00';
          when 'night' then starts_at := arrival + time '17:00'; ends_at := arrival + 1 + time '09:00';
          when 'short' then
            if arrival_time is null or arrival_time not between time '09:00' and time '14:00' then
              raise exception 'Invalid short stay arrival time';
            end if;
            starts_at := arrival + arrival_time; ends_at := starts_at + interval '3 hours';
          when 'full' then
            if arrival_time is null then raise exception 'Arrival time required'; end if;
            starts_at := arrival + arrival_time; ends_at := starts_at + interval '1 day';
        end case;
        if exists (select 1 from jsonb_array_elements(state->'reservations') other
          where other->>'id' <> record_id and other->>'roomId' = item->>'roomId'
            and other->>'status' in ('Reserved', 'Checked in')
            and (other->>'start')::timestamp < ends_at and starts_at < (other->>'end')::timestamp) then
          raise exception 'Room reservations overlap';
        end if;
        total := case when prior->>'packageId' = package_key then (prior->>'total')::numeric
          else (state->'prices'->>package_key)::numeric end;
        received := coalesce((prior->>'paid')::numeric, 0);
        if total is null or total < received then raise exception 'Invalid reservation total'; end if;
        item := jsonb_build_object('id', record_id, 'roomId', item->>'roomId', 'guestId', item->>'guestId',
          'packageId', package_key, 'date', item->>'date', 'time', item->>'time', 'guests', item->'guests',
          'start', to_char(starts_at, 'YYYY-MM-DD"T"HH24:MI'), 'end', to_char(ends_at, 'YYYY-MM-DD"T"HH24:MI'),
          'status', 'Reserved', 'total', total, 'paid', received);
      elsif operation_kind = 'status' then
        if not coalesce(
          (prior->>'status' = 'Reserved' and operation->>'status' in ('Cancelled', 'Checked in'))
          or (prior->>'status' = 'Checked in' and operation->>'status' = 'Checked out'), false) then
          raise exception 'Invalid reservation status transition';
        end if;
        if operation->>'status' = 'Checked in' and exists (
          select 1 from jsonb_array_elements(state->'reservations') other
          where other->>'roomId' = prior->>'roomId' and other->>'status' = 'Checked in') then
          raise exception 'Room already occupied';
        end if;
        item := jsonb_set(prior, '{status}', operation->'status');
      else
        reference := btrim(operation->>'reference');
        if prior is null or prior->>'status' = 'Cancelled'
          or jsonb_typeof(operation->'amount') is distinct from 'number'
          or not coalesce(length(reference) between 1 and 120, false) then
          raise exception 'Invalid payment';
        end if;
        received := (operation->>'amount')::numeric;
        if not coalesce(received between 0 and (prior->>'total')::numeric, false)
          or received <> round(received, 2) then
          raise exception 'Invalid payment amount';
        end if;
        item := jsonb_set(prior, '{paid}', to_jsonb(received));
        if received is distinct from (prior->>'paid')::numeric then
          ledger := ledger || jsonb_build_array(jsonb_build_object('reservationId', record_id,
            'amount', received - (prior->>'paid')::numeric, 'recordedAt', statement_timestamp(),
            'actorId', actor, 'source', 'manual', 'reference', reference));
        end if;
      end if;
    else
      raise exception 'Unsupported workspace operation';
  end case;

  if collection is not null then
    entries := state->collection;
    select (ordinality - 1)::integer into entry_index
      from jsonb_array_elements(entries) with ordinality where value->>'id' = record_id;
    if entry_index is null then
      entries := entries || jsonb_build_array(item);
    else
      entries := jsonb_set(entries, array[entry_index::text], item);
    end if;
    state := jsonb_set(state, array[collection], entries);
  end if;

  return query update public.owner_dashboard_workspace w
    set dashboard = state, revision = w.revision + 1, payment_entries = ledger
    where w.id = workspace.id
    returning w.id, w.revision, w.dashboard;
end;
$$;

commit;
