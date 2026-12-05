create index bike_reports_rider_history on velo_private.bike_reports(user_id, created_at desc, id desc);
create index bike_reports_recent on velo_private.bike_reports(created_at desc, id desc);

create function velo_private.bike_report_history(
  p_scope text, p_state text, p_bike text, p_before bigint, p_before_id uuid
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  rider uuid := auth.uid();
begin
  if rider is null then raise exception 'Войдите в кабинет.' using errcode = '42501'; end if;
  if p_scope = 'staff' then
    if not exists (select 1 from public.velo_staff where user_id = rider) then
      raise exception 'Раздел для сотрудников.' using errcode = '42501';
    end if;
  elsif p_scope is distinct from 'mine' then
    raise exception 'Неизвестный раздел обращений.' using errcode = '22023';
  end if;
  if p_state is null or p_state not in ('all', 'open', 'reviewed')
    or (p_before is null) <> (p_before_id is null) then
    raise exception 'Проверьте параметры списка обращений.' using errcode = '22023';
  end if;

  return (select coalesce(jsonb_agg(velo_private.bike_report_json(page.report)
      order by page.created_at desc, page.id desc), '[]'::jsonb)
    from (
      select report, report.created_at, report.id from velo_private.bike_reports report
      where (p_scope = 'staff' or report.user_id = rider)
        and (p_bike is null or report.bike_id = p_bike)
        and (p_state = 'all' or (report.closed_at is not null) = (p_state = 'reviewed'))
        and (report.created_at, report.id) < (coalesce(p_before, 9223372036854775807),
          coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
      order by report.created_at desc, report.id desc limit 21
    ) page);
end;
$$;

create function public.velo_bike_report_history(
  p_scope text, p_state text, p_bike text, p_before bigint, p_before_id uuid
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.bike_report_history(p_scope, p_state, p_bike, p_before, p_before_id);
$$;

revoke all on function velo_private.bike_report_history(text, text, text, bigint, uuid),
  public.velo_bike_report_history(text, text, text, bigint, uuid) from public, anon, authenticated;
grant execute on function velo_private.bike_report_history(text, text, text, bigint, uuid),
  public.velo_bike_report_history(text, text, text, bigint, uuid) to authenticated;
