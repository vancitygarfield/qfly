create schema velo_private;

create table public.velo_settings (
  id boolean primary key default true check (id),
  timezone text not null default 'Asia/Almaty',
  opens_hour integer not null default 8 check (opens_hour between 0 and 23),
  closes_hour integer not null default 21 check (closes_hour between 1 and 24 and closes_hour > opens_hour),
  booking_days integer not null default 7 check (booking_days between 1 and 30),
  durations integer[] not null default array[1, 2, 3, 4]
    check (cardinality(durations) > 0 and array_position(durations, null) is null and durations <@ array[1, 2, 3, 4]),
  demo_catalog boolean not null default false
);
insert into public.velo_settings default values;

create table public.velo_stations (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]*$'),
  name text not null,
  area text not null,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  active boolean not null default true,
  sort_order integer not null default 0
);
create table public.velo_bike_types (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]*$'),
  name text not null,
  description text not null,
  price integer not null check (price >= 0 and price <= 100000000),
  icon text not null default 'bike' check (icon in ('bike', 'bolt')),
  sort_order integer not null default 0
);
create table public.velo_bikes (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]*$'),
  station_id text not null references public.velo_stations,
  type_id text not null references public.velo_bike_types,
  active boolean not null default true
);
create index velo_bikes_station_type on public.velo_bikes (station_id, type_id) where active;
create table public.velo_routes (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]*$'),
  station_id text not null references public.velo_stations,
  name text not null,
  description text not null,
  points jsonb not null check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) >= 2),
  active boolean not null default true,
  sort_order integer not null default 0
);

create table public.velo_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 2 and 100),
  phone text not null default '' check (phone = '' or phone ~ '^\+?[[:digit:][:space:]()-]{7,18}$'),
  address text not null default '' check (length(address) <= 200)
);
create table public.velo_staff (
  user_id uuid primary key references auth.users on delete cascade
);
create table public.velo_favorites (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  station_id text not null references public.velo_stations,
  primary key (user_id, station_id)
);
create table public.velo_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  request_key uuid not null,
  station_id text not null references public.velo_stations,
  type_id text not null references public.velo_bike_types,
  bike_id text not null references public.velo_bikes,
  starts_at bigint not null,
  ends_at bigint not null,
  hours integer not null check (hours between 1 and 4),
  total integer not null check (total >= 0),
  status text not null check (status in ('booked', 'picked_up', 'returned', 'cancelled')),
  starts_now boolean not null default false,
  picked_up_at bigint,
  returned_at bigint,
  distance_meters bigint check (distance_meters between 0 and 9007199254740991),
  unique (user_id, request_key),
  check (ends_at = starts_at + hours::bigint * 3600000)
);
create index velo_bookings_by_user on public.velo_bookings (user_id, starts_at desc);
create index velo_bookings_bike_active on public.velo_bookings (bike_id, starts_at, ends_at)
  where status in ('booked', 'picked_up');

alter table public.velo_settings enable row level security;
alter table public.velo_stations enable row level security;
alter table public.velo_bike_types enable row level security;
alter table public.velo_bikes enable row level security;
alter table public.velo_routes enable row level security;
alter table public.velo_profiles enable row level security;
alter table public.velo_staff enable row level security;
alter table public.velo_favorites enable row level security;
alter table public.velo_bookings enable row level security;

revoke all on public.velo_settings, public.velo_stations, public.velo_bike_types, public.velo_bikes,
  public.velo_routes, public.velo_profiles, public.velo_staff, public.velo_favorites, public.velo_bookings
  from anon, authenticated;
grant select on public.velo_settings, public.velo_stations, public.velo_bike_types,
  public.velo_bikes, public.velo_routes to anon, authenticated;
grant select, insert, update on public.velo_profiles to authenticated;
grant select on public.velo_staff, public.velo_bookings to authenticated;
grant select, insert, delete on public.velo_favorites to authenticated;

create policy read_settings on public.velo_settings for select to anon, authenticated using (true);
create policy read_stations on public.velo_stations for select to anon, authenticated using (true);
create policy read_types on public.velo_bike_types for select to anon, authenticated using (true);
create policy read_bikes on public.velo_bikes for select to anon, authenticated using (active);
create policy read_routes on public.velo_routes for select to anon, authenticated using (active);
create policy read_self_profile on public.velo_profiles for select to authenticated using (user_id = (select auth.uid()));
create policy add_self_profile on public.velo_profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy update_self_profile on public.velo_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy read_self_staff on public.velo_staff for select to authenticated using (user_id = (select auth.uid()));
create policy read_self_favorites on public.velo_favorites for select to authenticated using (user_id = (select auth.uid()));
create policy add_self_favorites on public.velo_favorites for insert to authenticated with check (user_id = (select auth.uid()));
create policy delete_self_favorites on public.velo_favorites for delete to authenticated using (user_id = (select auth.uid()));
create policy read_bookings on public.velo_bookings for select to authenticated using (
  user_id = (select auth.uid()) or exists (select 1 from public.velo_staff where user_id = (select auth.uid()))
);

create function public.velo_catalog() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'settings', jsonb_build_object('timeZone', s.timezone, 'opensHour', s.opens_hour, 'closesHour', s.closes_hour,
      'bookingDays', s.booking_days, 'durations', s.durations, 'demo', s.demo_catalog),
    'types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_bike_types t), '[]'::jsonb),
    'stations', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_stations t), '[]'::jsonb),
    'bikes', coalesce((select jsonb_agg(to_jsonb(b) order by b.id)
      from public.velo_bikes b join public.velo_stations t on t.id = b.station_id where b.active and t.active), '[]'::jsonb),
    'routes', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.velo_routes r join public.velo_stations t on t.id = r.station_id where r.active and t.active), '[]'::jsonb)
  ) from public.velo_settings s where s.id;
$$;

create function velo_private.available_bikes(p_station text, p_type text, p_start bigint, p_end bigint, p_now bigint)
returns table(id text) language sql stable set search_path = '' as $$
  select bike.id from public.velo_bikes bike
  where bike.station_id = p_station and bike.type_id = p_type and bike.active
    and not exists (
      select 1 from public.velo_bookings b where b.bike_id = bike.id and b.status in ('booked', 'picked_up')
        and ((b.starts_at < p_end and p_start < b.ends_at) or (b.status = 'picked_up' and b.ends_at <= p_now))
    );
$$;

create function velo_private.validate_window(p_start bigint, p_hours integer, p_now bigint, p_immediate boolean)
returns void language plpgsql stable set search_path = '' as $$
declare settings public.velo_settings;
declare local_start timestamp;
begin
  select * into settings from public.velo_settings where id;
  if p_hours is null or not (p_hours = any(settings.durations)) then raise exception 'Выберите доступный тариф.'; end if;
  if p_immediate then return; end if;
  if p_start is null or p_start <= p_now or p_start > p_now + settings.booking_days::bigint * 86400000
      or p_start % 1800000 <> 0 then raise exception 'Выберите доступное время бронирования.'; end if;
  local_start := to_timestamp(p_start / 1000.0) at time zone settings.timezone;
  if local_start < date_trunc('day', local_start) + make_interval(hours => settings.opens_hour)
      or local_start + make_interval(hours => p_hours) > date_trunc('day', local_start) + make_interval(hours => settings.closes_hour)
      then raise exception 'Выберите время в пределах работы станции.'; end if;
end;
$$;

-- Availability needs to see reservations across accounts but reports counts only.
create function velo_private.availability(p_start bigint, p_hours integer, p_bike text, p_immediate boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
declare finish_ms bigint;
declare bike public.velo_bikes;
declare counts jsonb;
declare available boolean;
begin
  if p_bike is not null or p_immediate then
    select b.* into bike from public.velo_bikes b join public.velo_stations s on s.id = b.station_id
      where b.id = p_bike and b.active and s.active;
    if not found then raise exception 'Велосипед с таким кодом не найден.'; end if;
  end if;
  if p_immediate then
    return jsonb_build_object('startsAt', current_ms, 'slots', (
      select jsonb_agg(jsonb_build_object('hours', duration, 'endsAt', current_ms + duration * 3600000,
        'available', exists (select 1 from velo_private.available_bikes(bike.station_id, bike.type_id, current_ms,
          current_ms + duration * 3600000, current_ms) where id = p_bike)) order by duration)
      from public.velo_settings s cross join lateral unnest(s.durations) as d(duration) where s.id
    ));
  end if;
  perform velo_private.validate_window(p_start, p_hours, current_ms, false);
  finish_ms := p_start + p_hours * 3600000;
  select coalesce(jsonb_object_agg(s.id, coalesce((
    select jsonb_object_agg(t.id, (select count(*) from velo_private.available_bikes(s.id, t.id, p_start, finish_ms, current_ms)))
    from public.velo_bike_types t
  ), '{}'::jsonb)), '{}'::jsonb) into counts from public.velo_stations s where s.active;
  if p_bike is not null then
    available := exists (select 1 from velo_private.available_bikes(bike.station_id, bike.type_id, p_start, finish_ms, current_ms)
      where id = p_bike);
  end if;
  return jsonb_build_object('startsAt', p_start, 'endsAt', finish_ms, 'hours', p_hours, 'counts', counts, 'bikeAvailable', available);
end;
$$;

create function velo_private.create_booking(p_station text, p_type text, p_hours integer, p_request uuid,
  p_start bigint, p_bike text, p_immediate boolean)
returns public.velo_bookings language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
declare booking public.velo_bookings;
declare current_ms bigint;
declare start_ms bigint;
declare finish_ms bigint;
declare bike_id text;
declare rate integer;
begin
  if owner_id is null then raise exception 'Войдите в кабинет.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('velo-user:' || owner_id::text, 0));
  select * into booking from public.velo_bookings where user_id = owner_id and request_key = p_request;
  if found then
    if booking.station_id is distinct from p_station or booking.type_id is distinct from p_type
        or booking.hours is distinct from p_hours or booking.starts_now is distinct from p_immediate
        or (not p_immediate and booking.starts_at is distinct from p_start)
        or (p_bike is not null and booking.bike_id is distinct from p_bike)
        then raise exception 'Этот запрос уже использован для другой брони.'; end if;
    return booking;
  end if;
  perform 1 from public.velo_stations where id = p_station and active for update;
  if not found then raise exception 'Выберите работающую станцию.'; end if;
  select t.price into rate from public.velo_bike_types t where t.id = p_type;
  if not found then raise exception 'Выберите тип велосипеда.'; end if;
  if p_immediate and p_bike is null then raise exception 'Отсканируйте QR велосипеда.'; end if;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  perform velo_private.validate_window(p_start, p_hours, current_ms, p_immediate);
  start_ms := case when p_immediate then current_ms else p_start end;
  finish_ms := start_ms + p_hours * 3600000;
  select a.id into bike_id from velo_private.available_bikes(p_station, p_type, start_ms, finish_ms, current_ms) a
    where p_bike is null or a.id = p_bike order by a.id limit 1;
  if bike_id is null then raise exception 'Велосипед недоступен на это время.'; end if;
  insert into public.velo_bookings (user_id, request_key, station_id, type_id, bike_id, starts_at, ends_at,
    hours, total, status, starts_now, picked_up_at)
  values (owner_id, p_request, p_station, p_type, bike_id, start_ms, finish_ms, p_hours, p_hours * rate,
    case when p_immediate then 'picked_up' else 'booked' end, p_immediate, case when p_immediate then start_ms end)
  returning * into booking;
  return booking;
end;
$$;

create function velo_private.booking_action(p_id uuid, p_action text, p_distance text)
returns public.velo_bookings language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
declare is_staff boolean;
declare booking public.velo_bookings;
declare current_ms bigint;
declare meters bigint;
declare distance_input text := nullif(trim(p_distance), '');
begin
  if owner_id is null then raise exception 'Войдите в кабинет.'; end if;
  is_staff := exists (select 1 from public.velo_staff where user_id = owner_id);
  select * into booking from public.velo_bookings where id = p_id and (user_id = owner_id or is_staff);
  if not found then raise exception 'Бронь не найдена.'; end if;
  perform 1 from public.velo_stations where id = booking.station_id for update;
  select * into booking from public.velo_bookings where id = p_id;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  if p_action = 'cancel' and booking.status = 'booked' and current_ms < booking.ends_at and
    (is_staff or booking.starts_now or current_ms < booking.starts_at) then
    update public.velo_bookings set status = 'cancelled' where id = p_id returning * into booking;
  elsif p_action = 'pickup' and is_staff and booking.status = 'booked' and
    current_ms >= booking.starts_at - 900000 and current_ms < booking.ends_at then
    if exists (select 1 from public.velo_bookings b where b.bike_id = booking.bike_id and b.id <> p_id
        and (b.status = 'picked_up' or (b.status = 'booked' and b.starts_at <= current_ms and b.ends_at > current_ms)))
        then raise exception 'Велосипед занят в предыдущей брони.'; end if;
    update public.velo_bookings set status = 'picked_up', picked_up_at = current_ms where id = p_id returning * into booking;
  elsif p_action = 'return' and booking.starts_now and booking.status = 'returned' then
    return booking;
  elsif p_action = 'return' and (is_staff or booking.starts_now) and booking.status = 'picked_up' then
    if distance_input is not null then
      if length(distance_input) > 17 or distance_input !~ '^[0-9]+([,.][0-9]{1,3})?$'
        then raise exception 'Введите пробег в километрах, например 12,5.'; end if;
      meters := (replace(distance_input, ',', '.')::numeric * 1000)::bigint;
      if meters > 9007199254740991 then raise exception 'Проверьте пробег.'; end if;
    end if;
    update public.velo_bookings set status = 'returned', returned_at = current_ms, distance_meters = meters
      where id = p_id returning * into booking;
  else
    raise exception 'Действие недоступно для этой брони.';
  end if;
  return booking;
end;
$$;

create function public.velo_availability(p_start bigint, p_hours integer, p_bike text, p_immediate boolean)
returns jsonb language sql set search_path = '' as $$
  select velo_private.availability(p_start, p_hours, p_bike, coalesce(p_immediate, false));
$$;
create function public.velo_create_booking(p_station text, p_type text, p_hours integer, p_request uuid,
  p_start bigint, p_bike text, p_immediate boolean)
returns public.velo_bookings language sql set search_path = '' as $$
  select velo_private.create_booking(p_station, p_type, p_hours, p_request, p_start, p_bike, coalesce(p_immediate, false));
$$;
create function public.velo_booking_action(p_id uuid, p_action text, p_distance text)
returns public.velo_bookings language sql set search_path = '' as $$
  select velo_private.booking_action(p_id, p_action, p_distance);
$$;

revoke all on schema velo_private from public;
revoke all on all functions in schema velo_private from public, anon, authenticated;
grant usage on schema velo_private to anon, authenticated;
grant execute on function velo_private.availability(bigint, integer, text, boolean) to anon, authenticated;
grant execute on function velo_private.create_booking(text, text, integer, uuid, bigint, text, boolean),
  velo_private.booking_action(uuid, text, text) to authenticated;
revoke all on function public.velo_catalog(), public.velo_availability(bigint, integer, text, boolean),
  public.velo_create_booking(text, text, integer, uuid, bigint, text, boolean),
  public.velo_booking_action(uuid, text, text) from public, anon, authenticated;
grant execute on function public.velo_catalog(), public.velo_availability(bigint, integer, text, boolean) to anon, authenticated;
grant execute on function public.velo_create_booking(text, text, integer, uuid, bigint, text, boolean),
  public.velo_booking_action(uuid, text, text) to authenticated;
