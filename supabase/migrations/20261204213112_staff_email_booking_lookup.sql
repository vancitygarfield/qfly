create function velo_private.staff_booking_email_lookup(p_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare email_text text := lower(trim(p_email));
declare now_ms bigint := floor(extract(epoch from statement_timestamp()) * 1000)::bigint;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  if email_text is null or length(email_text) > 254 or email_text !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Введите корректный email.';
  end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(b) - 'user_id' - 'request_key'
      order by (b.status = 'picked_up') desc, b.starts_at, b.id), '[]'::jsonb)
    from auth.users u join public.velo_bookings b on b.user_id = u.id
    where lower(u.email) = email_text and (b.status = 'picked_up' or (b.status = 'booked' and b.ends_at > now_ms))
  );
end;
$$;

create function public.velo_staff_booking_email_lookup(p_email text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.staff_booking_email_lookup(p_email);
$$;

revoke all on function velo_private.staff_booking_email_lookup(text), public.velo_staff_booking_email_lookup(text) from public, anon, authenticated;
grant execute on function velo_private.staff_booking_email_lookup(text), public.velo_staff_booking_email_lookup(text) to authenticated;

create or replace function velo_private.catalog_capabilities() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('bookingGroupLimit', 4, 'monthlyRideGoal', true, 'bookingBikeSwap', true, 'staffEmailLookup', true);
$$;
