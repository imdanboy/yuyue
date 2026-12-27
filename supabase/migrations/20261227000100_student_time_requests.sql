-- Students propose a start time; approved requests become shared 60-minute sessions.
alter table public.slots
  add column source text not null default 'legacy'
    check (source in ('legacy', 'request'));

alter table public.slots alter column capacity drop not null;
alter table public.slots drop constraint slots_capacity_check;
alter table public.slots add constraint slots_capacity_check
  check (capacity is null or capacity >= 1);

create unique index slots_request_start_idx
  on public.slots (starts_at)
  where source = 'request';

create table public.weekly_availability (
  weekday smallint primary key check (weekday between 0 and 6),
  is_open boolean not null,
  opens_at time,
  closes_at time,
  updated_at timestamptz not null default now(),
  constraint weekly_availability_window_check check (
    (is_open and opens_at is not null and closes_at is not null
      and closes_at - opens_at >= interval '60 minutes')
    or (not is_open and opens_at is null and closes_at is null)
  )
);

insert into public.weekly_availability (weekday, is_open, opens_at, closes_at)
select day_number,
  day_number <> 0,
  case when day_number = 0 then null else time '09:00' end,
  case when day_number = 0 then null else time '20:00' end
from generate_series(0, 6) as days(day_number)
on conflict (weekday) do nothing;

create table public.date_availability_overrides (
  service_date date primary key,
  is_open boolean not null,
  opens_at time,
  closes_at time,
  updated_by uuid not null references public.profiles (id),
  updated_at timestamptz not null default now(),
  constraint date_availability_window_check check (
    (is_open and opens_at is not null and closes_at is not null
      and closes_at - opens_at >= interval '60 minutes')
    or (not is_open and opens_at is null and closes_at is null)
  )
);

create table public.lesson_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  starts_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  booking_id uuid unique references public.bookings (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id),
  constraint lesson_requests_approval_booking_check
    check (status <> 'approved' or booking_id is not null)
);

create index lesson_requests_pending_start_created_idx
  on public.lesson_requests (starts_at, created_at)
  where status = 'pending';
create index lesson_requests_user_created_idx
  on public.lesson_requests (user_id, created_at desc);
create unique index lesson_requests_one_active_per_student_start_idx
  on public.lesson_requests (user_id, starts_at)
  where status in ('pending', 'approved');

alter table public.weekly_availability enable row level security;
alter table public.weekly_availability force row level security;
alter table public.date_availability_overrides enable row level security;
alter table public.date_availability_overrides force row level security;
alter table public.lesson_requests enable row level security;
alter table public.lesson_requests force row level security;

grant select on public.weekly_availability, public.date_availability_overrides,
  public.lesson_requests to authenticated;
grant insert, update, delete on public.weekly_availability,
  public.date_availability_overrides to authenticated;
grant all on public.weekly_availability, public.date_availability_overrides,
  public.lesson_requests to service_role;
revoke insert, update, delete on public.lesson_requests from anon, authenticated;

create policy "active members can read weekly availability"
  on public.weekly_availability for select to authenticated
  using ((select public.is_active_member()));
create policy "admins manage weekly availability"
  on public.weekly_availability for all to authenticated
  using ((select public.is_active_admin()))
  with check ((select public.is_active_admin()));

create policy "active members can read date availability overrides"
  on public.date_availability_overrides for select to authenticated
  using ((select public.is_active_member()));
create policy "admins manage date availability overrides"
  on public.date_availability_overrides for all to authenticated
  using ((select public.is_active_admin()))
  with check ((select public.is_active_admin()));

create policy "students read own lesson requests and admins read all"
  on public.lesson_requests for select to authenticated
  using (
    ((user_id = (select auth.uid())) and (select public.is_active_member()))
    or (select public.is_active_admin())
  );

create or replace function public.lesson_request_time_is_available(p_starts_at timestamptz)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_local_start timestamp;
  v_service_date date;
  v_weekday smallint;
  v_start_time time;
  v_is_open boolean;
  v_opens_at time;
  v_closes_at time;
begin
  if p_starts_at is null or extract(second from p_starts_at) <> 0 then
    return false;
  end if;

  v_local_start := p_starts_at at time zone 'Asia/Seoul';
  v_service_date := v_local_start::date;
  v_start_time := v_local_start::time;
  v_weekday := extract(dow from v_service_date)::smallint;

  select d.is_open, d.opens_at, d.closes_at
    into v_is_open, v_opens_at, v_closes_at
  from public.date_availability_overrides d
  where d.service_date = v_service_date;

  if not found then
    select w.is_open, w.opens_at, w.closes_at
      into v_is_open, v_opens_at, v_closes_at
    from public.weekly_availability w
    where w.weekday = v_weekday;
  end if;

  return coalesce(v_is_open, false)
    and v_start_time >= v_opens_at
    and v_start_time + interval '60 minutes' <= v_closes_at;
end;
$$;

create or replace function public.submit_lesson_request(p_starts_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_request_id uuid;
begin
  if v_user_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.role = 'student' and p.status = 'active'
  ) then
    raise exception 'active_student_required';
  end if;

  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'request_must_be_in_future';
  end if;
  if not public.lesson_request_time_is_available(p_starts_at) then
    raise exception 'request_outside_availability';
  end if;
  if exists (
    select 1
    from public.bookings b
    join public.slots s on s.id = b.slot_id
    where b.user_id = v_user_id
      and b.status in ('confirmed', 'pending')
      and pg_catalog.tstzrange(
        s.starts_at, s.starts_at + (s.duration_min * interval '1 minute'), '[)'
      ) && pg_catalog.tstzrange(
        p_starts_at, p_starts_at + interval '60 minutes', '[)'
      )
  ) then
    raise exception 'student_already_booked_time_conflict';
  end if;

  insert into public.lesson_requests (user_id, starts_at)
  values (v_user_id, p_starts_at)
  returning id into v_request_id;

  return v_request_id;
exception
  when unique_violation then
    raise exception 'duplicate_lesson_request';
end;
$$;

create or replace function public.cancel_lesson_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_request public.lesson_requests%rowtype;
begin
  if v_user_id is null or not (select public.is_active_member()) then
    raise exception 'active_member_required';
  end if;

  select * into v_request
  from public.lesson_requests r
  where r.id = p_request_id and r.user_id = v_user_id
  for update;

  if not found then
    raise exception 'lesson_request_not_found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'lesson_request_not_pending';
  end if;

  update public.lesson_requests
  set status = 'cancelled', resolved_at = now(), resolved_by = v_user_id
  where id = p_request_id;
end;
$$;

create or replace function public.resolve_lesson_request(
  p_request_id uuid,
  p_decision text
)
returns integer
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_request public.lesson_requests%rowtype;
  v_pending public.lesson_requests%rowtype;
  v_slot_id uuid;
  v_booking_id uuid;
  v_approved_count integer := 0;
begin
  if not (select public.is_active_admin()) then
    raise exception 'admin_required';
  end if;
  if p_decision not in ('approve', 'approve_all', 'reject') then
    raise exception 'invalid_lesson_request_decision';
  end if;

  -- Serialize all decisions before locking request rows, avoiding group-approval deadlocks.
  perform pg_catalog.pg_advisory_xact_lock(728401);

  select * into v_request
  from public.lesson_requests r
  where r.id = p_request_id
  for update;

  if not found or v_request.status <> 'pending' then
    raise exception 'lesson_request_not_pending';
  end if;

  if p_decision = 'reject' then
    update public.lesson_requests
    set status = 'rejected', resolved_at = now(), resolved_by = auth.uid()
    where id = p_request_id;
    return 0;
  end if;

  if v_request.starts_at <= now() then
    raise exception 'lesson_request_already_started';
  end if;
  if not public.lesson_request_time_is_available(v_request.starts_at) then
    raise exception 'lesson_request_outside_availability';
  end if;

  select s.id into v_slot_id
  from public.slots s
  where s.source = 'request'
    and s.starts_at = v_request.starts_at
    and s.duration_min = 60
  for update;

  if exists (
    select 1
    from public.slots s
    join public.bookings b on b.slot_id = s.id
    where (v_slot_id is null or s.id <> v_slot_id)
      and b.status in ('confirmed', 'pending')
      and pg_catalog.tstzrange(
        s.starts_at, s.starts_at + (s.duration_min * interval '1 minute'), '[)'
      ) && pg_catalog.tstzrange(
        v_request.starts_at, v_request.starts_at + interval '60 minutes', '[)'
      )
  ) then
    raise exception 'lesson_request_time_conflict';
  end if;

  if v_slot_id is null then
    insert into public.slots (
      created_by, starts_at, duration_min, capacity, approval_mode, status, note, source
    ) values (
      auth.uid(), v_request.starts_at, 60, null, 'instant', 'closed', '', 'request'
    )
    returning id into v_slot_id;
  end if;

  for v_pending in
    select r.*
    from public.lesson_requests r
    where r.status = 'pending'
      and r.starts_at = v_request.starts_at
      and (p_decision = 'approve_all' or r.id = p_request_id)
    order by r.created_at, r.id
    for update
  loop
    if exists (
      select 1
      from public.bookings b
      join public.slots s on s.id = b.slot_id
      where b.user_id = v_pending.user_id
        and b.slot_id <> v_slot_id
        and b.status in ('confirmed', 'pending')
        and pg_catalog.tstzrange(
          s.starts_at, s.starts_at + (s.duration_min * interval '1 minute'), '[)'
        ) && pg_catalog.tstzrange(
          v_request.starts_at, v_request.starts_at + interval '60 minutes', '[)'
        )
    ) then
      raise exception 'lesson_request_time_conflict';
    end if;

    insert into public.bookings (slot_id, user_id, status)
    values (v_slot_id, v_pending.user_id, 'confirmed')
    returning id into v_booking_id;

    update public.lesson_requests
    set status = 'approved', booking_id = v_booking_id,
        resolved_at = now(), resolved_by = auth.uid()
    where id = v_pending.id;

    v_approved_count := v_approved_count + 1;
  end loop;

  return v_approved_count;
end;
$$;

create or replace function public.sync_lesson_request_cancellation()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  if old.status is distinct from new.status and new.status = 'cancelled' then
    update public.lesson_requests
    set status = 'cancelled', resolved_at = now(), resolved_by = auth.uid()
    where booking_id = new.id and status = 'approved';
  end if;
  return new;
end;
$$;

create trigger bookings_sync_lesson_request_cancellation
  after update of status on public.bookings
  for each row execute function public.sync_lesson_request_cancellation();

-- Legacy pending bookings must obey the same teacher-conflict rule when approved.
create or replace function public.resolve_booking(p_booking_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_booking public.bookings%rowtype;
  v_slot public.slots%rowtype;
begin
  if not (select public.is_active_admin()) then
    raise exception 'admin_required';
  end if;
  if p_status not in ('confirmed', 'cancelled') then
    raise exception 'invalid_booking_status';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(728401);

  select b.* into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found or v_booking.status = 'cancelled' then
    raise exception 'booking_not_found_or_cancelled';
  end if;

  select s.* into v_slot
  from public.slots s
  where s.id = v_booking.slot_id;

  if p_status = 'confirmed' then
    if v_booking.status <> 'pending' then
      raise exception 'booking_not_pending';
    end if;
    if v_slot.starts_at <= now() then
      raise exception 'slot_already_started';
    end if;
    if exists (
      select 1
      from public.slots s
      join public.bookings b on b.slot_id = s.id
      where s.id <> v_slot.id
        and b.status in ('confirmed', 'pending')
        and pg_catalog.tstzrange(
          s.starts_at, s.starts_at + (s.duration_min * interval '1 minute'), '[)'
        ) && pg_catalog.tstzrange(
          v_slot.starts_at, v_slot.starts_at + (v_slot.duration_min * interval '1 minute'), '[)'
        )
    ) then
      raise exception 'slot_time_conflict';
    end if;
    update public.bookings set status = 'confirmed' where id = p_booking_id;
  else
    update public.bookings
    set status = 'cancelled', cancelled_at = now()
    where id = p_booking_id;
  end if;
end;
$$;

create or replace function public.prevent_overlapping_slots()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(728401);

  if exists (
    select 1
    from public.slots s
    where s.id is distinct from new.id
      and pg_catalog.tstzrange(
        s.starts_at,
        s.starts_at + (s.duration_min * interval '1 minute'),
        '[)'
      ) && pg_catalog.tstzrange(
        new.starts_at,
        new.starts_at + (new.duration_min * interval '1 minute'),
        '[)'
      )
      and exists (
        select 1 from public.bookings b
        where b.slot_id = s.id and b.status in ('confirmed', 'pending')
      )
  ) then
    raise exception 'slot_time_conflict';
  end if;

  return new;
end;
$$;

-- Retire only old slot publication; bookings and historical records remain intact.
update public.slots
set status = 'closed'
where source = 'legacy' and status = 'open';

revoke all on function public.lesson_request_time_is_available(timestamptz) from public, anon, authenticated;
revoke all on function public.submit_lesson_request(timestamptz) from public, anon;
revoke all on function public.cancel_lesson_request(uuid) from public, anon;
revoke all on function public.resolve_lesson_request(uuid, text) from public, anon;
revoke all on function public.sync_lesson_request_cancellation() from public, anon, authenticated;
revoke all on function public.create_slot(timestamptz, integer, integer, text, text) from authenticated;
revoke all on function public.set_slot_status(uuid, text) from authenticated;
revoke all on function public.book_slot(uuid) from authenticated;

grant execute on function public.submit_lesson_request(timestamptz) to authenticated;
grant execute on function public.cancel_lesson_request(uuid) to authenticated;
grant execute on function public.resolve_lesson_request(uuid, text) to authenticated;
