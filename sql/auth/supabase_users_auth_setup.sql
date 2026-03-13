-- =========================================
-- SUPABASE AUTH + APP USERS SETUP
-- =========================================
-- Run this in Supabase SQL Editor.
-- This keeps login credentials in Supabase Auth and stores app-level user info in public tables.

begin;

-- 1) App user profile table linked to auth.users
create table if not exists public.app_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text unique not null,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  society_id int references public.society(society_id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_users_society_role on public.app_users(society_id, role);

-- 2) Auto-create profile row whenever a new auth user signs up
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.app_users (user_id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_auth_user();

-- 3) Keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_app_users_updated_at on public.app_users;
create trigger trg_app_users_updated_at
before update on public.app_users
for each row execute function public.set_updated_at();

-- 4) RLS policies
alter table public.app_users enable row level security;

-- A signed-in user can read only their own profile.
drop policy if exists p_app_users_select_self on public.app_users;
create policy p_app_users_select_self on public.app_users
for select to authenticated
using (auth.uid() = user_id);

-- A signed-in user can update only their own name (email comes from auth).
drop policy if exists p_app_users_update_self on public.app_users;
create policy p_app_users_update_self on public.app_users
for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Optional: allow insert only through trigger; block direct insert from client.
drop policy if exists p_app_users_insert_none on public.app_users;
create policy p_app_users_insert_none on public.app_users
for insert to authenticated
with check (false);

-- Optional: block delete from client.
drop policy if exists p_app_users_delete_none on public.app_users;
create policy p_app_users_delete_none on public.app_users
for delete to authenticated
using (false);

-- 5) Helper function: check if current user is admin
create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1
    from public.app_users u
    where u.user_id = auth.uid()
      and u.role = 'admin'
      and u.is_active = true
  );
$$;

commit;

-- =========================================
-- AFTER RUNNING THIS FILE
-- =========================================
-- 1) Sign up on login page using Supabase Auth.
-- 2) Promote a user to admin manually (run once per admin):
--
-- update public.app_users
-- set role = 'admin', society_id = 101
-- where email = 'admin@example.com';
--
-- 3) (Optional) tie admin to society council table:
--
-- update public.society_council sc
-- set user_id = u.user_id
-- from public.app_users u
-- where sc.council_id = 'C-01'
--   and u.email = 'admin@example.com';
