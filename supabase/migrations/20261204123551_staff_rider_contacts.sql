-- Return only contacts associated with rentals visible to the staff workflow.
create function velo_private.staff_rider_contacts(p_rider_ids uuid[])
returns table (rider_id uuid, rider_name text, rider_email text)
language sql stable security definer set search_path = '' as $$
  select u.id, p.name, nullif(u.email, '')::text
  from auth.users u
  left join public.velo_profiles p on p.user_id = u.id
  where u.id = any(p_rider_ids)
    and exists (select 1 from public.velo_staff s where s.user_id = (select auth.uid()))
    and exists (select 1 from public.velo_bookings b where b.user_id = u.id);
$$;

create function public.velo_staff_rider_contacts(p_rider_ids uuid[])
returns table (rider_id uuid, rider_name text, rider_email text)
language sql stable security invoker set search_path = '' as $$
  select c.rider_id, c.rider_name, c.rider_email
  from velo_private.staff_rider_contacts(p_rider_ids) c;
$$;

revoke all on function velo_private.staff_rider_contacts(uuid[]),
  public.velo_staff_rider_contacts(uuid[]) from public, anon, authenticated;
grant execute on function velo_private.staff_rider_contacts(uuid[]),
  public.velo_staff_rider_contacts(uuid[]) to authenticated;
