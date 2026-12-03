create table public.owner_dashboard_workspace (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  dashboard jsonb check (dashboard is null or jsonb_typeof(dashboard) = 'object'),
  payment_entries jsonb not null default '[]'::jsonb
);

alter table public.owner_dashboard_workspace enable row level security;
revoke all on public.owner_dashboard_workspace from public, anon, authenticated;
grant select on public.owner_dashboard_workspace to authenticated;
grant update (dashboard, revision) on public.owner_dashboard_workspace to authenticated;

create policy owner_workspace_read on public.owner_dashboard_workspace
  for select to authenticated using (owner_id = (select auth.uid()));

create policy owner_workspace_update on public.owner_dashboard_workspace
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create schema if not exists owner_dashboard_internal;
revoke all on schema owner_dashboard_internal from public, anon, authenticated;

create function owner_dashboard_internal.save_workspace()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous_reservations jsonb := coalesce(old.dashboard->'reservations', '[]'::jsonb);
  next_reservations jsonb := new.dashboard->'reservations';
  entry jsonb;
  prior_amount numeric;
  next_amount numeric;
begin
  if new.revision <> old.revision + 1 then
    raise exception 'Invalid workspace revision';
  end if;

  if jsonb_typeof(next_reservations) is distinct from 'array' then
    raise exception 'Reservations must be an array';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(next_reservations) as item
    group by item->>'id'
    having item->>'id' is null or count(*) > 1
  ) or exists (
    select 1 from jsonb_array_elements(previous_reservations) as prior
    where not exists (
      select 1 from jsonb_array_elements(next_reservations) as item
      where item->>'id' = prior->>'id'
    )
  ) then
    raise exception 'Reservation identifiers must be unique and retained';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(next_reservations) as a
    join jsonb_array_elements(next_reservations) as b
      on a->>'id' < b->>'id' and a->>'roomId' = b->>'roomId'
    where a->>'status' in ('Reserved', 'Checked in')
      and b->>'status' in ('Reserved', 'Checked in')
      and (a->>'start')::timestamp < (b->>'end')::timestamp
      and (b->>'start')::timestamp < (a->>'end')::timestamp
  ) then
    raise exception 'Room reservations overlap';
  end if;

  new.payment_entries := old.payment_entries;
  for entry in select value from jsonb_array_elements(next_reservations)
  loop
    next_amount := (entry->>'paid')::numeric;
    if next_amount is null or (entry->>'total')::numeric is null or
      not (next_amount between 0 and (entry->>'total')::numeric) or
      next_amount <> round(next_amount, 2) then
      raise exception 'Invalid reservation payment';
    end if;

    select coalesce(
      (select (prior->>'paid')::numeric from jsonb_array_elements(previous_reservations) as prior
       where prior->>'id' = entry->>'id'), 0
    ) into prior_amount;

    if next_amount is distinct from prior_amount then
      new.payment_entries := new.payment_entries || jsonb_build_array(jsonb_build_object(
        'reservationId', entry->>'id',
        'amount', next_amount - prior_amount,
        'recordedAt', statement_timestamp()
      ));
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function owner_dashboard_internal.save_workspace() from public, anon, authenticated;

create trigger owner_dashboard_save
before update on public.owner_dashboard_workspace
for each row execute function owner_dashboard_internal.save_workspace();
