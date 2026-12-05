create function velo_private.rental_time_options(p_day date, p_station text, p_type text, p_hours integer,
  p_bike text, p_scope text)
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
      where availability.free_count > 0 order by s.starts_at limit case when p_scope = 'nearby' then 2 else 3 end
    ) times
    order by times.starts_at, n.focused desc, n.proximity, n.id limit 8
  ) choices;
  return jsonb_build_object('options', result);
end;
$$;

create function public.velo_rental_time_options(p_day date, p_station text, p_type text, p_hours integer,
  p_bike text, p_scope text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.rental_time_options(p_day, p_station, p_type, p_hours, p_bike, p_scope);
$$;

revoke all on function velo_private.rental_time_options(date,text,text,integer,text,text),
  public.velo_rental_time_options(date,text,text,integer,text,text) from public, anon, authenticated;
grant execute on function velo_private.rental_time_options(date,text,text,integer,text,text),
  public.velo_rental_time_options(date,text,text,integer,text,text) to anon, authenticated;
