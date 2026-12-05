create table velo_private.bike_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  bike_id text not null references public.velo_bikes(id),
  booking_id uuid references public.velo_bookings(id),
  reason text not null check (reason in ('brakes', 'tires', 'drivetrain', 'electric', 'other')),
  note text not null check (length(note) <= 240),
  created_at bigint not null,
  closed_at bigint check (closed_at >= created_at)
);
alter table velo_private.bike_reports enable row level security;
revoke all on velo_private.bike_reports from public, anon, authenticated;
create unique index open_bike_report_by_rider on velo_private.bike_reports(user_id, bike_id) where closed_at is null;
create index bike_reports_by_bike on velo_private.bike_reports(bike_id, created_at desc);
create index bike_reports_by_rider on velo_private.bike_reports(user_id, bike_id, created_at desc);

create function velo_private.bike_report_json(report velo_private.bike_reports)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', report.id, 'bikeId', report.bike_id, 'bookingId', report.booking_id,
    'reason', report.reason, 'note', report.note, 'createdAt', report.created_at, 'closedAt', report.closed_at);
$$;

create function velo_private.my_bike_report(p_bike text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select velo_private.bike_report_json(report) from velo_private.bike_reports report
  where report.user_id = (select auth.uid()) and report.bike_id = p_bike
  order by (report.closed_at is null) desc, report.created_at desc, report.id desc limit 1;
$$;

create function velo_private.send_bike_report(p_bike text, p_booking uuid, p_reason text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rider uuid := auth.uid();
  report velo_private.bike_reports;
  description text := trim(coalesce(p_note, ''));
begin
  if rider is null then raise exception 'Войдите в кабинет.'; end if;
  if p_reason is null or p_reason not in ('brakes','tires','drivetrain','electric','other') then
    raise exception 'Выберите, что нужно проверить.';
  end if;
  if length(description) > 240 then raise exception 'Описание слишком длинное.'; end if;
  if not exists (select 1 from public.velo_bikes bike join public.velo_stations station on station.id = bike.station_id
    where bike.id = p_bike and bike.active and station.active) then raise exception 'Велосипед не найден.'; end if;
  if p_booking is not null and not exists (select 1 from public.velo_bookings b
    where b.id = p_booking and b.user_id = rider and b.bike_id = p_bike) then raise exception 'Бронь не найдена.'; end if;

  insert into velo_private.bike_reports (user_id, bike_id, booking_id, reason, note, created_at)
  values (rider, p_bike, p_booking, p_reason, description, floor(extract(epoch from clock_timestamp()) * 1000)::bigint)
  on conflict (user_id,bike_id) where closed_at is null do update set bike_id = excluded.bike_id
  returning * into report;
  return velo_private.bike_report_json(report);
end;
$$;

create function velo_private.staff_bike_reports(p_bike text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.';
  end if;
  return (select coalesce(jsonb_agg(report.entry
    order by (report.closed_at is null) desc, report.created_at desc, report.id desc), '[]'::jsonb)
    from (select velo_private.bike_report_json(r) as entry, r.created_at, r.closed_at, r.id from velo_private.bike_reports r
      where (p_bike is null and r.closed_at is null) or r.bike_id = p_bike
      order by (r.closed_at is null) desc, r.created_at desc, r.id desc limit 100) report);
end;
$$;

create function velo_private.close_bike_report(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.';
  end if;
  update velo_private.bike_reports set closed_at = coalesce(closed_at,
    greatest(created_at, floor(extract(epoch from clock_timestamp()) * 1000)::bigint)) where id = p_id;
  if not found then raise exception 'Сообщение не найдено.'; end if;
  return true;
end;
$$;

create function public.velo_my_bike_report(p_bike text)
returns jsonb language sql stable set search_path = '' as $$
  select velo_private.my_bike_report(p_bike);
$$;
create function public.velo_send_bike_report(p_bike text, p_booking uuid, p_reason text, p_note text)
returns jsonb language sql set search_path = '' as $$
  select velo_private.send_bike_report(p_bike, p_booking, p_reason, p_note);
$$;
create function public.velo_staff_bike_reports(p_bike text)
returns jsonb language sql stable set search_path = '' as $$
  select velo_private.staff_bike_reports(p_bike);
$$;
create function public.velo_close_bike_report(p_id uuid)
returns boolean language sql set search_path = '' as $$
  select velo_private.close_bike_report(p_id);
$$;

revoke all on function velo_private.bike_report_json(velo_private.bike_reports),
  velo_private.my_bike_report(text), velo_private.send_bike_report(text, uuid, text, text),
  velo_private.staff_bike_reports(text), velo_private.close_bike_report(uuid),
  public.velo_my_bike_report(text), public.velo_send_bike_report(text, uuid, text, text),
  public.velo_staff_bike_reports(text), public.velo_close_bike_report(uuid) from public, anon, authenticated;
grant execute on function velo_private.my_bike_report(text), velo_private.send_bike_report(text, uuid, text, text),
  velo_private.staff_bike_reports(text), velo_private.close_bike_report(uuid),
  public.velo_my_bike_report(text), public.velo_send_bike_report(text, uuid, text, text),
  public.velo_staff_bike_reports(text), public.velo_close_bike_report(uuid) to authenticated;
