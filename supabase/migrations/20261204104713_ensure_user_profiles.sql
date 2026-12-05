create function velo_private.initial_profile_name(metadata jsonb)
returns text language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(metadata -> 'name') = 'string' and length(trim(metadata ->> 'name')) between 2 and 100
      then trim(metadata ->> 'name')
    else 'Велосипедист'
  end;
$$;

-- Signup runs before a user session exists. Use the Auth row ID to create its own profile.
create function velo_private.create_user_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.velo_profiles (user_id, name)
  values (new.id, velo_private.initial_profile_name(new.raw_user_meta_data))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function velo_private.initial_profile_name(jsonb), velo_private.create_user_profile()
  from public, anon, authenticated;

create trigger velo_create_profile_after_signup
  after insert on auth.users
  for each row execute function velo_private.create_user_profile();

insert into public.velo_profiles (user_id, name)
select u.id, velo_private.initial_profile_name(u.raw_user_meta_data)
from auth.users as u
where not exists (select 1 from public.velo_profiles as p where p.user_id = u.id)
on conflict (user_id) do nothing;
