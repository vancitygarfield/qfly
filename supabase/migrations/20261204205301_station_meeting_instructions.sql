alter table public.velo_stations add column meeting_note text not null default ''
  check (length(meeting_note) <= 240);
alter table velo_private.station_changes add column meeting_note text check (length(meeting_note) <= 240);

create or replace function velo_private.staff_stations()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  return jsonb_build_object('canManage', true, 'canPause', true, 'canDescribe', true, 'stations', (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'area', s.area,
      'meeting_note', s.meeting_note, 'lat', s.lat, 'lon', s.lon, 'active', s.active, 'revision', e.request_id,
      'changedAt', e.changed_at, 'changedBy', e.staff_name, 'pause_until', s.pause_until,
      'pause_reason', s.pause_reason, 'pauseRevision', p.request_id,
      'pauseChangedAt', p.changed_at, 'pauseChangedBy', p.staff_name) order by s.sort_order, s.id), '[]'::jsonb)
    from public.velo_stations s
    left join lateral (select request_id, changed_at, staff_name from velo_private.station_changes
      where station_id = s.id order by seq desc limit 1) e on true
    left join lateral (select request_id, changed_at, staff_name from velo_private.station_pause_events
      where station_id = s.id order by seq desc limit 1) p on true
  ));
end;
$$;

create function velo_private.save_station_with_instructions(p_action text, p_id text, p_name text, p_area text,
  p_lat double precision, p_lon double precision, p_request uuid, p_expected uuid, p_meeting_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare station_code text := lower(trim(p_id));
declare note text := trim(both E' \t\r\n' from p_meeting_note);
declare previous velo_private.station_changes;
declare result jsonb;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  if note is null or length(note) > 240 then
    raise exception 'Инструкция должна содержать не больше 240 символов.';
  end if;
  -- Keep the same lock while saving the station and filling the extra field in its audit row.
  perform pg_advisory_xact_lock(hashtextextended('velo-station:' || station_code, 0));
  select * into previous from velo_private.station_changes where request_id = p_request;
  result := velo_private.save_station(p_action, p_id, p_name, p_area, p_lat, p_lon, p_request, p_expected);
  if previous.request_id is not null then
    if coalesce(previous.meeting_note, '') <> note then
      raise exception 'Запрос уже использован для другой записи.';
    end if;
  else
    update public.velo_stations set meeting_note = note where id = station_code;
    update velo_private.station_changes set meeting_note = note where request_id = p_request;
  end if;
  return result;
end;
$$;

create function public.velo_save_station_with_instructions(p_action text, p_id text, p_name text, p_area text,
  p_lat double precision, p_lon double precision, p_request uuid, p_expected uuid, p_meeting_note text)
returns jsonb language sql security invoker set search_path = '' as $$
  select velo_private.save_station_with_instructions(p_action, p_id, p_name, p_area, p_lat, p_lon, p_request, p_expected, p_meeting_note);
$$;

revoke all on function velo_private.save_station_with_instructions(text,text,text,text,double precision,double precision,uuid,uuid,text),
  public.velo_save_station_with_instructions(text,text,text,text,double precision,double precision,uuid,uuid,text) from public, anon, authenticated;
grant execute on function velo_private.save_station_with_instructions(text,text,text,text,double precision,double precision,uuid,uuid,text),
  public.velo_save_station_with_instructions(text,text,text,text,double precision,double precision,uuid,uuid,text) to authenticated;
