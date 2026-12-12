create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.slots (id),
  user_id uuid not null references public.profiles (id),
  status text not null check (status in ('confirmed', 'pending', 'cancelled')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint bookings_cancelled_at_matches_status check (
    (status = 'cancelled') = (cancelled_at is not null)
  )
);

create index bookings_slot_status_idx on public.bookings (slot_id, status);
create index bookings_user_created_idx on public.bookings (user_id, created_at desc);
create unique index bookings_one_active_per_student_slot_idx
  on public.bookings (slot_id, user_id)
  where status in ('confirmed', 'pending');

alter table public.bookings enable row level security;
alter table public.bookings force row level security;

revoke insert, update, delete on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;
grant all on public.bookings to service_role;

create policy "students read their bookings and admins read all"
  on public.bookings for select to authenticated
  using (
    (user_id = (select auth.uid()) and (select public.is_active_member()))
    or (select public.is_active_admin())
  );

create policy "admins can read all slots"
  on public.slots for select to authenticated
  using ((select public.is_active_admin()));

create policy "students can read slots tied to their bookings"
  on public.slots for select to authenticated
  using (
    (select public.is_active_member())
    and exists (
      select 1 from public.bookings b
      where b.slot_id = slots.id and b.user_id = (select auth.uid())
    )
  );

-- Serialize slot creation and reject overlaps, including concurrent admin requests.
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
  ) then
    raise exception 'slot_time_conflict';
  end if;

  return new;
end;
$$;

create trigger slots_prevent_overlapping_times
  before insert or update of starts_at, duration_min on public.slots
  for each row execute function public.prevent_overlapping_slots();

create or replace function public.create_slot(
  p_starts_at timestamptz,
  p_duration_min integer,
  p_capacity integer,
  p_approval_mode text,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_slot_id uuid;
begin
  if not (select public.is_active_admin()) then
    raise exception 'admin_required';
  end if;
  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'slot_must_be_in_future';
  end if;

  -- The trigger also rejects overlap; take the same lock before checking so
  -- separate create_slot RPC calls cannot race past one another.
  perform pg_catalog.pg_advisory_xact_lock(728401);
  if exists (
    select 1
    from public.slots s
    where pg_catalog.tstzrange(
      s.starts_at,
      s.starts_at + (s.duration_min * interval '1 minute'),
      '[)'
    ) && pg_catalog.tstzrange(
      p_starts_at,
      p_starts_at + (p_duration_min * interval '1 minute'),
      '[)'
    )
  ) then
    raise exception 'slot_time_conflict';
  end if;

  insert into public.slots (created_by, starts_at, duration_min, capacity, approval_mode, note)
  values (auth.uid(), p_starts_at, p_duration_min, p_capacity, p_approval_mode, coalesce(p_note, ''))
  returning id into v_slot_id;

  return v_slot_id;
end;
$$;

create or replace function public.set_slot_status(p_slot_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  if not (select public.is_active_admin()) then
    raise exception 'admin_required';
  end if;
  if p_status not in ('open', 'closed') then
    raise exception 'invalid_slot_status';
  end if;

  update public.slots
  set status = p_status
  where id = p_slot_id;

  if not found then
    raise exception 'slot_not_found';
  end if;
end;
$$;

create or replace function public.book_slot(p_slot_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_slot public.slots%rowtype;
  v_active_count integer;
  v_booking_id uuid;
begin
  if v_user_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.role = 'student' and p.status = 'active'
  ) then
    raise exception 'active_member_required';
  end if;

  select * into v_slot
  from public.slots
  where id = p_slot_id
  for update;

  if not found or v_slot.status <> 'open' or v_slot.starts_at <= now() then
    raise exception 'slot_unavailable';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.slot_id = p_slot_id and b.user_id = v_user_id
      and b.status in ('confirmed', 'pending')
  ) then
    raise exception 'already_booked';
  end if;

  select count(*) into v_active_count
  from public.bookings b
  where b.slot_id = p_slot_id and b.status in ('confirmed', 'pending');

  if v_active_count >= v_slot.capacity then
    raise exception 'slot_full';
  end if;

  insert into public.bookings (slot_id, user_id, status)
  values (
    p_slot_id,
    v_user_id,
    case when v_slot.approval_mode = 'instant' then 'confirmed' else 'pending' end
  )
  returning id into v_booking_id;

  return v_booking_id;
end;
$$;

create or replace function public.cancel_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_admin boolean := (select public.is_active_admin());
  v_booking public.bookings%rowtype;
  v_starts_at timestamptz;
begin
  if v_user_id is null or (not v_is_admin and not (select public.is_active_member())) then
    raise exception 'active_member_required';
  end if;

  select b.* into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found then
    raise exception 'booking_not_found';
  end if;
  select s.starts_at into v_starts_at
  from public.slots s
  where s.id = v_booking.slot_id;
  if not v_is_admin and v_booking.user_id <> v_user_id then
    raise exception 'booking_not_found';
  end if;
  if v_booking.status = 'cancelled' then
    raise exception 'booking_already_cancelled';
  end if;
  if not v_is_admin and v_starts_at < now() + interval '24 hours' then
    raise exception 'cancellation_deadline_passed';
  end if;

  update public.bookings
  set status = 'cancelled', cancelled_at = now()
  where id = p_booking_id;
end;
$$;

create or replace function public.resolve_booking(p_booking_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_booking public.bookings%rowtype;
  v_starts_at timestamptz;
begin
  if not (select public.is_active_admin()) then
    raise exception 'admin_required';
  end if;
  if p_status not in ('confirmed', 'cancelled') then
    raise exception 'invalid_booking_status';
  end if;

  select b.* into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found or v_booking.status = 'cancelled' then
    raise exception 'booking_not_found_or_cancelled';
  end if;
  select s.starts_at into v_starts_at
  from public.slots s
  where s.id = v_booking.slot_id;
  if p_status = 'confirmed' then
    if v_booking.status <> 'pending' then
      raise exception 'booking_not_pending';
    end if;
    if v_starts_at <= now() then
      raise exception 'slot_already_started';
    end if;
    update public.bookings set status = 'confirmed' where id = p_booking_id;
  else
    update public.bookings
    set status = 'cancelled', cancelled_at = now()
    where id = p_booking_id;
  end if;
end;
$$;

create or replace function public.get_slot_availability(p_slot_ids uuid[])
returns table (slot_id uuid, remaining integer, my_status text)
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  if auth.uid() is null or not (select public.is_active_member()) then
    raise exception 'active_member_required';
  end if;

  return query
  select s.id,
    greatest(s.capacity - (
      select count(*)::integer from public.bookings b
      where b.slot_id = s.id and b.status in ('confirmed', 'pending')
    ), 0),
    (select b.status from public.bookings b
      where b.slot_id = s.id and b.user_id = auth.uid()
        and b.status in ('confirmed', 'pending')
      limit 1)
  from public.slots s
  where s.id = any(coalesce(p_slot_ids, array[]::uuid[]))
    and s.status = 'open'
    and s.starts_at > now();
end;
$$;

revoke all on function public.prevent_overlapping_slots() from public, anon, authenticated;
revoke all on function public.create_slot(timestamptz, integer, integer, text, text) from public, anon;
revoke all on function public.set_slot_status(uuid, text) from public, anon;
revoke all on function public.book_slot(uuid) from public, anon;
revoke all on function public.cancel_booking(uuid) from public, anon;
revoke all on function public.resolve_booking(uuid, text) from public, anon;
revoke all on function public.get_slot_availability(uuid[]) from public, anon;

grant execute on function public.create_slot(timestamptz, integer, integer, text, text) to authenticated;
grant execute on function public.set_slot_status(uuid, text) to authenticated;
grant execute on function public.book_slot(uuid) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.resolve_booking(uuid, text) to authenticated;
grant execute on function public.get_slot_availability(uuid[]) to authenticated;

create policy "admins can create invites"
  on public.invites for insert to authenticated
  with check ((select public.is_active_admin()) and created_by = (select auth.uid()));

create policy "admins can update student status"
  on public.profiles for update to authenticated
  using ((select public.is_active_admin()) and role = 'student')
  with check ((select public.is_active_admin()) and role = 'student');

revoke insert, update, delete on public.slots from anon, authenticated;
revoke insert, update, delete on public.invites from anon, authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;
grant insert (token_hash, created_by, email, expires_at) on public.invites to authenticated;
grant update (status) on public.profiles to authenticated;
