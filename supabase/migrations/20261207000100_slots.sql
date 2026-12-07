create table public.slots (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id),
  starts_at timestamptz not null,
  duration_min integer not null default 60 check (duration_min between 15 and 240),
  capacity integer not null default 1 check (capacity between 1 and 3),
  approval_mode text not null default 'instant' check (approval_mode in ('instant', 'approval')),
  status text not null default 'open' check (status in ('open', 'closed')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create index slots_open_starts_at_idx on public.slots (starts_at) where status = 'open';

alter table public.slots enable row level security;
alter table public.slots force row level security;

grant select on public.slots to authenticated;
grant all on public.slots to service_role;

create policy "active members can read open slots"
  on public.slots for select to authenticated
  using (status = 'open' and (select public.is_active_member()));
