-- Match the tariff check for starting a ride immediately. Return counts only.
create function velo_private.station_stock_now(p_hours integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  current_ms bigint := floor(extract(epoch from statement_timestamp()) * 1000)::bigint;
  finish_ms bigint;
  counts jsonb;
begin
  perform velo_private.validate_window(null, p_hours, current_ms, true);
  finish_ms := current_ms + p_hours::bigint * 3600000;
  select coalesce(jsonb_object_agg(station.id, coalesce((
    select jsonb_object_agg(type.id, (
      select count(*) from velo_private.available_bikes(station.id, type.id, current_ms, finish_ms, current_ms)
    ))
    from public.velo_bike_types type
  ), '{}'::jsonb)), '{}'::jsonb)
  into counts from public.velo_stations station where station.active;
  return jsonb_build_object('startsAt', current_ms, 'endsAt', finish_ms, 'hours', p_hours, 'counts', counts);
end;
$$;

create function public.velo_station_stock_now(p_hours integer)
returns jsonb language sql stable set search_path = '' as $$
  select velo_private.station_stock_now(p_hours);
$$;

revoke all on function public.velo_station_stock_now(integer), velo_private.station_stock_now(integer)
  from public, anon, authenticated;
grant execute on function public.velo_station_stock_now(integer), velo_private.station_stock_now(integer)
  to anon, authenticated;
