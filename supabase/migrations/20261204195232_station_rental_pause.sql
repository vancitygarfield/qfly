alter table public.velo_stations add column pause_until bigint, add column pause_reason text
  check (pause_reason is null or length(pause_reason) between 1 and 160);

create table velo_private.station_pause_events (
  seq bigint generated always as identity primary key,
  request_id uuid not null unique,
  station_id text not null references public.velo_stations,
  action text not null check (action in ('pause', 'resume')),
  minutes integer not null,
  reason text not null,
  until_at bigint,
  changed_at bigint not null,
  staff_id uuid not null,
  staff_name text not null
);
create index station_pause_events_by_station on velo_private.station_pause_events(station_id, seq desc);
alter table velo_private.station_pause_events enable row level security;
revoke all on velo_private.station_pause_events from public, anon, authenticated;

create function velo_private.set_station_pause(p_action text, p_station text, p_minutes integer,
  p_reason text, p_request uuid, p_expected uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare actor_name text;
declare reason_text text := case when p_action = 'pause' then trim(p_reason) else '' end;
declare pause_minutes integer := case when p_action = 'pause' then p_minutes else 0 end;
declare pause_end bigint;
declare current_ms bigint;
declare latest uuid;
declare previous velo_private.station_pause_events;
begin
  select coalesce(p.name, '') into actor_name from public.velo_staff s
    left join public.velo_profiles p on p.user_id = s.user_id where s.user_id = actor;
  if not found then raise exception 'Раздел для сотрудников.' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('pause', 'resume') or p_request is null then
    raise exception 'Не удалось распознать запрос. Обновите страницу.';
  end if;
  if pause_minutes is null or pause_minutes not in (0, 30, 60, 120, 240, 720, 1440)
    or (p_action = 'pause' and pause_minutes = 0) then raise exception 'Выберите длительность паузы.'; end if;
  if p_action = 'pause' and (reason_text is null or length(reason_text) not between 1 and 160) then
    raise exception 'Введите сообщение для клиентов до 160 символов.';
  end if;

  -- Serialize with bookings, station edits and other changes to the same station.
  perform 1 from public.velo_stations where id = p_station and active for update;
  if not found then raise exception 'Станция недоступна.'; end if;
  select * into previous from velo_private.station_pause_events where request_id = p_request;
  if found then
    if previous.staff_id = actor and previous.station_id = p_station and previous.action = p_action
      and previous.minutes = pause_minutes and previous.reason = reason_text then
      return jsonb_build_object('stationId', previous.station_id, 'until', previous.until_at);
    end if;
    raise exception 'Запрос уже использован для другого действия.';
  end if;
  select request_id into latest from velo_private.station_pause_events where station_id = p_station order by seq desc limit 1;
  if p_expected is distinct from latest then raise exception 'Статус станции уже изменился. Откройте актуальные данные.'; end if;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  pause_end := case when p_action = 'pause' then current_ms + pause_minutes::bigint * 60000 end;
  insert into velo_private.station_pause_events (request_id, station_id, action, minutes, reason, until_at, changed_at, staff_id, staff_name)
    values (p_request, p_station, p_action, pause_minutes, reason_text, pause_end, current_ms, actor, actor_name)
    on conflict (request_id) do nothing;
  if not found then raise exception 'Запрос уже использован для другого действия.'; end if;
  update public.velo_stations set pause_until = pause_end, pause_reason = nullif(reason_text, '') where id = p_station;
  return jsonb_build_object('stationId', p_station, 'until', pause_end);
end;
$$;

create or replace function velo_private.staff_stations()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  return jsonb_build_object('canManage', true, 'canPause', true, 'stations', (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'area', s.area,
      'lat', s.lat, 'lon', s.lon, 'active', s.active, 'revision', e.request_id,
      'changedAt', e.changed_at, 'changedBy', e.staff_name, 'pause_until', s.pause_until,
      'pause_reason', s.pause_reason, 'pauseRevision', p.request_id,
      'pauseChangedAt', p.changed_at, 'pauseChangedBy', p.staff_name) order by s.sort_order, s.id), '[]'::jsonb)
    from public.velo_stations s
    left join lateral (select request_id, changed_at, staff_name from velo_private.station_changes
      where station_id = s.id order by seq desc limit 1) e on true
    left join lateral (select request_id, changed_at, staff_name from velo_private.station_pause_events
      where station_id = s.id order by seq desc limit 1) p on true
  ));
end;
$$;

create or replace function velo_private.available_bikes(p_station text, p_type text, p_start bigint, p_end bigint,
  p_now bigint, p_exclude uuid)
returns table(id text) language sql stable set search_path = '' as $$
  select bike.id from public.velo_bikes bike
  join public.velo_stations s on s.id = bike.station_id and s.active
  where bike.station_id = p_station and bike.type_id = p_type and bike.active
    and (s.pause_until is null or p_start >= s.pause_until or exists (
      select 1 from public.velo_bookings ride where ride.id = p_exclude and ride.station_id = p_station and ride.status = 'picked_up'
    ))
    and not exists (select 1 from velo_private.bike_repairs r where r.bike_id = bike.id)
    and not exists (
      select 1 from public.velo_bookings b
      where b.bike_id = bike.id and b.id is distinct from p_exclude and b.status in ('booked', 'picked_up')
        and ((b.starts_at < p_end and p_start < b.ends_at) or (b.status = 'picked_up' and b.ends_at <= p_now))
    );
$$;

create function velo_private.station_pause_snapshot()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(id, jsonb_build_object('until', pause_until, 'reason', pause_reason)), '{}'::jsonb)
  from public.velo_stations where active and pause_until > floor(extract(epoch from statement_timestamp()) * 1000)::bigint;
$$;

create or replace function public.velo_availability(p_start bigint, p_hours integer, p_bike text, p_immediate boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.availability(p_start, p_hours, p_bike, coalesce(p_immediate, false))
    || jsonb_build_object('pauses', velo_private.station_pause_snapshot());
$$;
create or replace function public.velo_station_stock_now(p_hours integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.station_stock_now(p_hours) || jsonb_build_object('pauses', velo_private.station_pause_snapshot());
$$;
create function public.velo_set_station_pause(p_action text, p_station text, p_minutes integer,
  p_reason text, p_request uuid, p_expected uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.set_station_pause(p_action, p_station, p_minutes, p_reason, p_request, p_expected);
$$;

revoke all on function velo_private.station_pause_snapshot(), velo_private.set_station_pause(text,text,integer,text,uuid,uuid),
  public.velo_set_station_pause(text,text,integer,text,uuid,uuid) from public, anon, authenticated;
grant execute on function velo_private.station_pause_snapshot() to anon, authenticated;
grant execute on function velo_private.set_station_pause(text,text,integer,text,uuid,uuid),
  public.velo_set_station_pause(text,text,integer,text,uuid,uuid) to authenticated;
