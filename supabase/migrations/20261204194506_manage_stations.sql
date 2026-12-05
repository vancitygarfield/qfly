create table velo_private.station_changes (
  seq bigint generated always as identity primary key,
  request_id uuid not null unique,
  station_id text not null references public.velo_stations,
  action text not null check (action in ('add', 'edit')),
  name text not null check (length(name) between 1 and 100),
  area text not null check (length(area) between 1 and 180),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  changed_at bigint not null,
  staff_id uuid not null,
  staff_name text not null
);
create index station_changes_by_station on velo_private.station_changes(station_id, seq desc);
alter table velo_private.station_changes enable row level security;
revoke all on velo_private.station_changes from public, anon, authenticated;

create function velo_private.staff_stations()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  return jsonb_build_object('canManage', true, 'stations', (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'area', s.area,
      'lat', s.lat, 'lon', s.lon, 'active', s.active, 'revision', e.request_id,
      'changedAt', e.changed_at, 'changedBy', e.staff_name) order by s.sort_order, s.id), '[]'::jsonb)
    from public.velo_stations s
    left join lateral (select request_id, changed_at, staff_name from velo_private.station_changes
      where station_id = s.id order by seq desc limit 1) e on true
  ));
end;
$$;

create function velo_private.save_station(p_action text, p_id text, p_name text, p_area text,
  p_lat double precision, p_lon double precision, p_request uuid, p_expected uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare actor_name text;
declare station_code text := lower(trim(p_id));
declare station_name text := trim(p_name);
declare station_area text := trim(p_area);
declare current_station text;
declare latest uuid;
declare previous velo_private.station_changes;
begin
  select coalesce(p.name, '') into actor_name from public.velo_staff s
    left join public.velo_profiles p on p.user_id = s.user_id where s.user_id = actor;
  if not found then raise exception 'Раздел для сотрудников.' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('add', 'edit') or p_request is null then
    raise exception 'Не удалось распознать запрос. Обновите страницу.';
  end if;
  if station_code is null or station_code !~ '^[a-z0-9][a-z0-9-]*$' or (p_action = 'add' and length(station_code) > 64) then
    raise exception 'Введите код станции до 64 символов из латинских букв, цифр и дефисов.';
  end if;
  if station_name is null or length(station_name) not between 1 and 100 then
    raise exception 'Введите название станции до 100 символов.';
  end if;
  if station_area is null or length(station_area) not between 1 and 180 then
    raise exception 'Введите адрес или ориентир до 180 символов.';
  end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    raise exception 'Проверьте широту и долготу. Можно выбрать точку на карте.';
  end if;

  -- New stations have no row to lock yet. Serialize station writes by code before locking an existing row.
  perform pg_advisory_xact_lock(hashtextextended('velo-station:' || station_code, 0));
  select id into current_station from public.velo_stations where id = station_code for update;
  select * into previous from velo_private.station_changes where request_id = p_request;
  if found then
    if previous.staff_id = actor and previous.station_id = station_code and previous.action = p_action and
       previous.name = station_name and previous.area = station_area and previous.lat = p_lat and previous.lon = p_lon then
      return jsonb_build_object('stationId', previous.station_id);
    end if;
    raise exception 'Запрос уже использован для другой записи.';
  end if;
  if p_action = 'add' then
    insert into public.velo_stations (id, name, area, lat, lon, sort_order)
      values (station_code, station_name, station_area, p_lat, p_lon,
        (select coalesce(max(sort_order), 0) + 1 from public.velo_stations)) on conflict (id) do nothing;
    if not found then raise exception 'Станция с таким кодом уже есть.'; end if;
  else
    if current_station is null then raise exception 'Станция не найдена.'; end if;
    select request_id into latest from velo_private.station_changes where station_id = station_code order by seq desc limit 1;
    if p_expected is distinct from latest then
      raise exception 'Станцию уже изменили. Откройте актуальные данные, чтобы внести правки.';
    end if;
    update public.velo_stations set name = station_name, area = station_area, lat = p_lat, lon = p_lon where id = station_code;
  end if;
  insert into velo_private.station_changes (request_id, station_id, action, name, area, lat, lon, changed_at, staff_id, staff_name)
    values (p_request, station_code, p_action, station_name, station_area, p_lat, p_lon,
      floor(extract(epoch from clock_timestamp()) * 1000)::bigint, actor, actor_name) on conflict (request_id) do nothing;
  if not found then raise exception 'Запрос уже использован для другой записи.'; end if;
  return jsonb_build_object('stationId', station_code);
end;
$$;

create function public.velo_staff_stations()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.staff_stations();
$$;
create function public.velo_save_station(p_action text, p_id text, p_name text, p_area text,
  p_lat double precision, p_lon double precision, p_request uuid, p_expected uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.save_station(p_action, p_id, p_name, p_area, p_lat, p_lon, p_request, p_expected);
$$;

revoke all on function velo_private.staff_stations(), public.velo_staff_stations(),
  velo_private.save_station(text,text,text,text,double precision,double precision,uuid,uuid),
  public.velo_save_station(text,text,text,text,double precision,double precision,uuid,uuid) from public, anon, authenticated;
grant execute on function velo_private.staff_stations(), public.velo_staff_stations(),
  velo_private.save_station(text,text,text,text,double precision,double precision,uuid,uuid),
  public.velo_save_station(text,text,text,text,double precision,double precision,uuid,uuid) to authenticated;
