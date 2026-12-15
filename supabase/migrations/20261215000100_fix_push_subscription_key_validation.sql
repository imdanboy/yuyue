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
     or char_length(p_p256dh) not between 20 and 256
     or p_p256dh !~ '^[A-Za-z0-9_-]+$'
     or char_length(p_auth) not between 16 and 128
     or p_auth !~ '^[A-Za-z0-9_-]+$' then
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
