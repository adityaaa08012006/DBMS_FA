-- =========================================
-- SOCIETY MANAGEMENT SCHEMA (SUPABASE)
-- =========================================
begin;

-- ---------- 1) CORE TABLES ----------

create table if not exists public.society (
  society_id int primary key,
  name text not null,
  location text not null,
  pin varchar(10) not null,
  capacity int not null check (capacity > 0),
  money numeric(14,2) not null default 0
);

-- Council members for each society.
-- user_id links to Supabase auth user (for admin page access via RLS).
create table if not exists public.society_council (
  council_id text primary key,
  society_id int not null references public.society(society_id) on delete cascade,
  user_id uuid unique, -- set after member signs up in auth.users
  created_at timestamptz not null default now()
);

-- Residents, including block-wise storage.
create table if not exists public.residents (
  house_no text primary key,
  block_no text not null,
  owner_name text not null,
  contact varchar(15) not null,
  resident_email text not null,
  type text not null check (type in ('Owner', 'Tenant')),
  maintenance_charges numeric(12,2) not null default 0,
  society_id int not null references public.society(society_id) on delete cascade,
  council_id text references public.society_council(council_id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_roles (
  role_id text primary key,
  role_name text not null unique,
  salary numeric(12,2) not null check (salary >= 0)
);

create table if not exists public.staff (
  staff_id text primary key,
  contact varchar(15) not null,
  address text not null,
  role_id text not null references public.staff_roles(role_id) on delete restrict,
  society_id int not null references public.society(society_id) on delete cascade,
  council_id text references public.society_council(council_id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.amenity_types (
  amenity_type_id text primary key,
  type_name text not null unique,
  management_charges numeric(12,2) not null check (management_charges >= 0)
);

create table if not exists public.amenities (
  code_no text primary key,
  timings text not null,
  amenity_type_id text not null references public.amenity_types(amenity_type_id) on delete restrict,
  society_id int not null references public.society(society_id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Which resident uses which amenity
create table if not exists public.resident_amenities (
  house_no text not null references public.residents(house_no) on delete cascade,
  code_no text not null references public.amenities(code_no) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (house_no, code_no)
);

-- Visitors with target residence + daily tracking
create table if not exists public.visitors (
  visitor_id text primary key,
  name text not null,
  contact varchar(15) not null,
  arrival_time timestamptz not null default now(),
  departure_time timestamptz,
  society_id int not null references public.society(society_id) on delete cascade,
  visiting_house_no text not null references public.residents(house_no) on delete restrict,
  visit_date date generated always as ((arrival_time at time zone 'utc')::date) stored,
  created_at timestamptz not null default now(),
  check (departure_time is null or departure_time >= arrival_time)
);

-- ---------- 2) INDEXES ----------
create index if not exists idx_residents_society_block on public.residents(society_id, block_no);
create index if not exists idx_staff_society on public.staff(society_id);
create index if not exists idx_amenities_society on public.amenities(society_id);
create index if not exists idx_visitors_society_date on public.visitors(society_id, visit_date);

-- ---------- 3) RLS (ADMIN PAGE: COUNCIL ONLY WRITES) ----------
create or replace function public.is_council_member(p_society_id int)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1
    from public.society_council sc
    where sc.society_id = p_society_id
      and sc.user_id = auth.uid()
  );
$$;

alter table public.society enable row level security;
alter table public.society_council enable row level security;
alter table public.residents enable row level security;
alter table public.staff_roles enable row level security;
alter table public.staff enable row level security;
alter table public.amenity_types enable row level security;
alter table public.amenities enable row level security;
alter table public.resident_amenities enable row level security;
alter table public.visitors enable row level security;

-- Read access for authenticated users (adjust as needed)
drop policy if exists p_read_society on public.society;
create policy p_read_society on public.society
for select to authenticated
using (true);

drop policy if exists p_read_residents on public.residents;
create policy p_read_residents on public.residents
for select to authenticated
using (true);

drop policy if exists p_read_staff on public.staff;
create policy p_read_staff on public.staff
for select to authenticated
using (true);

drop policy if exists p_read_staff_roles on public.staff_roles;
create policy p_read_staff_roles on public.staff_roles
for select to authenticated
using (true);

drop policy if exists p_read_amenities on public.amenities;
create policy p_read_amenities on public.amenities
for select to authenticated
using (true);

drop policy if exists p_read_amenity_types on public.amenity_types;
create policy p_read_amenity_types on public.amenity_types
for select to authenticated
using (true);

drop policy if exists p_read_resident_amenities on public.resident_amenities;
create policy p_read_resident_amenities on public.resident_amenities
for select to authenticated
using (true);

drop policy if exists p_read_visitors on public.visitors;
create policy p_read_visitors on public.visitors
for select to authenticated
using (true);

-- Council-only write policies (admin operations)
drop policy if exists p_manage_residents on public.residents;
create policy p_manage_residents on public.residents
for all to authenticated
using (public.is_council_member(society_id))
with check (public.is_council_member(society_id));

drop policy if exists p_manage_staff on public.staff;
create policy p_manage_staff on public.staff
for all to authenticated
using (public.is_council_member(society_id))
with check (public.is_council_member(society_id));

drop policy if exists p_manage_amenities on public.amenities;
create policy p_manage_amenities on public.amenities
for all to authenticated
using (public.is_council_member(society_id))
with check (public.is_council_member(society_id));

drop policy if exists p_manage_visitors on public.visitors;
create policy p_manage_visitors on public.visitors
for all to authenticated
using (public.is_council_member(society_id))
with check (public.is_council_member(society_id));

drop policy if exists p_manage_council on public.society_council;
create policy p_manage_council on public.society_council
for all to authenticated
using (public.is_council_member(society_id))
with check (public.is_council_member(society_id));

-- ---------- 4) SAMPLE DATA ----------
insert into public.society(society_id, name, location, pin, capacity, money)
values (101, 'Signature Park', 'North Ave', '400001', 500, 100000)
on conflict do nothing;

insert into public.society_council(council_id, society_id)
values ('C-01', 101)
on conflict do nothing;

insert into public.residents(
  house_no, block_no, owner_name, contact, resident_email, type, maintenance_charges, society_id, council_id
)
values (
  'H1', 'B1', 'John', '9998887776', 'john@example.com', 'Owner', 2000, 101, 'C-01'
)
on conflict do nothing;

insert into public.staff_roles(role_id, role_name, salary)
values
  ('R1', 'Guard', 5000),
  ('R2', 'Cleaner', 3000)
on conflict do nothing;

insert into public.staff(staff_id, contact, address, role_id, society_id, council_id)
values ('S1', '9898989898', 'NY Street', 'R1', 101, 'C-01')
on conflict do nothing;

insert into public.amenity_types(amenity_type_id, type_name, management_charges)
values
  ('AT1', 'Gym', 500),
  ('AT2', 'Pool', 300)
on conflict do nothing;

insert into public.amenities(code_no, timings, amenity_type_id, society_id)
values ('A1', '06:00-22:00', 'AT1', 101)
on conflict do nothing;

insert into public.resident_amenities(house_no, code_no)
values ('H1', 'A1')
on conflict do nothing;

insert into public.visitors(
  visitor_id, name, contact, arrival_time, departure_time, society_id, visiting_house_no
)
values (
  'V1', 'Sam', '8887776665',
  now(),
  now() + interval '1 hour',
  101,
  'H1'
)
on conflict do nothing;

commit;
