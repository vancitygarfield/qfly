create table velo_private.bike_repair_history (
  bike_id text not null,
  since bigint not null,
  note text not null,
  returned_at bigint not null check (returned_at >= since)
);
create index bike_repair_history_by_bike on velo_private.bike_repair_history (bike_id, since desc);
alter table velo_private.bike_repair_history enable row level security;
revoke all on velo_private.bike_repair_history from public, anon, authenticated;

create function velo_private.archive_bike_repair()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  -- Removing a bike from the catalog can also delete its current repair.
  if exists (select 1 from public.velo_bikes where id = old.bike_id) then
    insert into velo_private.bike_repair_history (bike_id, since, note, returned_at)
    values (old.bike_id, old.since, old.note, greatest(old.since, floor(extract(epoch from clock_timestamp()) * 1000)::bigint));
  end if;
  return old;
end;
$$;
revoke all on function velo_private.archive_bike_repair() from public, anon, authenticated;
create trigger archive_bike_repair after delete on velo_private.bike_repairs
for each row execute function velo_private.archive_bike_repair();

create function velo_private.bike_repair_history(p_bike text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('since', since, 'note', note, 'returnedAt', returned_at)
      order by since desc, returned_at desc nulls first), '[]'::jsonb)
    from (
      select since, note, null::bigint as returned_at from velo_private.bike_repairs where bike_id = p_bike
      union all
      select since, note, returned_at from velo_private.bike_repair_history where bike_id = p_bike
    ) repairs
  );
end;
$$;
create function public.velo_bike_repair_history(p_bike text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.bike_repair_history(p_bike);
$$;
revoke all on function velo_private.bike_repair_history(text), public.velo_bike_repair_history(text)
  from public, anon, authenticated;
grant execute on function velo_private.bike_repair_history(text), public.velo_bike_repair_history(text)
  to authenticated;
