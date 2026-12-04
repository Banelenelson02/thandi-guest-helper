-- The chat may ask about one explicitly selected workspace through a dedicated,
-- high-entropy capability. The capability can never read the workspace itself.
begin;
create table owner_dashboard_internal.lindo_availability (
  singleton boolean primary key default true check (singleton),
  workspace_id uuid not null references public.owner_dashboard_workspace(id) on delete cascade,
  capability_hash bytea not null check (octet_length(capability_hash) = 32)
);
alter table owner_dashboard_internal.lindo_availability enable row level security;
revoke all on owner_dashboard_internal.lindo_availability from public, anon, authenticated;

create function public.lindo_available_rooms(
  arrival_date date,
  package_key text,
  arrival_time time,
  guest_count integer,
  availability_token text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  local_now timestamp := statement_timestamp() at time zone 'Africa/Johannesburg';
  starts_at timestamp;
  ends_at timestamp;
  reservations jsonb;
begin
  if not coalesce(availability_token ~ '^[a-f0-9]{64}$', false)
    or not coalesce(guest_count in (1, 2), false)
    or not coalesce(arrival_date between local_now::date and local_now::date + 365, false)
    or not coalesce(package_key in ('day', 'night', 'short', 'full'), false) then
    return null;
  end if;

  select w.dashboard->'reservations' into reservations
    from owner_dashboard_internal.lindo_availability binding
    join public.owner_dashboard_workspace w on w.id = binding.workspace_id
    where binding.capability_hash = sha256(convert_to(availability_token, 'UTF8'));
  if jsonb_typeof(reservations) is distinct from 'array' then return null; end if;

  case package_key
    when 'day' then starts_at := arrival_date + time '10:00'; ends_at := arrival_date + time '16:00';
    when 'night' then starts_at := arrival_date + time '17:00'; ends_at := arrival_date + 1 + time '09:00';
    when 'short' then
      if arrival_time is null or arrival_time not between time '09:00' and time '14:00' then return null; end if;
      starts_at := arrival_date + arrival_time;
      ends_at := starts_at + interval '3 hours';
    when 'full' then
      if arrival_time is null or arrival_time >= time '24:00' then return null; end if;
      starts_at := arrival_date + arrival_time;
      ends_at := starts_at + interval '1 day';
  end case;
  if ends_at <= local_now then return null; end if;

  -- The fixed room inventory matches the public website. Return identifiers
  -- only, with no reservation fields, guest details or exact occupied times.
  return (
    select coalesce(jsonb_agg('room-' || room.number order by room.number), '[]'::jsonb)
    from generate_series(1, 5) as room(number)
    where not exists (
      select 1 from jsonb_array_elements(reservations) as reservation
      where reservation->>'roomId' = 'room-' || room.number
        and reservation->>'status' in ('Reserved', 'Checked in')
        and (reservation->>'start')::timestamp < ends_at
        and (
          starts_at < (reservation->>'end')::timestamp
          or (reservation->>'status' = 'Checked in'
            and (reservation->>'end')::timestamp <= local_now
            and starts_at::date = local_now::date)
        )
    )
  );
end;
$$;
revoke all on function public.lindo_available_rooms(date, text, time, integer, text) from public, anon, authenticated;
grant execute on function public.lindo_available_rooms(date, text, time, integer, text) to anon;
commit;
