-- MIGRATION: remove Practice entirely — Dharma absorbs tracking.
--
-- Run AFTER migration_dharma_lifecycle.sql. Idempotent.
-- DESTRUCTIVE (deliberate): drops the practices / practice_checkins /
-- practice_reflections / practice_tags tables and ALL their data.
-- Check-ins, grace, and journal reflections now attach directly to dharmas.

-- ---------- 1. Dharma check-ins ----------
create table if not exists dharma_checkins (
  id uuid primary key default gen_random_uuid(),
  dharma_id uuid not null references dharmas(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  date date not null,
  status text not null check (status in ('done','lapsed','grace')),
  note text default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  unique (dharma_id, user_id, date)
);

alter table dharma_checkins enable row level security;

drop policy if exists "users see their own dharma checkins" on dharma_checkins;
create policy "users see their own dharma checkins"
  on dharma_checkins for select
  using (user_id = auth.uid());

drop policy if exists "users insert their own dharma checkins" on dharma_checkins;
create policy "users insert their own dharma checkins"
  on dharma_checkins for insert
  with check (
    user_id = auth.uid()
    and dharma_id in (
      select id from dharmas
      where status = 'ACTIVE'
        and ((space = 'personal' and owner_id = auth.uid())
          or (space = 'shared' and public.is_household_member(household_id)))
    )
  );

drop policy if exists "users update their own dharma checkins" on dharma_checkins;
create policy "users update their own dharma checkins"
  on dharma_checkins for update
  using (user_id = auth.uid());

-- ---------- 2. Dharma reflections (journal) ----------
create table if not exists dharma_reflections (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid references dharma_checkins(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  note text not null check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

alter table dharma_reflections enable row level security;

drop policy if exists "users see their own dharma reflections" on dharma_reflections;
create policy "users see their own dharma reflections"
  on dharma_reflections for select
  using (user_id = auth.uid());

drop policy if exists "users insert their own dharma reflections" on dharma_reflections;
create policy "users insert their own dharma reflections"
  on dharma_reflections for insert
  with check (user_id = auth.uid());

-- ---------- 3. Re-point violation detection at dharma_checkins ----------
drop trigger if exists practice_checkin_violation_check on practice_checkins;

-- consequence events now reference dharma_checkins
alter table dharma_consequence_events drop constraint if exists dharma_consequence_events_checkin_id_fkey;
-- old rows pointed at practice_checkins ids; clear them before re-keying
update dharma_consequence_events set checkin_id = null;
alter table dharma_consequence_events
  add constraint dharma_consequence_events_checkin_id_fkey
  foreign key (checkin_id) references dharma_checkins(id) on delete set null;

create or replace function public.evaluate_dharma_violation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  lapse_count int;
  chosen jsonb := null;
  t jsonb;
begin
  if new.status <> 'lapsed' then
    return new;
  end if;

  select * into d from dharmas where id = new.dharma_id;
  if d.id is null or d.status <> 'ACTIVE' then
    return new;
  end if;

  select count(*) into lapse_count
  from dharma_checkins
  where dharma_id = new.dharma_id
    and user_id = new.user_id
    and status = 'lapsed'
    and date >= (new.date::date - interval '30 days');

  for t in select * from jsonb_array_elements(coalesce(d.severity_tiers, '[]'::jsonb))
  loop
    if (t->'trigger'->>'count')::int <= lapse_count
       and (chosen is null or (t->'trigger'->>'count')::int > (chosen->'trigger'->>'count')::int) then
      chosen := t;
    end if;
  end loop;

  if chosen is null then
    return new;
  end if;

  insert into dharma_consequence_events (dharma_id, checkin_id, tier, consequence_type, detail)
  values (d.id, new.id, chosen->>'tier', chosen->'consequence'->>'type', chosen->'consequence');

  if chosen->'consequence'->>'type' = 'review_trigger' then
    update dharmas set status = 'UNDER_REVIEW' where id = d.id and status = 'ACTIVE';
  end if;

  return new;
end;
$$;

drop trigger if exists dharma_checkin_violation_check on dharma_checkins;
create trigger dharma_checkin_violation_check
  after insert or update on dharma_checkins
  for each row execute function public.evaluate_dharma_violation();

-- ---------- 4. Drop the Practice tables (DESTRUCTIVE) ----------
drop table if exists practice_reflections;
drop table if exists practice_checkins;
drop table if exists practice_tags;
drop table if exists practices;
drop function if exists public.check_practice_tag_scope() cascade;
