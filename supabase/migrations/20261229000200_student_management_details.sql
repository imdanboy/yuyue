-- Keep a teacher-visible contact email on the RLS-protected student profile.
alter table public.invites
  add column student_name text,
  add constraint invites_student_name_check check (
    student_name is null or char_length(btrim(student_name)) between 1 and 120
  );

grant insert (student_name) on public.invites to authenticated;

alter table public.profiles add column email text;

update public.profiles p
set email = lower(trim(u.email)),
    name = coalesce(
      nullif(btrim(p.name), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
      split_part(lower(u.email), '@', 1)
    )
from auth.users u
where u.id = p.id;

do $$
begin
  if exists (select 1 from public.profiles where email is null or btrim(email) = '') then
    raise exception 'Every existing profile must have a verified email before this migration';
  end if;
  if exists (select 1 from public.profiles where btrim(name) = '') then
    raise exception 'Every existing profile must have a display name before this migration';
  end if;
end;
$$;

alter table public.profiles
  alter column email set not null,
  alter column name drop default,
  add constraint profiles_email_normalized_check check (email = lower(btrim(email))),
  add constraint profiles_name_not_blank_check check (char_length(btrim(name)) > 0);

create unique index profiles_email_unique_idx on public.profiles (email);

create or replace function public.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  if new.email is not null then
    update public.profiles
    set email = lower(btrim(new.email))
    where id = new.id and email is distinct from lower(btrim(new.email));
  end if;
  return new;
end;
$$;

revoke all on function public.sync_profile_email_from_auth() from public, anon, authenticated;
create trigger auth_users_sync_profile_email
  after update of email on auth.users
  for each row execute function public.sync_profile_email_from_auth();

create table public.student_private_details (
  student_id uuid primary key references public.profiles (id) on delete cascade,
  age smallint check (age is null or age between 1 and 120),
  lesson_note text not null default '' check (char_length(lesson_note) <= 1000),
  updated_by uuid not null references public.profiles (id),
  updated_at timestamptz not null default now()
);

alter table public.student_private_details enable row level security;
alter table public.student_private_details force row level security;

grant select, insert, update, delete on public.student_private_details to authenticated;
grant all on public.student_private_details to service_role;

create policy "admins manage private student details"
  on public.student_private_details for all to authenticated
  using ((select public.is_active_admin()))
  with check ((select public.is_active_admin()));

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
  v_invited_name text;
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
    and i.expires_at > now()
  returning i.student_name into v_invited_name;

  if not found then
    raise exception 'invite_invalid_or_unavailable';
  end if;

  insert into public.profiles (id, email, role, status, name)
  values (
    v_user_id,
    v_email,
    'student',
    'active',
    left(coalesce(nullif(btrim(v_invited_name), ''), nullif(btrim(v_name), ''), split_part(v_email, '@', 1)), 120)
  );
end;
$$;

revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
