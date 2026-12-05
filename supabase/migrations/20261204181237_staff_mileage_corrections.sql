create table velo_private.mileage_corrections (
  sequence bigint generated always as identity primary key,
  request_id uuid not null unique,
  booking_id uuid not null references public.velo_bookings(id) on delete cascade,
  previous_meters bigint check (previous_meters between 0 and 9007199254740991),
  meters bigint check (meters between 0 and 9007199254740991),
  reason text not null check (length(reason) between 1 and 240),
  changed_at bigint not null,
  staff_id uuid not null,
  staff_name text not null,
  check (previous_meters is distinct from meters)
);
create index mileage_corrections_by_booking on velo_private.mileage_corrections(booking_id, sequence desc);
alter table velo_private.mileage_corrections enable row level security;
revoke all on velo_private.mileage_corrections from public, anon, authenticated;

create function velo_private.staff_mileage_history(p_booking uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare distance bigint;
begin
  if not exists (select 1 from public.velo_staff where user_id = (select auth.uid())) then
    raise exception 'Раздел для сотрудников.' using errcode = '42501';
  end if;
  select distance_meters into distance from public.velo_bookings where id = p_booking;
  if not found then raise exception 'Бронь не найдена.'; end if;
  return jsonb_build_object('distanceMeters', distance, 'corrections', (
    select coalesce(jsonb_agg(jsonb_build_object('id', request_id, 'previousMeters', previous_meters,
      'meters', meters, 'reason', reason, 'changedAt', changed_at, 'staffId', staff_id, 'staffName', staff_name)
      order by sequence desc), '[]'::jsonb)
    from (select * from velo_private.mileage_corrections where booking_id = p_booking order by sequence desc limit 50) recent
  ));
end;
$$;

create function velo_private.correct_mileage(p_booking uuid, p_request uuid, p_expected uuid, p_meters bigint, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
declare actor_name text;
declare booking public.velo_bookings;
declare previous velo_private.mileage_corrections;
declare note text := regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  select coalesce(p.name, '') into actor_name from public.velo_staff s
    left join public.velo_profiles p on p.user_id = s.user_id where s.user_id = actor;
  if not found then raise exception 'Раздел для сотрудников.' using errcode = '42501'; end if;
  if p_request is null then raise exception 'Не удалось распознать исправление. Обновите карточку.'; end if;
  if note is null or length(note) not between 1 and 240 then raise exception 'Укажите причину исправления до 240 символов.'; end if;
  if p_meters < 0 or p_meters > 9007199254740991 then raise exception 'Проверьте пробег.'; end if;
  select * into booking from public.velo_bookings where id = p_booking for update;
  if not found then raise exception 'Бронь не найдена.'; end if;
  if booking.status <> 'returned' then raise exception 'Пробег можно исправить после возврата велосипеда.'; end if;
  select * into previous from velo_private.mileage_corrections where booking_id = p_booking order by sequence desc limit 1;
  if previous.request_id = p_request and previous.staff_id = actor and previous.meters is not distinct from p_meters
    and previous.reason = note then return; end if;
  if previous.request_id is distinct from p_expected then raise exception 'Пробег уже изменили. Обновите карточку.'; end if;
  if booking.distance_meters is not distinct from p_meters then raise exception 'Указанный пробег совпадает с текущим.'; end if;
  insert into velo_private.mileage_corrections(request_id, booking_id, previous_meters, meters, reason, changed_at, staff_id, staff_name)
  values (p_request, p_booking, booking.distance_meters, p_meters, note, floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    actor, actor_name) on conflict (request_id) do nothing;
  if not found then raise exception 'Это исправление уже использовано. Обновите карточку.'; end if;
  update public.velo_bookings set distance_meters = p_meters where id = p_booking;
end;
$$;

create function public.velo_staff_mileage_history(p_booking uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select velo_private.staff_mileage_history(p_booking);
$$;

create function public.velo_correct_mileage(p_booking uuid, p_request uuid, p_expected uuid, p_meters bigint, p_reason text)
returns void language sql security invoker set search_path = '' as $$
  select velo_private.correct_mileage(p_booking, p_request, p_expected, p_meters, p_reason);
$$;

revoke all on function velo_private.staff_mileage_history(uuid), public.velo_staff_mileage_history(uuid),
  velo_private.correct_mileage(uuid, uuid, uuid, bigint, text), public.velo_correct_mileage(uuid, uuid, uuid, bigint, text)
  from public, anon, authenticated;
grant execute on function velo_private.staff_mileage_history(uuid), public.velo_staff_mileage_history(uuid),
  velo_private.correct_mileage(uuid, uuid, uuid, bigint, text), public.velo_correct_mileage(uuid, uuid, uuid, bigint, text)
  to authenticated;
