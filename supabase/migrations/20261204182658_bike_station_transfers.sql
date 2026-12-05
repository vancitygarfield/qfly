create table velo_private.bike_transfers (
  seq bigint generated always as identity primary key,
  request_id uuid not null unique,
  bike_id text not null references public.velo_bikes,
  station_from text not null references public.velo_stations,
  station_to text not null references public.velo_stations,
  moved_at bigint not null,
  staff_id uuid not null,
  staff_name text not null,
  check (station_from <> station_to)
);
create index bike_transfers_by_bike on velo_private.bike_transfers(bike_id, seq desc);
alter table velo_private.bike_transfers enable row level security;
revoke all on velo_private.bike_transfers from public, anon, authenticated;

create function velo_private.bike_transfer_record(entry velo_private.bike_transfers)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', entry.request_id, 'bikeId', entry.bike_id, 'from', entry.station_from,
    'to', entry.station_to, 'movedAt', entry.moved_at, 'staffId', entry.staff_id, 'staffName', entry.staff_name);
$$;

create function velo_private.bike_transfer_history(p_bike text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(velo_private.bike_transfer_record(recent) order by recent.seq desc), '[]'::jsonb)
    from (select * from velo_private.bike_transfers where bike_id = p_bike order by seq desc limit 50) recent);
end;
$$;

create function velo_private.move_bike(p_bike text, p_from text, p_to text, p_request uuid, p_expected uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare actor_name text;
declare bike_station text;
declare previous velo_private.bike_transfers;
declare moved velo_private.bike_transfers;
declare current_ms bigint;
begin
  select coalesce(p.name, '') into actor_name from public.velo_staff s
    left join public.velo_profiles p on p.user_id = s.user_id where s.user_id = actor;
  if not found then raise exception 'Раздел для сотрудников.' using errcode = '42501'; end if;
  if p_request is null or p_from is null or p_to is null or p_from = p_to then raise exception 'Выберите другую станцию.'; end if;
  -- Booking operations lock a station first. Lock both here in station ID order.
  perform 1 from public.velo_stations where id in (p_from, p_to) and active order by id for update;
  if (select count(*) from public.velo_stations where id in (p_from, p_to) and active) <> 2
    then raise exception 'Велосипед или станция недоступны.'; end if;
  select station_id into bike_station from public.velo_bikes where id = p_bike and active for update;
  if not found then raise exception 'Велосипед или станция недоступны.'; end if;
  select * into previous from velo_private.bike_transfers where bike_id = p_bike order by seq desc limit 1;
  if previous.request_id = p_request and previous.staff_id = actor and previous.station_from = p_from
    and previous.station_to = p_to and bike_station = p_to then return velo_private.bike_transfer_record(previous); end if;
  if previous.request_id is distinct from p_expected or bike_station <> p_from
    then raise exception 'Станция велосипеда изменилась. Обновите парк.'; end if;
  if exists (select 1 from velo_private.bike_repairs where bike_id = p_bike)
    then raise exception 'Сначала верните велосипед из ремонта.'; end if;
  current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  if exists (select 1 from public.velo_bookings b where b.bike_id = p_bike and
    (b.status = 'picked_up' or (b.status = 'booked' and b.ends_at > current_ms)))
    then raise exception 'У велосипеда есть поездка или бронь. Перенос пока недоступен.'; end if;
  insert into velo_private.bike_transfers(request_id,bike_id,station_from,station_to,moved_at,staff_id,staff_name)
    values (p_request,p_bike,p_from,p_to,current_ms,actor,actor_name) on conflict (request_id) do nothing returning * into moved;
  if not found then raise exception 'Запрос переноса уже использован. Обновите парк.'; end if;
  update public.velo_bikes set station_id = p_to where id = p_bike;
  return velo_private.bike_transfer_record(moved);
end;
$$;

create or replace function velo_private.staff_fleet()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare inventory jsonb;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', bike.id, 'stationId', bike.station_id, 'type', bike.type_id,
      'bookingStatus', b.status, 'startsAt', b.starts_at, 'endsAt', b.ends_at,
      'repairSince', r.since, 'repairNote', coalesce(r.note, ''), 'transferId', m.request_id
    ) order by bike.id), '[]'::jsonb) into inventory
  from public.velo_bikes bike
  join public.velo_stations s on s.id = bike.station_id and s.active
  left join velo_private.bike_repairs r on r.bike_id = bike.id
  left join lateral (
    select x.status, x.starts_at, x.ends_at from public.velo_bookings x
    where x.bike_id = bike.id and (x.status = 'picked_up' or
      (x.status = 'booked' and x.ends_at > floor(extract(epoch from statement_timestamp()) * 1000)::bigint))
    order by (x.status = 'picked_up') desc, x.starts_at, x.id limit 1
  ) b on true
  left join lateral (select request_id from velo_private.bike_transfers
    where bike_id = bike.id order by seq desc limit 1) m on true
  where bike.active;
  return jsonb_build_object('bikes', inventory, 'canRepair', true, 'canTransfer', true);
end;
$$;

create or replace function velo_private.set_bike_repair(p_bike text, p_action text, p_note text, p_since bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare current_ms bigint;
declare started bigint;
declare locked_station text;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  select s.id into locked_station from public.velo_stations s join public.velo_bikes b on b.station_id = s.id
    where b.id = p_bike and b.active and s.active for update of s;
  if not found then raise exception 'Велосипед не найден.'; end if;
  if not exists (select 1 from public.velo_bikes where id = p_bike and station_id = locked_station and active)
    then raise exception 'Станция велосипеда изменилась. Обновите парк.'; end if;
  select since into started from velo_private.bike_repairs where bike_id = p_bike;
  if p_action = 'release' then
    if started is null then return; end if;
    if started is distinct from p_since then raise exception 'Запись о ремонте изменилась. Обновите парк.'; end if;
    delete from velo_private.bike_repairs where bike_id = p_bike;
  elsif p_action = 'repair' then
    if started is not null then return; end if;
    current_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
    if exists (select 1 from public.velo_bookings b where b.bike_id = p_bike
        and (b.status = 'picked_up' or (b.status = 'booked' and b.ends_at > current_ms))) then
      raise exception 'На велосипед есть поездка или бронь. Сначала завершите её.';
    end if;
    if length(trim(p_note)) > 240 then raise exception 'Описание неисправности должно быть не длиннее 240 символов.'; end if;
    insert into velo_private.bike_repairs(bike_id, since, note) values (p_bike, current_ms, coalesce(trim(p_note), ''));
  else
    raise exception 'Неизвестное действие с велосипедом.';
  end if;
end;
$$;

create function public.velo_bike_transfer_history(p_bike text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.bike_transfer_history(p_bike);
$$;

create function public.velo_move_bike(p_bike text, p_from text, p_to text, p_request uuid, p_expected uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.move_bike(p_bike, p_from, p_to, p_request, p_expected);
$$;

revoke all on function velo_private.bike_transfer_record(velo_private.bike_transfers),
  velo_private.bike_transfer_history(text), velo_private.move_bike(text,text,text,uuid,uuid),
  public.velo_bike_transfer_history(text), public.velo_move_bike(text,text,text,uuid,uuid) from public, anon, authenticated;
grant execute on function velo_private.bike_transfer_history(text), velo_private.move_bike(text,text,text,uuid,uuid),
  public.velo_bike_transfer_history(text), public.velo_move_bike(text,text,text,uuid,uuid) to authenticated;
