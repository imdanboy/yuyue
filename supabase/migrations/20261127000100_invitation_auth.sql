create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'student' check (role in ('admin', 'student')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  name text not null default '',
  created_at timestamptz not null default now()
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  created_by uuid not null references public.profiles (id),
  email text,
  reserved_email text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid references auth.users (id),
  used_at timestamptz,
  constraint invites_email_normalized check (email is null or email = lower(trim(email))),
  constraint invites_reserved_email_normalized check (
    reserved_email is null or reserved_email = lower(trim(reserved_email))
  ),
  constraint invites_use_pair check ((used_by is null) = (used_at is null))
);

create index invites_available_idx on public.invites (expires_at) where used_at is null;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.invites enable row level security;
alter table public.invites force row level security;

grant select on public.profiles, public.invites to authenticated;
grant all on public.profiles, public.invites to service_role;

create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
  );
$$;

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role = 'admin'
  );
$$;

revoke all on function public.is_active_member() from public, anon;
revoke all on function public.is_active_admin() from public, anon;
grant execute on function public.is_active_member() to authenticated;
grant execute on function public.is_active_admin() to authenticated;

create policy "members can read their active profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) and status = 'active');

create policy "admins can read profiles"
  on public.profiles for select to authenticated
  using ((select public.is_active_admin()));

create policy "admins can read invites"
  on public.invites for select to authenticated
  using ((select public.is_active_admin()));

create or replace function public.reserve_invite_for_email(
  p_token_hash text,
  p_email text
)
returns boolean
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  if exists (
    select 1
    from auth.users u
    join public.profiles p on p.id = u.id
    where lower(u.email) = lower(trim(p_email))
  ) then
    return false;
  end if;

  update public.invites i
  set reserved_email = lower(trim(p_email))
  where i.token_hash = p_token_hash
    and i.used_at is null
    and i.expires_at > now()
    and (i.email is null or i.email = lower(trim(p_email)))
    and (i.reserved_email is null or i.reserved_email = lower(trim(p_email)));

  return found;
end;
$$;

revoke all on function public.reserve_invite_for_email(text, text) from public, anon, authenticated;
grant execute on function public.reserve_invite_for_email(text, text) to service_role;

create or replace function public.accept_invite(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_name text;
  v_token_hash text;
begin
  if v_user_id is null then
    raise exception 'authentication_required';
  end if;

  if p_code is null or char_length(p_code) < 32 or char_length(p_code) > 128
     or p_code !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'invite_invalid_or_unavailable';
  end if;

  select lower(u.email), coalesce(u.raw_user_meta_data ->> 'name', '')
    into v_email, v_name
  from auth.users u
  where u.id = v_user_id
    and u.email_confirmed_at is not null;

  if v_email is null then
    raise exception 'verified_email_required';
  end if;

  if exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'profile_already_exists';
  end if;

  v_token_hash := encode(extensions.digest(convert_to(p_code, 'UTF8'), 'sha256'), 'hex');

  update public.invites i
  set used_by = v_user_id,
      used_at = now()
  where i.token_hash = v_token_hash
    and i.reserved_email = v_email
    and i.used_at is null
    and i.expires_at > now();

  if not found then
    raise exception 'invite_invalid_or_unavailable';
  end if;

  insert into public.profiles (id, role, status, name)
  values (v_user_id, 'student', 'active', left(v_name, 120));
end;
$$;

revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
