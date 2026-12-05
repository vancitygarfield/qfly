create function velo_private.available_bikes(p_station text, p_type text, p_start bigint, p_end bigint, p_now bigint,
  p_exclude uuid)
returns table(id text) language sql stable set search_path = '' as $$
  select bike.id from public.velo_bikes bike
  where bike.station_id = p_station and bike.type_id = p_type and bike.active
    and not exists (select 1 from velo_private.bike_repairs r where r.bike_id = bike.id)
    and not exists (
      select 1 from public.velo_bookings b
      where b.bike_id = bike.id and b.id is distinct from p_exclude and b.status in ('booked', 'picked_up')
        and ((b.starts_at < p_end and p_start < b.ends_at) or (b.status = 'picked_up' and b.ends_at <= p_now))
    );
$$;

create or replace function velo_private.available_bikes(p_station text, p_type text, p_start bigint, p_end bigint, p_now bigint)
returns table(id text) language sql stable set search_path = '' as $$
  select id from velo_private.available_bikes(p_station, p_type, p_start, p_end, p_now, null::uuid);
$$;

create function velo_private.reschedule_booking(p_id uuid, p_previous bigint, p_start bigint, p_save boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
declare booking public.velo_bookings;
declare current_ms bigint;
declare finish_ms bigint;
declare available boolean;
begin
  if owner_id is null then raise exception 'Войдите в кабинет.'; end if;
  select * into booking from public.velo_bookings where id = p_id and user_id = owner_id;
  if not found then raise exception 'Бронь не найдена.'; end if;
  if p_save is true then
    -- Booking, pickup and repairs already serialize writes with this lock.
    perform 1 from public.velo_stations where id = booking.station_id and active for update;
    if not found then raise exception 'Станция недоступна.'; end if;
    select * into booking from public.velo_bookings where id = p_id and user_id = owner_id;
    if not found then raise exception 'Бронь не найдена.'; end if;
  end if;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  if booking.status <> 'booked' or booking.starts_now or booking.starts_at <= current_ms
    then raise exception 'Эту бронь уже нельзя перенести.'; end if;
  if p_previous is null or p_start is null then raise exception 'Выберите новое время.'; end if;
  if p_save is true and booking.starts_at = p_start then
    return jsonb_build_object('booking', to_jsonb(booking) - 'request_key' - 'user_id');
  end if;
  if booking.starts_at <> p_previous then raise exception 'Время брони изменилось. Обновите билет.'; end if;
  perform velo_private.validate_window(p_start, booking.hours, current_ms, false);
  finish_ms := p_start + booking.hours::bigint * 3600000;
  available := exists (
    select 1 from velo_private.available_bikes(booking.station_id, booking.type_id, p_start, finish_ms, current_ms, p_id) a
    join public.velo_stations s on s.id = booking.station_id and s.active where a.id = booking.bike_id
  );
  if p_save is not true then return jsonb_build_object('available', available); end if;
  if not available then raise exception 'Это время уже занято. Выберите другой интервал.'; end if;
  update public.velo_bookings set starts_at = p_start, ends_at = finish_ms where id = p_id returning * into booking;
  return jsonb_build_object('booking', to_jsonb(booking) - 'request_key' - 'user_id');
end;
$$;

create function public.velo_reschedule_booking(p_id uuid, p_previous bigint, p_start bigint, p_save boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.reschedule_booking(p_id, p_previous, p_start, p_save);
$$;

revoke all on function velo_private.available_bikes(text, text, bigint, bigint, bigint, uuid)
  from public, anon, authenticated;
revoke all on function velo_private.reschedule_booking(uuid, bigint, bigint, boolean),
  public.velo_reschedule_booking(uuid, bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function velo_private.reschedule_booking(uuid, bigint, bigint, boolean),
  public.velo_reschedule_booking(uuid, bigint, bigint, boolean) to authenticated;
