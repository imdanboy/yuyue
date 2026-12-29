-- Students may see which class times are occupied, without any booking identity or metadata.
create or replace function public.get_student_public_lesson_schedule(
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns table (starts_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
set row_security = off
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.profiles p
    where p.id = auth.uid() and p.role = 'student' and p.status = 'active'
  ) then
    raise exception 'active_student_required';
  end if;

  if p_starts_at is null or p_ends_at is null
    or p_ends_at <= p_starts_at
    or p_ends_at - p_starts_at > interval '42 days'
  then
    raise exception 'invalid_schedule_range';
  end if;

  return query
  select distinct s.starts_at
  from public.slots s
  join public.bookings b on b.slot_id = s.id
  where b.status = 'confirmed'
    and s.starts_at >= p_starts_at
    and s.starts_at < p_ends_at
  order by s.starts_at;
end;
$$;

revoke all on function public.get_student_public_lesson_schedule(timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_student_public_lesson_schedule(timestamptz, timestamptz)
  to authenticated;
