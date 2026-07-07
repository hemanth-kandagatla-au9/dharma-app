-- Run this entire file in Supabase Dashboard → SQL Editor → New Query
-- v3: Dharma (immutable vow) vs Practice (tracked, gracable discipline)

create extension if not exists "pgcrypto";

-- ---------- PROFILES ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  created_at timestamptz default now()
);

alter table profiles enable row level security;

create policy "profiles are readable by anyone signed in"
  on profiles for select
  using (auth.role() = 'authenticated');

create policy "users can update own profile"
  on profiles for update
  using (auth.uid() = id);

create policy "users can insert own profile"
  on profiles for insert
  with check (auth.uid() = id);

-- ---------- HOUSEHOLDS ----------
create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

create table household_members (
  household_id uuid references households(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role text default 'member',
  joined_at timestamptz default now(),
  primary key (household_id, user_id)
);

alter table households enable row level security;
alter table household_members enable row level security;

create policy "members can view their households"
  on households for select
  using (
    id in (select household_id from household_members where user_id = auth.uid())
  );

create policy "anyone signed in can create a household"
  on households for insert
  with check (auth.uid() = created_by);

create policy "anyone signed in can look up a household by invite code to join"
  on households for select
  using (auth.role() = 'authenticated');

-- security definer function avoids infinite recursion: policies on
-- household_members can't subquery household_members directly under RLS
create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

create policy "members can view membership rows for their households"
  on household_members for select
  using (
    public.is_household_member(household_id)
    or user_id = auth.uid()
  );

create policy "users can add themselves to a household"
  on household_members for insert
  with check (auth.uid() = user_id);

-- ---------- TAGS (user-defined taxonomy, shared by Dharma and Practice) ----------
create table tags (
  id uuid primary key default gen_random_uuid(),
  space text not null check (space in ('personal','shared')),
  owner_id uuid references profiles(id) on delete cascade,
  household_id uuid references households(id) on delete cascade,
  name text not null,
  created_at timestamptz default now(),
  check (
    (space = 'personal' and owner_id is not null and household_id is null) or
    (space = 'shared' and household_id is not null and owner_id is null)
  )
);

create unique index tags_owner_name_uidx on tags(owner_id, lower(name)) where owner_id is not null;
create unique index tags_household_name_uidx on tags(household_id, lower(name)) where household_id is not null;

alter table tags enable row level security;

create policy "owners see their personal tags"
  on tags for select
  using (space = 'personal' and owner_id = auth.uid());

create policy "household members see shared tags"
  on tags for select
  using (space = 'shared' and public.is_household_member(household_id));

create policy "owners insert personal tags"
  on tags for insert
  with check (space = 'personal' and owner_id = auth.uid());

create policy "household members insert shared tags"
  on tags for insert
  with check (space = 'shared' and public.is_household_member(household_id));

create policy "owners update personal tags"
  on tags for update
  using (space = 'personal' and owner_id = auth.uid());

create policy "household members update shared tags"
  on tags for update
  using (space = 'shared' and public.is_household_member(household_id));

create policy "owners delete personal tags"
  on tags for delete
  using (space = 'personal' and owner_id = auth.uid());

create policy "household members delete shared tags"
  on tags for delete
  using (space = 'shared' and public.is_household_member(household_id));

-- ---------- DHARMA: write-once, no tracking, no edit/delete path ever ----------
create table dharmas (
  id uuid primary key default gen_random_uuid(),
  space text not null check (space in ('personal','shared')),
  owner_id uuid references profiles(id),
  household_id uuid references households(id),
  title text not null check (char_length(title) <= 200),
  description text default '' check (char_length(description) <= 4000),
  status text not null default 'active' check (status in ('pending','active')),
  created_by uuid references profiles(id),
  created_at timestamptz default now()
  -- deliberately: no updated_at column, and (see below) no update/delete
  -- RLS policy on this table at all — immutability is enforced by Postgres,
  -- not just withheld in the UI.
);

alter table dharmas enable row level security;

create policy "owners see their personal dharma"
  on dharmas for select
  using (space = 'personal' and owner_id = auth.uid());

create policy "household members see shared dharma"
  on dharmas for select
  using (space = 'shared' and public.is_household_member(household_id));

create policy "owners insert their own personal dharma"
  on dharmas for insert
  with check (space = 'personal' and owner_id = auth.uid() and created_by = auth.uid() and status = 'active');

create policy "household members propose shared dharma"
  on dharmas for insert
  with check (
    space = 'shared'
    and created_by = auth.uid()
    and public.is_household_member(household_id)
    and status = 'pending'
  );

-- NOTE: intentionally no UPDATE or DELETE policy on dharmas, for anyone,
-- ever. The only status transition (pending -> active on full ratification)
-- happens via the security-definer trigger below, not via a client update.

create table dharma_tags (
  dharma_id uuid references dharmas(id) on delete cascade,
  tag_id uuid references tags(id) on delete cascade,
  primary key (dharma_id, tag_id)
);

alter table dharma_tags enable row level security;

create or replace function public.check_dharma_tag_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  t record;
begin
  select * into d from dharmas where id = new.dharma_id;
  select * into t from tags where id = new.tag_id;
  if d.space = 'personal' and (t.owner_id is distinct from d.owner_id or t.space <> 'personal') then
    raise exception 'Tag does not belong to this personal space';
  end if;
  if d.space = 'shared' and (t.household_id is distinct from d.household_id or t.space <> 'shared') then
    raise exception 'Tag does not belong to this household';
  end if;
  return new;
end;
$$;

create trigger dharma_tags_scope_check
  before insert on dharma_tags
  for each row execute function public.check_dharma_tag_scope();

create policy "see tags on dharma you can see"
  on dharma_tags for select
  using (
    dharma_id in (
      select id from dharmas
      where (space = 'personal' and owner_id = auth.uid())
         or (space = 'shared' and public.is_household_member(household_id))
    )
  );

create policy "attach tags when creating a dharma you're creating"
  on dharma_tags for insert
  with check (
    dharma_id in (
      select id from dharmas
      where created_by = auth.uid()
    )
  );

create table dharma_ratifications (
  dharma_id uuid references dharmas(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  ratified_at timestamptz default now(),
  primary key (dharma_id, user_id)
);

alter table dharma_ratifications enable row level security;

create policy "household members see ratifications on their shared dharma"
  on dharma_ratifications for select
  using (
    dharma_id in (
      select id from dharmas where space = 'shared' and public.is_household_member(household_id)
    )
  );

create policy "household members ratify shared dharma"
  on dharma_ratifications for insert
  with check (
    user_id = auth.uid()
    and dharma_id in (
      select id from dharmas where space = 'shared' and public.is_household_member(household_id)
    )
  );

-- the only path by which a dharma's status ever changes: a security-definer
-- trigger, run when a ratification is recorded, not a client-facing update.
create or replace function public.maybe_activate_dharma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  total_members int;
  ratified_count int;
begin
  select * into d from dharmas where id = new.dharma_id;
  if d.space <> 'shared' or d.status <> 'pending' then
    return new;
  end if;
  select count(*) into total_members from household_members where household_id = d.household_id;
  select count(*) into ratified_count from dharma_ratifications where dharma_id = d.id;
  if ratified_count >= total_members then
    update dharmas set status = 'active' where id = d.id;
  end if;
  return new;
end;
$$;

create trigger dharma_ratification_activate
  after insert on dharma_ratifications
  for each row execute function public.maybe_activate_dharma();

-- ---------- PRACTICE: tracked, editable goal, gracable ----------
create table practices (
  id uuid primary key default gen_random_uuid(),
  space text not null check (space in ('personal','shared')),
  owner_id uuid references profiles(id),
  household_id uuid references households(id),
  title text not null check (char_length(title) <= 200),
  description text default '' check (char_length(description) <= 4000),
  goal_type text not null check (goal_type in ('daily','weekly_target')),
  weekly_target_count int check (weekly_target_count is null or weekly_target_count between 1 and 7),
  mala_length int not null default 108 check (mala_length in (21, 108)),
  status text not null default 'active' check (status in ('active','paused','retired')),
  created_by uuid references profiles(id),
  created_at timestamptz default now(),
  check (
    (goal_type = 'daily' and weekly_target_count is null) or
    (goal_type = 'weekly_target' and weekly_target_count is not null)
  )
);

alter table practices enable row level security;

create policy "owners see their personal practices"
  on practices for select
  using (space = 'personal' and owner_id = auth.uid());

create policy "household members see shared practices"
  on practices for select
  using (space = 'shared' and public.is_household_member(household_id));

create policy "owners insert their own personal practices"
  on practices for insert
  with check (space = 'personal' and owner_id = auth.uid() and created_by = auth.uid());

create policy "household members add shared practices"
  on practices for insert
  with check (
    space = 'shared'
    and created_by = auth.uid()
    and public.is_household_member(household_id)
    and status = 'active' -- no ratification: mutual encouragement, active immediately
  );

create policy "owners update their personal practices"
  on practices for update
  using (space = 'personal' and owner_id = auth.uid());

create policy "household members update shared practices"
  on practices for update
  using (space = 'shared' and public.is_household_member(household_id));

create table practice_tags (
  practice_id uuid references practices(id) on delete cascade,
  tag_id uuid references tags(id) on delete cascade,
  primary key (practice_id, tag_id)
);

alter table practice_tags enable row level security;

create or replace function public.check_practice_tag_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
  t record;
begin
  select * into p from practices where id = new.practice_id;
  select * into t from tags where id = new.tag_id;
  if p.space = 'personal' and (t.owner_id is distinct from p.owner_id or t.space <> 'personal') then
    raise exception 'Tag does not belong to this personal space';
  end if;
  if p.space = 'shared' and (t.household_id is distinct from p.household_id or t.space <> 'shared') then
    raise exception 'Tag does not belong to this household';
  end if;
  return new;
end;
$$;

create trigger practice_tags_scope_check
  before insert on practice_tags
  for each row execute function public.check_practice_tag_scope();

create policy "see tags on practices you can see"
  on practice_tags for select
  using (
    practice_id in (
      select id from practices
      where (space = 'personal' and owner_id = auth.uid())
         or (space = 'shared' and public.is_household_member(household_id))
    )
  );

create policy "attach tags when creating a practice you're creating"
  on practice_tags for insert
  with check (
    practice_id in (select id from practices where created_by = auth.uid())
  );

create policy "remove tags from practices you can update"
  on practice_tags for delete
  using (
    practice_id in (
      select id from practices
      where (space = 'personal' and owner_id = auth.uid())
         or (space = 'shared' and public.is_household_member(household_id))
    )
  );

-- ---------- PRACTICE CHECKINS ----------
create table practice_checkins (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid references practices(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  date date not null,
  status text not null check (status in ('done','lapsed','grace')),
  note text default '' check (char_length(note) <= 2000),
  created_at timestamptz default now(),
  unique (practice_id, user_id, date)
);

alter table practice_checkins enable row level security;

create policy "users see their own practice checkins"
  on practice_checkins for select
  using (user_id = auth.uid());

create policy "users insert their own practice checkins"
  on practice_checkins for insert
  with check (user_id = auth.uid());

create policy "users update their own practice checkins"
  on practice_checkins for update
  using (user_id = auth.uid());

-- ---------- PRACTICE REFLECTIONS ----------
create table practice_reflections (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid references practice_checkins(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  note text not null check (char_length(note) <= 2000),
  created_at timestamptz default now()
);

alter table practice_reflections enable row level security;

create policy "users see their own practice reflections"
  on practice_reflections for select
  using (user_id = auth.uid());

create policy "users insert their own practice reflections"
  on practice_reflections for insert
  with check (user_id = auth.uid());
