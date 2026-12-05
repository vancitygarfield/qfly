create function velo_private.current_repair_staff()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', s.user_id, 'name', p.name)
  from public.velo_staff s
  left join public.velo_profiles p on p.user_id = s.user_id
  where s.user_id = (select auth.uid());
$$;
revoke all on function velo_private.current_repair_staff() from public, anon, authenticated;

alter table velo_private.bike_repairs add column sent_by jsonb;
-- Set the default separately so an existing repair keeps its unknown sender.
alter table velo_private.bike_repairs alter column sent_by set default velo_private.current_repair_staff();
alter table velo_private.bike_repair_history add column sent_by jsonb, add column returned_by jsonb;

create or replace function velo_private.archive_bike_repair()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.velo_bikes where id = old.bike_id) then
    insert into velo_private.bike_repair_history (bike_id, since, note, returned_at, sent_by, returned_by)
    values (old.bike_id, old.since, old.note, greatest(old.since, floor(extract(epoch from clock_timestamp()) * 1000)::bigint),
      old.sent_by, velo_private.current_repair_staff());
  end if;
  return old;
end;
$$;

create or replace function velo_private.bike_repair_history(p_bike text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'since', since, 'note', note, 'returnedAt', returned_at, 'sentBy', sent_by, 'returnedBy', returned_by
    ) order by since desc, returned_at desc nulls first), '[]'::jsonb)
    from (
      select since, note, null::bigint as returned_at, sent_by, null::jsonb as returned_by
      from velo_private.bike_repairs where bike_id = p_bike
      union all
      select since, note, returned_at, sent_by, returned_by from velo_private.bike_repair_history where bike_id = p_bike
    ) repairs
  );
end;
$$;
