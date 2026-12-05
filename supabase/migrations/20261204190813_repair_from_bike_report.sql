alter table velo_private.bike_reports add column repair_started_at bigint
  check (repair_started_at is null or (closed_at is not null and closed_at >= repair_started_at));

create or replace function velo_private.bike_report_json(report velo_private.bike_reports)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', report.id, 'bikeId', report.bike_id, 'bookingId', report.booking_id,
    'reason', report.reason, 'note', report.note, 'createdAt', report.created_at, 'closedAt', report.closed_at,
    'repairStartedAt', report.repair_started_at);
$$;

create function velo_private.repair_reported_bike(p_id uuid, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  report velo_private.bike_reports;
  started bigint;
  description text := coalesce(trim(p_note), '');
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  if length(description) > 240 then raise exception 'Описание неисправности должно быть не длиннее 240 символов.'; end if;
  select * into report from velo_private.bike_reports where id = p_id for update;
  if not found then raise exception 'Сообщение не найдено.'; end if;
  if report.repair_started_at is not null then return velo_private.bike_report_json(report); end if;
  if report.closed_at is not null then raise exception 'Сообщение уже отмечено проверенным.'; end if;

  perform velo_private.set_bike_repair(report.bike_id, 'repair', description, null);
  select since into strict started from velo_private.bike_repairs where bike_id = report.bike_id;
  update velo_private.bike_reports set repair_started_at = started,
    closed_at = greatest(report.created_at, started, floor(extract(epoch from clock_timestamp()) * 1000)::bigint)
    where id = p_id returning * into report;
  return velo_private.bike_report_json(report);
end;
$$;

create function public.velo_repair_reported_bike(p_id uuid, p_note text)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.repair_reported_bike(p_id, p_note);
$$;

revoke all on function velo_private.repair_reported_bike(uuid, text),
  public.velo_repair_reported_bike(uuid, text) from public, anon, authenticated;
grant execute on function velo_private.repair_reported_bike(uuid, text),
  public.velo_repair_reported_bike(uuid, text) to authenticated;
