create table velo_private.booking_simulations (
  booking_id uuid primary key references public.velo_bookings on delete cascade,
  session jsonb not null check (jsonb_typeof(session) = 'object')
);
alter table velo_private.booking_simulations enable row level security;
revoke all on velo_private.booking_simulations from public, anon, authenticated;

create function velo_private.ride_simulation(p_booking uuid, p_action text, p_request uuid, p_expected uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
declare staff boolean;
declare ride public.velo_bookings;
declare simulation jsonb;
declare course jsonb;
declare checkpoint jsonb;
declare current_ms bigint;
declare start_ms bigint;
declare paused_ms bigint;
declare elapsed bigint;
declare expected_action text;
begin
  if viewer is null then raise exception 'Войдите в кабинет.' using errcode = '42501'; end if;
  select exists (select 1 from public.velo_staff where user_id = viewer) into staff;
  if p_action is null then
    select * into ride from public.velo_bookings where id = p_booking and (user_id = viewer or staff);
  else
    if p_action not in ('start','pause','resume') or p_request is null then
      raise exception 'Действие симуляции не распознано.';
    end if;
    -- The same booking lock serializes signal changes with finishing a ride.
    select * into ride from public.velo_bookings where id = p_booking and (user_id = viewer or staff) for update;
  end if;
  if not found then raise exception 'Бронь не найдена.' using errcode = 'P0002'; end if;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  if ride.status <> 'picked_up' then
    return jsonb_build_object('supported', true, 'active', false, 'serverTime', current_ms, 'session', null);
  end if;
  select session into simulation from velo_private.booking_simulations where booking_id = ride.id;
  if p_action is null then
    return jsonb_build_object('supported', true, 'active', true, 'serverTime', current_ms, 'session', simulation);
  end if;
  if (simulation->>'revision')::uuid = p_request then
    if simulation->>'action' <> p_action then raise exception 'Запрос уже использован для другого действия.'; end if;
    return jsonb_build_object('supported', true, 'active', true, 'serverTime', current_ms, 'session', simulation);
  end if;
  start_ms := (simulation->>'start')::bigint;
  paused_ms := (simulation->>'paused')::bigint;
  expected_action := case when simulation is null then 'start' when paused_ms is null then 'pause' else 'resume' end;
  if p_expected is distinct from (simulation->>'revision')::uuid or p_action <> expected_action then
    raise exception 'Симуляция уже изменилась. Проверьте текущее состояние.';
  end if;
  if p_action = 'start' then
    select jsonb_build_object('origin', jsonb_build_array(s.lat, s.lon), 'waypoints', (
      select r.points from public.velo_routes r where r.station_id = s.id and r.active order by r.sort_order, r.id limit 1
    )) into course from public.velo_stations s where s.id = ride.station_id;
    if not found then raise exception 'Для станции ещё не заданы координаты.'; end if;
    simulation := jsonb_build_object('start', current_ms, 'paused', null, 'point', null, 'course', course);
  elsif p_action = 'pause' then
    elapsed := (greatest(0, current_ms - start_ms) / 2000) * 2000;
    checkpoint := simulation->'point';
    if elapsed > coalesce((checkpoint->>'elapsed')::bigint, 0) then
      checkpoint := jsonb_build_object('at', start_ms + elapsed, 'elapsed', elapsed);
    end if;
    simulation := simulation || jsonb_build_object('paused', greatest(start_ms, current_ms), 'point', checkpoint);
  else
    simulation := simulation || jsonb_build_object('start', start_ms + greatest(0, current_ms - paused_ms), 'paused', null);
  end if;
  simulation := simulation || jsonb_build_object('revision', p_request, 'action', p_action);
  insert into velo_private.booking_simulations (booking_id, session) values (ride.id, simulation)
    on conflict (booking_id) do update set session = excluded.session;
  return jsonb_build_object('supported', true, 'active', true, 'serverTime', current_ms, 'session', simulation);
end;
$$;

create function public.velo_ride_simulation(p_booking uuid, p_action text, p_request uuid, p_expected uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.ride_simulation(p_booking, p_action, p_request, p_expected);
$$;

revoke all on function velo_private.ride_simulation(uuid,text,uuid,uuid), public.velo_ride_simulation(uuid,text,uuid,uuid)
  from public, anon, authenticated;
grant execute on function velo_private.ride_simulation(uuid,text,uuid,uuid), public.velo_ride_simulation(uuid,text,uuid,uuid)
  to authenticated;
