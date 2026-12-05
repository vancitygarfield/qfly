create table velo_private.booking_bike_swaps (
  seq bigint generated always as identity primary key,
  request_id uuid not null unique,
  booking_id uuid not null references public.velo_bookings(id) on delete cascade,
  from_bike text not null references public.velo_bikes(id),
  to_bike text not null references public.velo_bikes(id),
  starts_at bigint not null,
  ends_at bigint not null,
  reason text not null check (length(reason) <= 240),
  staff_id uuid not null,
  staff_name text not null,
  changed_at bigint not null
);
create index booking_bike_swaps_by_booking on velo_private.booking_bike_swaps(booking_id, seq desc);
alter table velo_private.booking_bike_swaps enable row level security;
revoke all on velo_private.booking_bike_swaps from public, anon, authenticated;

create function velo_private.available_bikes(p_station text, p_type text, p_start bigint, p_end bigint,
  p_now bigint, p_exclude uuid, p_enforce_pause boolean)
returns table(id text) language sql stable set search_path = '' as $$
  select bike.id from public.velo_bikes bike
  join public.velo_stations s on s.id = bike.station_id and s.active
  where bike.station_id = p_station and bike.type_id = p_type and bike.active
    and (not p_enforce_pause or s.pause_until is null or p_start >= s.pause_until or exists (
      select 1 from public.velo_bookings ride where ride.id = p_exclude and ride.station_id = p_station and ride.status = 'picked_up'
    ))
    and not exists (select 1 from velo_private.bike_repairs r where r.bike_id = bike.id)
    and not exists (
      select 1 from public.velo_bookings b
      where b.bike_id = bike.id and b.id is distinct from p_exclude and b.status in ('booked', 'picked_up')
        and ((b.starts_at < p_end and p_start < b.ends_at) or (b.status = 'picked_up' and b.ends_at <= p_now))
    );
$$;

create or replace function velo_private.available_bikes(p_station text, p_type text, p_start bigint, p_end bigint,
  p_now bigint, p_exclude uuid)
returns table(id text) language sql stable set search_path = '' as $$
  select id from velo_private.available_bikes(p_station, p_type, p_start, p_end, p_now, p_exclude, true);
$$;

create function velo_private.booking_replacements(p_booking public.velo_bookings, p_now bigint)
returns table(id text) language sql stable set search_path = '' as $$
  select available.id from velo_private.available_bikes(p_booking.station_id, p_booking.type_id,
    case when p_now >= p_booking.starts_at - 900000 then least(p_now, p_booking.starts_at) else p_booking.starts_at end,
    p_booking.ends_at, p_now, p_booking.id, false) available
  where p_booking.status = 'booked' and p_booking.ends_at > p_now and available.id <> p_booking.bike_id;
$$;

create function velo_private.staff_booking_bike_swaps(p_booking uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare booking public.velo_bookings;
declare current_ms bigint := floor(extract(epoch from statement_timestamp()) * 1000)::bigint;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  select * into booking from public.velo_bookings where id = p_booking;
  if not found then raise exception 'Бронь не найдена.'; end if;
  return jsonb_build_object('currentBike', booking.bike_id,
    'candidates', (select coalesce(jsonb_agg(a.id order by a.id), '[]'::jsonb) from velo_private.booking_replacements(booking, current_ms) a),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('from', e.from_bike, 'to', e.to_bike,
      'reason', e.reason, 'staffName', e.staff_name, 'changedAt', e.changed_at) order by e.seq desc), '[]'::jsonb)
      from (select * from velo_private.booking_bike_swaps where booking_id = p_booking order by seq desc limit 50) e));
end;
$$;

create function velo_private.swap_booked_bike(p_booking uuid, p_from text, p_to text, p_start bigint, p_end bigint,
  p_request uuid, p_reason text)
returns public.velo_bookings language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare actor_name text;
declare current_ms bigint;
declare booking public.velo_bookings;
declare old velo_private.booking_bike_swaps;
declare reason_text text := coalesce(trim(both E' \t\r\n' from p_reason), '');
begin
  select coalesce(p.name, '') into actor_name from public.velo_staff s
    left join public.velo_profiles p on p.user_id = s.user_id where s.user_id = actor;
  if not found then raise exception 'Раздел для сотрудников.' using errcode = '42501'; end if;
  if p_request is null or p_from is null or p_to is null or p_to = p_from or
     p_start is null or p_end is null or p_start >= p_end then
    raise exception 'Проверьте выбранный велосипед и время брони.';
  end if;
  if length(reason_text) > 240 then raise exception 'Причина должна содержать не больше 240 символов.'; end if;
  select * into booking from public.velo_bookings where id = p_booking;
  if not found then raise exception 'Бронь не найдена.'; end if;
  -- Share the station lock with bookings, repairs, transfers and handovers.
  perform 1 from public.velo_stations where id = booking.station_id for update;
  select * into booking from public.velo_bookings where id = p_booking for update;
  if not found then raise exception 'Бронь не найдена.'; end if;
  select * into old from velo_private.booking_bike_swaps where request_id = p_request;
  if found then
    if old.booking_id = p_booking and old.staff_id = actor and old.from_bike = p_from and old.to_bike = p_to and
      old.starts_at = p_start and old.ends_at = p_end and old.reason = reason_text then return booking; end if;
    raise exception 'Этот запрос уже использован для другой замены.';
  end if;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  if booking.status <> 'booked' or booking.ends_at <= current_ms then
    raise exception 'Заменить велосипед можно только до выдачи.';
  end if;
  if booking.bike_id <> p_from or booking.starts_at <> p_start or booking.ends_at <> p_end then
    raise exception 'Бронь изменилась. Обновите карточку и проверьте назначение.';
  end if;
  if not exists (select 1 from velo_private.booking_replacements(booking, current_ms) where id = p_to) then
    raise exception 'Этот велосипед уже недоступен. Обновите список.';
  end if;
  update public.velo_bookings set bike_id = p_to where id = p_booking returning * into booking;
  insert into velo_private.booking_bike_swaps(request_id, booking_id, from_bike, to_bike, starts_at, ends_at, reason, staff_id, staff_name, changed_at)
    values(p_request, p_booking, p_from, p_to, p_start, p_end, reason_text, actor, actor_name, current_ms);
  return booking;
end;
$$;

create function public.velo_staff_booking_bike_swaps(p_booking uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.staff_booking_bike_swaps(p_booking);
$$;

create function public.velo_swap_booked_bike(p_booking uuid, p_from text, p_to text, p_start bigint, p_end bigint,
  p_request uuid, p_reason text)
returns public.velo_bookings language sql security invoker set search_path = '' as $$
  select velo_private.swap_booked_bike(p_booking, p_from, p_to, p_start, p_end, p_request, p_reason);
$$;

revoke all on function velo_private.available_bikes(text,text,bigint,bigint,bigint,uuid,boolean),
  velo_private.booking_replacements(public.velo_bookings,bigint) from public, anon, authenticated;
revoke all on function velo_private.staff_booking_bike_swaps(uuid), velo_private.swap_booked_bike(uuid,text,text,bigint,bigint,uuid,text),
  public.velo_staff_booking_bike_swaps(uuid), public.velo_swap_booked_bike(uuid,text,text,bigint,bigint,uuid,text) from public, anon, authenticated;
grant execute on function velo_private.staff_booking_bike_swaps(uuid), velo_private.swap_booked_bike(uuid,text,text,bigint,bigint,uuid,text),
  public.velo_staff_booking_bike_swaps(uuid), public.velo_swap_booked_bike(uuid,text,text,bigint,bigint,uuid,text) to authenticated;

create function velo_private.catalog_capabilities() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('bookingGroupLimit', 4, 'monthlyRideGoal', true, 'bookingBikeSwap', true);
$$;
revoke all on function velo_private.catalog_capabilities() from public, anon, authenticated;
grant execute on function velo_private.catalog_capabilities() to anon, authenticated;

create or replace function public.velo_catalog() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'settings', jsonb_build_object('timeZone', s.timezone, 'opensHour', s.opens_hour, 'closesHour', s.closes_hour,
      'bookingDays', s.booking_days, 'durations', s.durations, 'demo', s.demo_catalog) || velo_private.catalog_capabilities(),
    'types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_bike_types t), '[]'::jsonb),
    'stations', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_stations t), '[]'::jsonb),
    'bikes', coalesce((select jsonb_agg(to_jsonb(b) order by b.id)
      from public.velo_bikes b join public.velo_stations t on t.id = b.station_id where b.active and t.active), '[]'::jsonb),
    'routes', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.velo_routes r join public.velo_stations t on t.id = r.station_id where r.active and t.active), '[]'::jsonb)
  ) from public.velo_settings s where s.id;
$$;

