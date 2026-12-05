create table velo_private.monthly_ride_goals (
  user_id uuid primary key references auth.users on delete cascade,
  meters integer not null check (meters between 1000 and 10000000 and meters % 1000 = 0)
);
alter table velo_private.monthly_ride_goals enable row level security;
revoke all on velo_private.monthly_ride_goals from public, anon, authenticated;

create function velo_private.monthly_ride_goal()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('meters', (select meters from velo_private.monthly_ride_goals where user_id = (select auth.uid())));
$$;

create function velo_private.set_monthly_ride_goal(p_meters integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null or exists (select 1 from public.velo_staff where user_id = owner_id) then
    raise exception 'Цель доступна в кабинете клиента.' using errcode = '42501';
  end if;
  if p_meters is null then
    delete from velo_private.monthly_ride_goals where user_id = owner_id;
  else
    if p_meters not between 1000 and 10000000 or p_meters % 1000 <> 0 then
      raise exception 'Укажите цель от 1 до 10 000 км целым числом.';
    end if;
    insert into velo_private.monthly_ride_goals(user_id, meters) values(owner_id, p_meters)
      on conflict(user_id) do update set meters = excluded.meters;
  end if;
  return jsonb_build_object('meters', p_meters);
end;
$$;

create function public.velo_monthly_ride_goal()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.monthly_ride_goal();
$$;

create function public.velo_set_monthly_ride_goal(p_meters integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.set_monthly_ride_goal(p_meters);
$$;

revoke all on function velo_private.monthly_ride_goal(), velo_private.set_monthly_ride_goal(integer),
  public.velo_monthly_ride_goal(), public.velo_set_monthly_ride_goal(integer) from public, anon, authenticated;
grant execute on function velo_private.monthly_ride_goal(), velo_private.set_monthly_ride_goal(integer),
  public.velo_monthly_ride_goal(), public.velo_set_monthly_ride_goal(integer) to authenticated;

create or replace function public.velo_catalog() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'settings', jsonb_build_object('timeZone', s.timezone, 'opensHour', s.opens_hour, 'closesHour', s.closes_hour,
      'bookingDays', s.booking_days, 'durations', s.durations, 'demo', s.demo_catalog, 'bookingGroupLimit', 4, 'monthlyRideGoal', true),
    'types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_bike_types t), '[]'::jsonb),
    'stations', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order, t.id) from public.velo_stations t), '[]'::jsonb),
    'bikes', coalesce((select jsonb_agg(to_jsonb(b) order by b.id)
      from public.velo_bikes b join public.velo_stations t on t.id = b.station_id where b.active and t.active), '[]'::jsonb),
    'routes', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.velo_routes r join public.velo_stations t on t.id = r.station_id where r.active and t.active), '[]'::jsonb)
  ) from public.velo_settings s where s.id;
$$;
