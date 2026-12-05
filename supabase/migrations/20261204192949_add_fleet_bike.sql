create table velo_private.bike_additions (
  bike_id text primary key references public.velo_bikes,
  request_id uuid not null unique,
  station_id text not null references public.velo_stations,
  type_id text not null references public.velo_bike_types,
  registered_at bigint not null,
  staff_id uuid not null,
  staff_name text not null
);
alter table velo_private.bike_additions enable row level security;
revoke all on velo_private.bike_additions from public, anon, authenticated;

create function velo_private.register_fleet_bike(p_bike text, p_station text, p_type text, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare actor_name text;
declare number text := lower(trim(p_bike));
declare station_active boolean;
declare entry velo_private.bike_additions;
begin
  select coalesce(p.name, '') into actor_name from public.velo_staff s
    left join public.velo_profiles p on p.user_id = s.user_id where s.user_id = actor;
  if not found then raise exception 'Раздел для сотрудников.' using errcode = '42501'; end if;
  if number is null or number !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
    raise exception 'Введите номер до 64 знаков. Используйте латинские буквы, цифры и дефис.';
  end if;
  if p_request is null then raise exception 'Не удалось распознать запрос. Попробуйте снова.'; end if;

  select active into station_active from public.velo_stations where id = p_station for update;
  select * into entry from velo_private.bike_additions where request_id = p_request;
  if found then
    if entry.staff_id <> actor or entry.bike_id <> number or
       entry.station_id is distinct from p_station or entry.type_id is distinct from p_type then
      raise exception 'Запрос уже использован для другого велосипеда.';
    end if;
  else
    if station_active is distinct from true or not exists (select 1 from public.velo_bike_types where id = p_type) then
      raise exception 'Станция или тип велосипеда недоступны.';
    end if;
    insert into public.velo_bikes (id, station_id, type_id) values (number, p_station, p_type)
      on conflict (id) do nothing;
    if not found then raise exception 'Велосипед с таким номером уже есть в парке.'; end if;
    insert into velo_private.bike_additions (bike_id, request_id, station_id, type_id, registered_at, staff_id, staff_name)
      values (number, p_request, p_station, p_type, floor(extract(epoch from clock_timestamp()) * 1000)::bigint, actor, actor_name)
      on conflict (request_id) do nothing returning * into entry;
    if not found then raise exception 'Запрос уже использован для другого велосипеда.'; end if;
  end if;
  return jsonb_build_object('bikeId', entry.bike_id, 'stationId', entry.station_id,
    'typeId', entry.type_id, 'registeredAt', entry.registered_at);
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
      'repairSince', r.since, 'repairNote', coalesce(r.note, ''), 'transferId', m.request_id,
      'registeredAt', a.registered_at, 'registeredBy', a.staff_name
    ) order by bike.id), '[]'::jsonb) into inventory
  from public.velo_bikes bike
  join public.velo_stations s on s.id = bike.station_id and s.active
  left join velo_private.bike_repairs r on r.bike_id = bike.id
  left join velo_private.bike_additions a on a.bike_id = bike.id
  left join lateral (
    select x.status, x.starts_at, x.ends_at from public.velo_bookings x
    where x.bike_id = bike.id and (x.status = 'picked_up' or
      (x.status = 'booked' and x.ends_at > floor(extract(epoch from statement_timestamp()) * 1000)::bigint))
    order by (x.status = 'picked_up') desc, x.starts_at, x.id limit 1
  ) b on true
  left join lateral (select request_id from velo_private.bike_transfers
    where bike_id = bike.id order by seq desc limit 1) m on true
  where bike.active;
  return jsonb_build_object('bikes', inventory, 'canRepair', true, 'canTransfer', true, 'canRegister', true);
end;
$$;

create function public.velo_register_fleet_bike(p_bike text, p_station text, p_type text, p_request uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.register_fleet_bike(p_bike, p_station, p_type, p_request);
$$;

revoke all on function velo_private.register_fleet_bike(text,text,text,uuid),
  public.velo_register_fleet_bike(text,text,text,uuid) from public, anon, authenticated;
grant execute on function velo_private.register_fleet_bike(text,text,text,uuid),
  public.velo_register_fleet_bike(text,text,text,uuid) to authenticated;
