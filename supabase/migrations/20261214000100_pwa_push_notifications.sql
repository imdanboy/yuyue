create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique
    check (char_length(endpoint) <= 2048 and endpoint like 'https://%'),
  p256dh text not null check (char_length(p256dh) between 20 and 256),
  auth text not null check (char_length(auth) between 16 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant all on public.push_subscriptions to service_role;

create table public.push_notification_jobs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (
    kind in ('confirmed', 'cancelled', 'reminder_24h', 'reminder_1h')
  ),
  scheduled_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  sent_at timestamptz,
  cancelled_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (booking_id, kind)
);

create index push_notification_jobs_due_idx
  on public.push_notification_jobs (scheduled_at, next_attempt_at)
  where sent_at is null and cancelled_at is null;

alter table public.push_notification_jobs enable row level security;
alter table public.push_notification_jobs force row level security;
revoke all on public.push_notification_jobs from anon, authenticated;
grant all on public.push_notification_jobs to service_role;

create or replace function public.clear_student_push_on_suspension()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  if new.role = 'student'
     and new.status = 'suspended'
     and old.status is distinct from new.status then
    delete from public.push_subscriptions
    where user_id = new.id;

    update public.push_notification_jobs
    set cancelled_at = now(), locked_until = null
    where user_id = new.id
      and sent_at is null
      and cancelled_at is null;
  end if;
  return new;
end;
$$;

create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.role = 'student' and p.status = 'active'
  ) then
    raise exception 'active_student_required';
  end if;

  if p_endpoint is null or p_p256dh is null or p_auth is null
     or char_length(p_endpoint) > 2048
     or not (
       p_endpoint ~ '^https://fcm\.googleapis\.com/'
       or p_endpoint ~ '^https://([a-z0-9-]+\.)*push\.apple\.com/'
       or p_endpoint ~ '^https://([a-z0-9-]+\.)*push\.services\.mozilla\.com/'
       or p_endpoint ~ '^https://([a-z0-9-]+\.)+notify\.windows\.com/'
     )
     or p_p256dh !~ '^[A-Za-z0-9_-]{20,256}$'
     or p_auth !~ '^[A-Za-z0-9_-]{16,128}$' then
    raise exception 'invalid_push_subscription';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_user_id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
  set p256dh = excluded.p256dh,
      auth = excluded.auth,
      updated_at = now()
  where public.push_subscriptions.user_id = excluded.user_id;

  if not found then
    raise exception 'push_subscription_owned_by_another_user';
  end if;
end;
$$;

create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.role = 'student' and p.status = 'active'
  ) then
    raise exception 'active_student_required';
  end if;

  delete from public.push_subscriptions
  where user_id = v_user_id and endpoint = p_endpoint;
end;
$$;

create or replace function public.create_booking_push_jobs()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_starts_at timestamptz;
  v_transitioned_to_confirmed boolean := false;
begin
  if TG_OP = 'INSERT' then
    v_transitioned_to_confirmed := new.status = 'confirmed';
  elsif old.status is distinct from new.status then
    v_transitioned_to_confirmed := new.status = 'confirmed';
  else
    return new;
  end if;

  select s.starts_at
    into v_starts_at
  from public.slots s
  where s.id = new.slot_id;

  if v_transitioned_to_confirmed then
    insert into public.push_notification_jobs (
      booking_id, user_id, kind, scheduled_at, payload
    )
    values
      (
        new.id, new.user_id, 'confirmed', now(),
        jsonb_build_object('starts_at', v_starts_at)
      )
    on conflict (booking_id, kind) do nothing;

    insert into public.push_notification_jobs (
      booking_id, user_id, kind, scheduled_at, payload
    )
    select
      new.id, new.user_id, reminder.kind, reminder.scheduled_at,
      jsonb_build_object('starts_at', v_starts_at)
    from (
      values
        ('reminder_24h'::text, v_starts_at - interval '24 hours'),
        ('reminder_1h'::text, v_starts_at - interval '1 hour')
    ) as reminder(kind, scheduled_at)
    where reminder.scheduled_at > now()
    on conflict (booking_id, kind) do nothing;
  elsif new.status = 'cancelled' then
    update public.push_notification_jobs
    set cancelled_at = now(), locked_until = null
    where booking_id = new.id
      and kind in ('reminder_24h', 'reminder_1h')
      and sent_at is null
      and cancelled_at is null;

    insert into public.push_notification_jobs (
      booking_id, user_id, kind, scheduled_at, payload
    )
    values (
      new.id, new.user_id, 'cancelled', now(),
      jsonb_build_object('starts_at', v_starts_at)
    )
    on conflict (booking_id, kind) do nothing;
  end if;

  return new;
end;
$$;

create trigger bookings_create_push_jobs
  after insert or update of status on public.bookings
  for each row execute function public.create_booking_push_jobs();

create trigger profiles_clear_push_on_suspension
  after update of status on public.profiles
  for each row execute function public.clear_student_push_on_suspension();

create or replace function public.claim_due_push_notifications(p_limit integer default 50)
returns table (
  id uuid,
  booking_id uuid,
  user_id uuid,
  kind text,
  payload jsonb,
  attempts integer
)
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  return query
  with due as (
    select j.id
    from public.push_notification_jobs j
    where j.sent_at is null
      and j.cancelled_at is null
      and j.scheduled_at <= now()
      and j.next_attempt_at <= now()
      and (j.locked_until is null or j.locked_until < now())
      and j.attempts < 5
    order by j.scheduled_at, j.created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  )
  update public.push_notification_jobs j
  set attempts = j.attempts + 1,
      locked_until = now() + interval '2 minutes'
  from due
  where j.id = due.id
  returning j.id, j.booking_id, j.user_id, j.kind, j.payload, j.attempts;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text) from public, anon;
revoke all on function public.remove_push_subscription(text) from public, anon;
revoke all on function public.create_booking_push_jobs() from public, anon, authenticated;
revoke all on function public.clear_student_push_on_suspension() from public, anon, authenticated;
revoke all on function public.claim_due_push_notifications(integer) from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;
grant execute on function public.claim_due_push_notifications(integer) to service_role;
