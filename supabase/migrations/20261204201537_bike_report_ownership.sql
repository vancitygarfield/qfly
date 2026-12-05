alter table velo_private.bike_reports
  add column assigned_at bigint,
  add column assigned_to uuid,
  add column assigned_name text,
  add column assignment_revision uuid,
  add column assignment_actor uuid,
  add column assignment_action text check (assignment_action in ('claim', 'transfer', 'release')),
  add check ((assigned_at is null) = (assigned_to is null) and (assigned_name is null) = (assigned_to is null));
create index open_reports_by_staff on velo_private.bike_reports(assigned_to, created_at desc, id desc) where closed_at is null;

create or replace function velo_private.bike_report_json(report velo_private.bike_reports)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', report.id, 'bikeId', report.bike_id, 'bookingId', report.booking_id,
    'reason', report.reason, 'note', report.note, 'createdAt', report.created_at, 'closedAt', report.closed_at,
    'repairStartedAt', report.repair_started_at, 'assignedAt', report.assigned_at);
$$;

create function velo_private.assigned_report_json(report velo_private.bike_reports)
returns jsonb language sql immutable set search_path = '' as $$
  select velo_private.bike_report_json(report) || jsonb_build_object('assignedTo', report.assigned_to,
    'assignedName', report.assigned_name, 'assignmentRevision', report.assignment_revision);
$$;

create function velo_private.staff_report_queue(p_state text, p_bike text, p_before bigint, p_before_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if not exists (select 1 from public.velo_staff where user_id = actor) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  if p_state is null or p_state not in ('all','open','reviewed','unassigned','mine')
    or (p_before is null) <> (p_before_id is null) then
    raise exception 'Проверьте параметры списка обращений.' using errcode = '22023';
  end if;
  return (select coalesce(jsonb_agg(velo_private.assigned_report_json(page.report)
      order by page.created_at desc, page.id desc), '[]'::jsonb)
    from (
      select report, report.created_at, report.id from velo_private.bike_reports report
      where (p_bike is null or report.bike_id = p_bike)
        and (p_state = 'all' or (report.closed_at is not null) = (p_state = 'reviewed'))
        and (p_state <> 'unassigned' or report.assigned_to is null)
        and (p_state <> 'mine' or report.assigned_to = actor)
        and (report.created_at, report.id) < (coalesce(p_before, 9223372036854775807),
          coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
      order by report.created_at desc, report.id desc limit 21
    ) page);
end;
$$;

create function velo_private.update_report_assignment(p_id uuid, p_action text, p_expected uuid, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare actor_name text;
declare report velo_private.bike_reports;
begin
  select coalesce(p.name, '') into actor_name from public.velo_staff s
    left join public.velo_profiles p on p.user_id = s.user_id where s.user_id = actor;
  if not found then raise exception 'Раздел для сотрудников.' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('claim','transfer','release') or p_request is null then
    raise exception 'Не удалось распознать действие. Обновите очередь.';
  end if;
  select * into report from velo_private.bike_reports where id = p_id for update;
  if not found then raise exception 'Сообщение не найдено.'; end if;
  if report.assignment_revision = p_request then
    if report.assignment_actor = actor and report.assignment_action = p_action then
      return velo_private.assigned_report_json(report);
    end if;
    raise exception 'Запрос уже использован для другого действия.';
  end if;
  if report.closed_at is not null then raise exception 'Обращение уже проверено.'; end if;
  if p_expected is distinct from report.assignment_revision then
    raise exception 'Исполнитель уже изменился. Обновите очередь.';
  end if;
  if (p_action = 'claim' and report.assigned_to is not null) or
     (p_action = 'transfer' and (report.assigned_to is null or report.assigned_to = actor)) or
     (p_action = 'release' and report.assigned_to is distinct from actor) then
    raise exception 'Действие недоступно. Обновите очередь.';
  end if;
  update velo_private.bike_reports set
    assigned_at = case when p_action <> 'release' then greatest(created_at, floor(extract(epoch from clock_timestamp()) * 1000)::bigint) end,
    assigned_to = case when p_action <> 'release' then actor end,
    assigned_name = case when p_action <> 'release' then actor_name end,
    assignment_revision = p_request, assignment_actor = actor, assignment_action = p_action
    where id = p_id returning * into report;
  return velo_private.assigned_report_json(report);
end;
$$;

create or replace function velo_private.close_bike_report(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare report velo_private.bike_reports;
begin
  if not exists (select 1 from public.velo_staff where user_id = actor) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  select * into report from velo_private.bike_reports where id = p_id for update;
  if not found then raise exception 'Сообщение не найдено.'; end if;
  if report.closed_at is not null then return true; end if;
  if report.assigned_to is not null and report.assigned_to <> actor then
    raise exception 'Обращение у другого сотрудника. Сначала передайте его себе.';
  end if;
  update velo_private.bike_reports set closed_at = greatest(created_at, floor(extract(epoch from clock_timestamp()) * 1000)::bigint)
    where id = p_id;
  return true;
end;
$$;

create or replace function velo_private.repair_reported_bike(p_id uuid, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare report velo_private.bike_reports;
declare started bigint;
declare description text := coalesce(trim(p_note), '');
begin
  if not exists (select 1 from public.velo_staff where user_id = actor) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  if length(description) > 240 then raise exception 'Описание неисправности должно быть не длиннее 240 символов.'; end if;
  select * into report from velo_private.bike_reports where id = p_id for update;
  if not found then raise exception 'Сообщение не найдено.'; end if;
  if report.repair_started_at is not null then return velo_private.bike_report_json(report); end if;
  if report.closed_at is not null then raise exception 'Сообщение уже отмечено проверенным.'; end if;
  if report.assigned_to is not null and report.assigned_to <> actor then
    raise exception 'Обращение у другого сотрудника. Сначала передайте его себе.';
  end if;

  perform velo_private.set_bike_repair(report.bike_id, 'repair', description, null);
  select since into strict started from velo_private.bike_repairs where bike_id = report.bike_id;
  update velo_private.bike_reports set repair_started_at = started,
    closed_at = greatest(report.created_at, started, floor(extract(epoch from clock_timestamp()) * 1000)::bigint)
    where id = p_id returning * into report;
  return velo_private.bike_report_json(report);
end;
$$;

create function public.velo_staff_report_queue(p_state text, p_bike text, p_before bigint, p_before_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.staff_report_queue(p_state, p_bike, p_before, p_before_id);
$$;
create function public.velo_update_report_assignment(p_id uuid, p_action text, p_expected uuid, p_request uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.update_report_assignment(p_id, p_action, p_expected, p_request);
$$;

revoke all on function velo_private.assigned_report_json(velo_private.bike_reports),
  velo_private.staff_report_queue(text,text,bigint,uuid), public.velo_staff_report_queue(text,text,bigint,uuid),
  velo_private.update_report_assignment(uuid,text,uuid,uuid), public.velo_update_report_assignment(uuid,text,uuid,uuid)
  from public, anon, authenticated;
grant execute on function velo_private.staff_report_queue(text,text,bigint,uuid), public.velo_staff_report_queue(text,text,bigint,uuid),
  velo_private.update_report_assignment(uuid,text,uuid,uuid), public.velo_update_report_assignment(uuid,text,uuid,uuid)
  to authenticated;
