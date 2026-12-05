create table velo_private.booking_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  request_key uuid not null,
  station_id text not null references public.velo_stations,
  type_id text not null references public.velo_bike_types,
  hours integer not null check (hours > 0),
  starts_at bigint not null,
  quantity integer not null check (quantity between 2 and 4),
  unique (user_id, request_key)
);
alter table velo_private.booking_groups enable row level security;
revoke all on velo_private.booking_groups from public, anon, authenticated;
alter table public.velo_bookings add column group_id uuid references velo_private.booking_groups(id) on delete set null;
create index velo_bookings_by_group on public.velo_bookings(group_id) where group_id is not null;

create function velo_private.booking_group(p_group uuid, p_request uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'stationId', g.station_id, 'type', g.type_id, 'hours', g.hours,
    'startsAt', g.starts_at, 'quantity', g.quantity, 'bookings', (
      select coalesce(jsonb_agg(to_jsonb(b) - 'user_id' - 'request_key' order by b.bike_id, b.id), '[]'::jsonb)
      from public.velo_bookings b where b.group_id = g.id and b.user_id = g.user_id
    ))
  from velo_private.booking_groups g where g.user_id = (select auth.uid())
    and (g.id = p_group or p_group is null and g.request_key = p_request);
$$;

create function velo_private.create_booking_group(p_station text, p_type text, p_hours integer, p_start bigint,
  p_quantity integer, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
declare saved velo_private.booking_groups;
declare started bigint;
declare child public.velo_bookings;
begin
  if owner_id is null then raise exception 'Войдите в кабинет.'; end if;
  if p_quantity is null or p_quantity not between 2 and 4 or p_request is null then
    raise exception 'Выберите от 2 до 4 велосипедов одной станции на один интервал.';
  end if;
  -- Match the order used by the single-booking allocator so station stock stays consistent.
  perform pg_advisory_xact_lock(hashtextextended('velo-user:' || owner_id::text, 0));
  select * into saved from velo_private.booking_groups where user_id = owner_id and request_key = p_request;
  if found then
    if saved.station_id is distinct from p_station or saved.type_id is distinct from p_type or
       saved.starts_at is distinct from p_start or saved.hours is distinct from p_hours or saved.quantity <> p_quantity then
      raise exception 'Этот запрос уже использован для другой группы.';
    end if;
    return velo_private.booking_group(saved.id);
  end if;
  perform 1 from public.velo_stations where id = p_station and active for update;
  if not found then raise exception 'Выберите работающую станцию.'; end if;
  perform 1 from public.velo_bike_types where id = p_type for share;
  if not found then raise exception 'Выберите тип велосипеда.'; end if;
  started := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  perform velo_private.validate_window(p_start, p_hours, started, false);
  if (select count(*) from velo_private.available_bikes(p_station, p_type, p_start, p_start + p_hours::bigint * 3600000, started)) < p_quantity then
    raise exception 'На выбранное время свободных велосипедов меньше, чем нужно для группы.';
  end if;
  insert into velo_private.booking_groups (user_id, request_key, station_id, type_id, hours, starts_at, quantity)
    values (owner_id, p_request, p_station, p_type, p_hours, p_start, p_quantity) returning * into saved;
  for i in 1..p_quantity loop
    child := velo_private.create_booking(p_station, p_type, p_hours, gen_random_uuid(), p_start, null, false);
    update public.velo_bookings set group_id = saved.id where id = child.id;
  end loop;
  return velo_private.booking_group(saved.id);
end;
$$;

create function public.velo_booking_group(p_group uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.booking_group(p_group);
$$;

create function public.velo_booking_group_by_request(p_request uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.booking_group(null, p_request);
$$;

create function public.velo_create_booking_group(p_station text, p_type text, p_hours integer, p_start bigint,
  p_quantity integer, p_request uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.create_booking_group(p_station, p_type, p_hours, p_start, p_quantity, p_request);
$$;

revoke all on function velo_private.booking_group(uuid,uuid), velo_private.create_booking_group(text,text,integer,bigint,integer,uuid),
  public.velo_booking_group(uuid), public.velo_booking_group_by_request(uuid), public.velo_create_booking_group(text,text,integer,bigint,integer,uuid) from public, anon, authenticated;
grant execute on function velo_private.booking_group(uuid,uuid), velo_private.create_booking_group(text,text,integer,bigint,integer,uuid),
  public.velo_booking_group(uuid), public.velo_booking_group_by_request(uuid), public.velo_create_booking_group(text,text,integer,bigint,integer,uuid) to authenticated;

create or replace function public.velo_catalog() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'settings', jsonb_build_object('timeZone', s.timezone, 'opensHour', s.opens_hour, 'closesHour', s.closes_hour,
      'bookingDays', s.booking_days, 'durations', s.durations, 'demo', s.demo_catalog, 'bookingGroupLimit', 4),
    'types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_bike_types t), '[]'::jsonb),
    'stations', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_stations t), '[]'::jsonb),
    'bikes', coalesce((select jsonb_agg(to_jsonb(b) order by b.id)
      from public.velo_bikes b join public.velo_stations t on t.id = b.station_id where b.active and t.active), '[]'::jsonb),
    'routes', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.velo_routes r join public.velo_stations t on t.id = r.station_id where r.active and t.active), '[]'::jsonb)
  ) from public.velo_settings s where s.id;
$$;

create function velo_private.rental_time_options(p_day date, p_station text, p_type text, p_hours integer,
  p_bike text, p_scope text, p_quantity integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare settings public.velo_settings;
declare selected public.velo_stations;
declare current_ms bigint := floor(extract(epoch from statement_timestamp()) * 1000)::bigint;
declare day_start bigint;
declare day_end bigint;
declare result jsonb;
begin
  if p_day is null or not isfinite(p_day) then raise exception 'Выберите дату проката.'; end if;
  if p_scope is null or p_scope not in ('station', 'nearby') then raise exception 'Выберите область поиска.'; end if;
  if p_quantity is null or p_quantity not between 1 and 4 or p_bike is not null and p_quantity > 1 then
    raise exception 'Проверьте количество велосипедов.';
  end if;
  select * into settings from public.velo_settings where id;
  if p_hours is null or not p_hours = any(settings.durations) then raise exception 'Выберите доступный тариф.'; end if;
  select * into selected from public.velo_stations where id = p_station and active;
  if not found or not exists (select 1 from public.velo_bike_types where id = p_type) then
    raise exception 'Проверьте станцию и велосипед.';
  end if;
  if p_bike is not null and not exists (select 1 from public.velo_bikes
    where id = p_bike and station_id = p_station and type_id = p_type and active) then
    raise exception 'Проверьте станцию и велосипед.';
  end if;
  day_start := floor(extract(epoch from (p_day::timestamp at time zone settings.timezone)) * 1000)::bigint;
  day_end := floor(extract(epoch from ((p_day + 1)::timestamp at time zone settings.timezone)) * 1000)::bigint;

  with nearest as (
    select s.id, (s.id = p_station) as focused,
      power(sin(radians((s.lat - selected.lat) / 2)), 2)
        + cos(radians(s.lat)) * cos(radians(selected.lat)) * power(sin(radians((s.lon - selected.lon) / 2)), 2) as proximity
    from public.velo_stations s
    where s.active and (p_scope = 'nearby' or s.id = p_station)
    order by focused desc, proximity, s.id
    limit 4
  ), slots as (
    select starts_at, starts_at + p_hours::bigint * 3600000 as ends_at
    from generate_series(
      ((greatest(current_ms + 1, day_start) + 1799999) / 1800000) * 1800000,
      least(day_end - 1, current_ms + settings.booking_days::bigint * 86400000), 1800000
    ) as intervals(starts_at)
    cross join lateral (select to_timestamp(starts_at / 1000.0) at time zone settings.timezone as local_start) t
    where t.local_start >= p_day + make_interval(hours => settings.opens_hour)
      and t.local_start + make_interval(hours => p_hours) <= p_day + make_interval(hours => settings.closes_hour)
  )
  select coalesce(jsonb_agg(jsonb_build_object('stationId', choices.id, 'startsAt', choices.starts_at,
    'endsAt', choices.ends_at, 'count', choices.free_count)
    order by choices.starts_at, choices.focused desc, choices.proximity, choices.id), '[]'::jsonb) into result
  from (
    select n.id, n.focused, n.proximity, times.starts_at, times.ends_at, times.free_count
    from nearest n
    cross join lateral (
      select s.starts_at, s.ends_at, availability.free_count from slots s
      cross join lateral (
        select count(*) as free_count from velo_private.available_bikes(n.id, p_type, s.starts_at, s.ends_at, current_ms) b
        where p_bike is null or not n.focused or b.id = p_bike
      ) availability
      where availability.free_count >= p_quantity order by s.starts_at limit case when p_scope = 'nearby' then 2 else 3 end
    ) times
    order by times.starts_at, n.focused desc, n.proximity, n.id limit 8
  ) choices;
  return jsonb_build_object('options', result);
end;
$$;



create or replace function velo_private.rental_time_options(p_day date, p_station text, p_type text, p_hours integer,
  p_bike text, p_scope text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.rental_time_options(p_day, p_station, p_type, p_hours, p_bike, p_scope, 1);
$$;

create function public.velo_group_rental_time_options(p_day date, p_station text, p_type text, p_hours integer,
  p_bike text, p_scope text, p_quantity integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.rental_time_options(p_day, p_station, p_type, p_hours, p_bike, p_scope, p_quantity);
$$;

revoke all on function velo_private.rental_time_options(date,text,text,integer,text,text,integer),
  public.velo_group_rental_time_options(date,text,text,integer,text,text,integer) from public, anon, authenticated;
grant execute on function velo_private.rental_time_options(date,text,text,integer,text,text,integer),
  public.velo_group_rental_time_options(date,text,text,integer,text,text,integer) to anon, authenticated;

