create function velo_private.extend_booking(p_id uuid, p_previous bigint, p_hours integer, p_total integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
declare booking public.velo_bookings;
declare current_ms bigint;
declare rate integer;
declare options jsonb;
declare offer jsonb;
begin
  if owner_id is null then raise exception 'Войдите в кабинет.'; end if;
  select * into booking from public.velo_bookings where id = p_id and user_id = owner_id;
  if not found then raise exception 'Бронь не найдена.'; end if;
  if p_hours is not null then
    perform 1 from public.velo_stations where id = booking.station_id and active for update;
    if not found then raise exception 'Станция недоступна.'; end if;
    select * into booking from public.velo_bookings where id = p_id and user_id = owner_id;
    if not found then raise exception 'Бронь не найдена.'; end if;
  end if;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  if booking.status <> 'picked_up' or not booking.starts_now or current_ms >= booking.ends_at
    then raise exception 'Тариф этой поездки уже нельзя продлить.'; end if;
  if p_previous is null then raise exception 'Проверьте время продления.'; end if;
  if p_hours = booking.hours and p_total = booking.total
    then return jsonb_build_object('booking', to_jsonb(booking) - 'request_key' - 'user_id'); end if;
  if p_previous <> booking.ends_at then raise exception 'Тариф изменился. Обновите экран поездки.'; end if;

  select t.price into rate from public.velo_bikes b
    join public.velo_stations s on s.id = b.station_id and s.active
    join public.velo_bike_types t on t.id = b.type_id
    where b.id = booking.bike_id and b.active and b.station_id = booking.station_id and b.type_id = booking.type_id;
  if not found then raise exception 'Велосипед недоступен.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'hours', duration,
    'endsAt', finish,
    'total', booking.total + (duration - booking.hours) * rate,
    'available', exists (
      select 1 from velo_private.available_bikes(booking.station_id, booking.type_id, booking.ends_at,
        finish, current_ms, p_id) where id = booking.bike_id
    )
  ) order by duration), '[]'::jsonb) into options
  from public.velo_settings s
  cross join lateral (select distinct unnest(s.durations) as duration) d
  cross join lateral (select booking.ends_at + (duration - booking.hours)::bigint * 3600000 as finish) f
  where s.id and duration > booking.hours;
  if p_hours is null then return jsonb_build_object('options', options); end if;
  select item into offer from jsonb_array_elements(options) as item where (item->>'hours')::integer = p_hours;
  if (offer->>'available')::boolean is distinct from true then raise exception 'Это время уже недоступно для продления.'; end if;
  if (offer->>'total')::integer is distinct from p_total then raise exception 'Стоимость изменилась. Проверьте тариф ещё раз.'; end if;
  update public.velo_bookings set hours = p_hours, ends_at = (offer->>'endsAt')::bigint, total = p_total
    where id = p_id returning * into booking;
  return jsonb_build_object('booking', to_jsonb(booking) - 'request_key' - 'user_id');
end;
$$;

create function public.velo_extend_booking(p_id uuid, p_previous bigint, p_hours integer, p_total integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.extend_booking(p_id, p_previous, p_hours, p_total);
$$;

revoke all on function velo_private.extend_booking(uuid, bigint, integer, integer),
  public.velo_extend_booking(uuid, bigint, integer, integer) from public, anon, authenticated;
grant execute on function velo_private.extend_booking(uuid, bigint, integer, integer),
  public.velo_extend_booking(uuid, bigint, integer, integer) to authenticated;
