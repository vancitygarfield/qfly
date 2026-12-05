create table velo_private.bike_repairs (
  bike_id text primary key references public.velo_bikes(id) on delete cascade,
  since bigint not null,
  note text not null default '' check (length(note) <= 240)
);
alter table velo_private.bike_repairs enable row level security;
revoke all on velo_private.bike_repairs from public, anon, authenticated;

create or replace function velo_private.available_bikes(p_station text, p_type text, p_start bigint, p_end bigint, p_now bigint)
returns table(id text) language sql stable set search_path = '' as $$
  select bike.id from public.velo_bikes bike
  where bike.station_id = p_station and bike.type_id = p_type and bike.active
    and not exists (select 1 from velo_private.bike_repairs r where r.bike_id = bike.id)
    and not exists (
      select 1 from public.velo_bookings b where b.bike_id = bike.id and b.status in ('booked', 'picked_up')
        and ((b.starts_at < p_end and p_start < b.ends_at) or (b.status = 'picked_up' and b.ends_at <= p_now))
    );
$$;

create function velo_private.staff_fleet()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare inventory jsonb;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', bike.id, 'stationId', bike.station_id, 'type', bike.type_id,
      'bookingStatus', b.status, 'startsAt', b.starts_at, 'endsAt', b.ends_at,
      'repairSince', r.since, 'repairNote', coalesce(r.note, '')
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
  where bike.active;
  return jsonb_build_object('bikes', inventory, 'canRepair', true);
end;
$$;

create function velo_private.set_bike_repair(p_bike text, p_action text, p_note text, p_since bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare current_ms bigint;
declare started bigint;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  -- Booking creation and pickup use the same station lock.
  perform 1 from public.velo_stations s join public.velo_bikes b on b.station_id = s.id
    where b.id = p_bike and b.active and s.active for update of s;
  if not found then raise exception 'Велосипед не найден.'; end if;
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

create function public.velo_staff_fleet()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.staff_fleet();
$$;

create function public.velo_set_bike_repair(p_bike text, p_action text, p_note text, p_since bigint)
returns void language sql security invoker set search_path = '' as $$
  select velo_private.set_bike_repair(p_bike, p_action, p_note, p_since);
$$;

revoke all on function velo_private.staff_fleet(), public.velo_staff_fleet(),
  velo_private.set_bike_repair(text, text, text, bigint), public.velo_set_bike_repair(text, text, text, bigint)
  from public, anon, authenticated;
grant execute on function velo_private.staff_fleet(), public.velo_staff_fleet(),
  velo_private.set_bike_repair(text, text, text, bigint), public.velo_set_bike_repair(text, text, text, bigint)
  to authenticated;
