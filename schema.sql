-- Run this entire file in Supabase Dashboard → SQL Editor → New Query
-- v4: Dharma (immutable vow) with built-in tracking (check-ins, grace, consequences)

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

-- ---------- TAGS (user-defined taxonomy for Dharma) ----------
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

-- ---------- MIGRATIONS / EXTENSIONS FOR ADVANCED DHARMA LIFECYCLE ----------

-- Superseded by the staged ratification workflow further down (proposal
-- lock -> scenario challenge -> objection -> voting -> cooling-off), which
-- enforces quorum/veto explicitly instead of "everyone has a row".
drop trigger if exists dharma_ratification_activate on dharma_ratifications;
drop function if exists public.maybe_activate_dharma();

-- Expand dharmas with additional metadata for the wizard and lifecycle
alter table dharmas add column if not exists category text;
alter table dharmas add column if not exists measurability_type text; -- BOOLEAN | THRESHOLD | FREQUENCY | TIME_BOUND
alter table dharmas add column if not exists violation_condition jsonb;
alter table dharmas add column if not exists severity_tiers jsonb not null default '[]';
alter table dharmas add column if not exists exceptions jsonb not null default '[]';
alter table dharmas add column if not exists review_cadence jsonb;
alter table dharmas add column if not exists version int not null default 1;
alter table dharmas add column if not exists parent_dharma_id uuid references dharmas(id);
alter table dharmas add column if not exists retired_at timestamptz;
alter table dharmas add column if not exists retired_reason text;
alter table dharmas add column if not exists household_impact_reviewed boolean not null default false;

-- Remove any pre-migration rows still on the old lowercase statuses (no-op
-- on a fresh install), then swap in the expanded lifecycle constraint.
delete from dharmas where status in ('active', 'pending');

alter table dharmas drop constraint if exists dharmas_status_check;
alter table dharmas add constraint dharmas_status_check
  check (status in ('DRAFT','PROPOSED','UNDER_REVIEW','APPROVED_PENDING','ACTIVE','SUSPENDED','RETIRED','ARCHIVED'));
alter table dharmas alter column status set default 'DRAFT';

-- Inserts now always land as DRAFT — the wizard fills in the rest of the
-- row across several steps, then advance_dharma_status/the ratification
-- workflow moves it forward. Replaces the old 'active'/'pending' checks.
drop policy if exists "owners insert their own personal dharma" on dharmas;
create policy "owners insert their own personal dharma"
  on dharmas for insert
  with check (space = 'personal' and owner_id = auth.uid() and created_by = auth.uid() and status = 'DRAFT');

drop policy if exists "household members propose shared dharma" on dharmas;
create policy "household members propose shared dharma"
  on dharmas for insert
  with check (
    space = 'shared'
    and created_by = auth.uid()
    and public.is_household_member(household_id)
    and status = 'DRAFT'
  );

-- Drafts are mutable by their own creator only — the wizard writes to the
-- row across several steps. The moment status leaves DRAFT this policy no
-- longer matches, so the row freezes again (Proposal Lock), and the DB,
-- not just the UI, is what enforces that.
create policy "creator can edit their own draft dharma"
  on dharmas for update
  using (created_by = auth.uid() and status = 'DRAFT')
  with check (created_by = auth.uid() and status = 'DRAFT');

-- Immutability applies to inscribed dharmas; an unfinished draft was never
-- vowed, so its creator may discard it.
create policy "creator can delete their own draft dharma"
  on dharmas for delete
  using (created_by = auth.uid() and status = 'DRAFT');

-- ---------- Scenario stress-test responses ----------
create table if not exists dharma_scenario_responses (
  id uuid primary key default gen_random_uuid(),
  dharma_id uuid not null references dharmas(id) on delete cascade,
  scenario_text text not null,
  category text,
  source text not null default 'standard_bank', -- standard_bank | custom
  answer text not null check (answer in ('followed','violated','exempt')),
  exemption_reasoning text,
  created_at timestamptz not null default now()
);

alter table dharma_scenario_responses enable row level security;

create policy "see scenario responses on dharma you can see"
  on dharma_scenario_responses for select
  using (
    dharma_id in (
      select id from dharmas
      where (space = 'personal' and owner_id = auth.uid())
         or (space = 'shared' and public.is_household_member(household_id))
    )
  );

create policy "creator adds scenario responses to their own draft dharma"
  on dharma_scenario_responses for insert
  with check (
    dharma_id in (select id from dharmas where created_by = auth.uid() and status = 'DRAFT')
  );

-- ---------- Household governance config ----------
-- Default 'unanimous', not 'majority': with 2 adult members, majority is
-- meaningless (it's always both, or a tie) — shared dharmas should require
-- both partners to agree. Revisit if/when the household grows.
alter table households add column if not exists quorum_type text not null default 'unanimous' check (quorum_type in ('unanimous','majority'));
alter table households add column if not exists veto_enabled boolean not null default true;

-- ---------- Ratification workflow state (one row per shared dharma) ----------
create table if not exists dharma_ratification_state (
  dharma_id uuid primary key references dharmas(id) on delete cascade,
  stage text not null default 'scenario_challenge' check (stage in ('scenario_challenge','objection_window','voting','cooling_off','ratified')),
  stage_started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table dharma_ratification_state enable row level security;

create policy "household members see ratification state"
  on dharma_ratification_state for select
  using (dharma_id in (select id from dharmas where space = 'shared' and public.is_household_member(household_id)));
-- deliberately no insert/update policy: only the security-definer functions
-- below ever write to this table.

-- Restructure ratifications from "one row per user" into a full permanent
-- log of every challenge, objection, and vote, even after ratification.
alter table dharma_ratifications add column if not exists id uuid default gen_random_uuid();
update dharma_ratifications set id = gen_random_uuid() where id is null;
alter table dharma_ratifications alter column id set not null;
alter table dharma_ratifications drop constraint if exists dharma_ratifications_pkey;
alter table dharma_ratifications add constraint dharma_ratifications_pkey primary key (id);

alter table dharma_ratifications add column if not exists vote text check (vote in ('approve','veto'));
alter table dharma_ratifications add column if not exists objection_phase text;
alter table dharma_ratifications add column if not exists created_at timestamptz not null default now();
alter table dharma_ratifications alter column stage set default 'scenario_challenge';
alter table dharma_ratifications drop constraint if exists dharma_ratifications_stage_check;
alter table dharma_ratifications add constraint dharma_ratifications_stage_check
  check (stage in ('scenario_challenge','objection','voting','ratified'));

create unique index if not exists dharma_ratifications_one_vote_per_user
  on dharma_ratifications (dharma_id, user_id) where stage = 'voting';

-- Direct client inserts are no longer allowed — the old "household members
-- ratify shared dharma" policy let anyone insert an arbitrary row, which is
-- exactly what would let a stage or a minimum-duration window be skipped by
-- calling the table directly instead of going through the UI. Every mutation
-- now goes through a security-definer function instead, which is the only
-- place stage order and timing are enforced.
drop policy if exists "household members ratify shared dharma" on dharma_ratifications;

-- ---------- Dharma lifecycle state machine ----------
create or replace function public.advance_dharma_status(p_dharma_id uuid, p_target_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
  allowed boolean := false;
  new_cadence jsonb;
begin
  select * into cur from dharmas where id = p_dharma_id;
  if not found then
    raise exception 'dharma % not found', p_dharma_id;
  end if;
  if cur.created_by <> auth.uid() then
    raise exception 'only the creator may advance this dharma''s status';
  end if;

  if cur.status = 'DRAFT' and p_target_status in ('ACTIVE', 'PROPOSED') then
    if cur.measurability_type is null then
      raise exception 'measurability_type is required before activation';
    end if;
    if cur.violation_condition is null then
      raise exception 'violation_condition is required before activation';
    end if;
    if jsonb_array_length(coalesce(cur.severity_tiers, '[]'::jsonb)) < 4 then
      raise exception 'all four severity tiers (Minor/Moderate/Major/Critical) are required';
    end if;
    if cur.review_cadence is null or cur.review_cadence->>'interval_days' is null then
      raise exception 'a review cadence is required (never is not allowed)';
    end if;
    if p_target_status = 'PROPOSED' and cur.space = 'shared' and not cur.household_impact_reviewed then
      raise exception 'household impact assessment must be acknowledged before proposing';
    end if;
    allowed := true;
  elsif cur.status = 'PROPOSED' and p_target_status in ('UNDER_REVIEW', 'APPROVED_PENDING') then
    allowed := true;
  elsif cur.status in ('UNDER_REVIEW', 'APPROVED_PENDING') and p_target_status = 'ACTIVE' then
    allowed := true;
  elsif cur.status = 'ACTIVE' and p_target_status in ('SUSPENDED', 'UNDER_REVIEW') then
    allowed := true;
  elsif cur.status = 'SUSPENDED' and p_target_status in ('ACTIVE', 'UNDER_REVIEW') then
    allowed := true;
  end if;

  if not allowed then
    raise exception 'Illegal status transition from % to %', cur.status, p_target_status;
  end if;

  if p_target_status = 'PROPOSED' and cur.space = 'shared' then
    insert into dharma_ratification_state (dharma_id) values (p_dharma_id)
      on conflict (dharma_id) do nothing;
  end if;

  -- Recommit after review: push the next review one interval into the future,
  -- or the cadence check would flip it straight back to UNDER_REVIEW.
  new_cadence := cur.review_cadence;
  if p_target_status = 'ACTIVE'
     and cur.status = 'UNDER_REVIEW'
     and cur.review_cadence ? 'interval_days' then
    new_cadence := jsonb_set(
      cur.review_cadence,
      '{next_review_at}',
      to_jsonb(to_char(
        (now() at time zone 'utc') + make_interval(days => (cur.review_cadence->>'interval_days')::int),
        'YYYY-MM-DD"T"HH24:MI:SS"Z"'
      ))
    );
  end if;

  update dharmas set status = p_target_status, review_cadence = new_cadence where id = p_dharma_id;
end;
$$;

-- RETIRED and ARCHIVED are deliberately unreachable from advance_dharma_status
-- above — they only ever happen through retire_dharma (mandatory reason) or
-- amend_dharma (versioned replacement), never a bare status update.
create or replace function public.retire_dharma(p_dharma_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
begin
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'a reason is required to retire a dharma';
  end if;
  select * into cur from dharmas where id = p_dharma_id;
  if not found then
    raise exception 'dharma % not found', p_dharma_id;
  end if;
  if cur.created_by <> auth.uid() then
    raise exception 'only the creator may retire this dharma';
  end if;
  if cur.status not in ('ACTIVE', 'UNDER_REVIEW', 'SUSPENDED') then
    raise exception 'cannot retire a dharma with status %', cur.status;
  end if;
  update dharmas set status = 'RETIRED', retired_at = now(), retired_reason = trim(p_reason) where id = p_dharma_id;
end;
$$;

-- Amendment: never edits the existing row (still write-once/immutable) —
-- it inserts a new versioned draft linked via parent_dharma_id and archives
-- the old row. The new draft goes through the normal wizard/RPC pipeline
-- again before it can become ACTIVE.
create or replace function public.amend_dharma(p_dharma_id uuid, p_new_fields jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
  new_id uuid;
begin
  select * into cur from dharmas where id = p_dharma_id;
  if not found then
    raise exception 'dharma % not found', p_dharma_id;
  end if;
  if cur.created_by <> auth.uid() then
    raise exception 'only the creator may amend this dharma';
  end if;
  if cur.status <> 'UNDER_REVIEW' then
    raise exception 'only a dharma under review can be amended';
  end if;

  insert into dharmas (
    space, owner_id, household_id, title, description, status, created_by, category,
    measurability_type, violation_condition, severity_tiers, exceptions, review_cadence,
    version, parent_dharma_id
  ) values (
    cur.space, cur.owner_id, cur.household_id,
    coalesce(p_new_fields->>'title', cur.title),
    coalesce(p_new_fields->>'description', cur.description),
    'DRAFT', cur.created_by,
    coalesce(p_new_fields->>'category', cur.category),
    coalesce(p_new_fields->>'measurability_type', cur.measurability_type),
    coalesce(p_new_fields->'violation_condition', cur.violation_condition),
    coalesce(p_new_fields->'severity_tiers', cur.severity_tiers),
    coalesce(p_new_fields->'exceptions', cur.exceptions),
    coalesce(p_new_fields->'review_cadence', cur.review_cadence),
    cur.version + 1, cur.id
  ) returning id into new_id;

  update dharmas set status = 'ARCHIVED' where id = p_dharma_id;
  return new_id;
end;
$$;

-- Runs on demand (e.g. dashboard load) rather than requiring pg_cron to be
-- enabled on the project: transitions any ACTIVE dharma whose review cadence
-- has come due into UNDER_REVIEW.
create or replace function public.check_due_reviews(p_user_id uuid)
returns setof dharmas
language sql
security definer
set search_path = public
as $$
  update dharmas
  set status = 'UNDER_REVIEW'
  where created_by = p_user_id
    and status = 'ACTIVE'
    and review_cadence is not null
    and (review_cadence->>'next_review_at') is not null
    and (review_cadence->>'next_review_at')::timestamptz <= now()
  returning *;
$$;

-- ---------- Ratification workflow: scenario challenge round ----------
create or replace function public.submit_scenario_challenge(p_dharma_id uuid, p_scenario_text text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  new_id uuid;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or d.space <> 'shared' then
    raise exception 'not a shared dharma';
  end if;
  if d.created_by = auth.uid() then
    raise exception 'the proposer cannot challenge their own dharma';
  end if;
  if not public.is_household_member(d.household_id) then
    raise exception 'not a household member';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'scenario_challenge' then
    raise exception 'dharma is not in the scenario challenge stage';
  end if;
  insert into dharma_ratifications (dharma_id, user_id, stage, challenge_scenario_text)
  values (p_dharma_id, auth.uid(), 'scenario_challenge', p_scenario_text)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.respond_to_scenario_challenge(p_challenge_id uuid, p_response_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  d record;
begin
  select * into r from dharma_ratifications where id = p_challenge_id and stage = 'scenario_challenge';
  if not found then
    raise exception 'challenge not found';
  end if;
  select * into d from dharmas where id = r.dharma_id;
  if d.created_by <> auth.uid() then
    raise exception 'only the proposer may respond to a challenge';
  end if;
  update dharma_ratifications set response_text = p_response_text where id = p_challenge_id;
end;
$$;

create or replace function public.advance_to_objection_window(p_dharma_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  answered_count int;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'scenario_challenge' then
    raise exception 'not in the scenario challenge stage';
  end if;
  if st.stage_started_at > now() - interval '48 hours' then
    raise exception 'the scenario challenge window must stay open at least 48 hours';
  end if;
  select count(*) into answered_count from dharma_ratifications
    where dharma_id = p_dharma_id and stage = 'scenario_challenge' and response_text is not null;
  if answered_count < 1 then
    raise exception 'at least one scenario challenge must be answered before proceeding';
  end if;
  update dharma_ratification_state set stage = 'objection_window', stage_started_at = now() where dharma_id = p_dharma_id;
end;
$$;

-- ---------- Ratification workflow: objection window ----------
create or replace function public.raise_objection(p_dharma_id uuid, p_wizard_phase text, p_objection_text text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  new_id uuid;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'objection_window' then
    raise exception 'not in the objection window';
  end if;
  if p_wizard_phase is null or length(trim(p_wizard_phase)) = 0 then
    raise exception 'an objection must cite a specific wizard phase';
  end if;
  insert into dharma_ratifications (dharma_id, user_id, stage, objection_phase, response_text)
  values (p_dharma_id, auth.uid(), 'objection', p_wizard_phase, p_objection_text)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.advance_to_voting(p_dharma_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'objection_window' then
    raise exception 'not in the objection window';
  end if;
  if st.stage_started_at > now() - interval '24 hours' then
    raise exception 'the objection window must stay open at least 24 hours';
  end if;
  update dharma_ratification_state set stage = 'voting', stage_started_at = now() where dharma_id = p_dharma_id;
end;
$$;

-- ---------- Ratification workflow: voting (quorum/veto per household) ----------
create or replace function public.cast_vote(p_dharma_id uuid, p_vote text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  h record;
  total_members int;
  approve_count int;
  veto_count int;
  quorum_met boolean := false;
begin
  if p_vote not in ('approve', 'veto') then
    raise exception 'vote must be approve or veto';
  end if;
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'voting' then
    raise exception 'not in the voting stage';
  end if;

  insert into dharma_ratifications (dharma_id, user_id, stage, vote)
  values (p_dharma_id, auth.uid(), 'voting', p_vote)
  on conflict (dharma_id, user_id) where stage = 'voting'
  do update set vote = excluded.vote;

  select * into h from households where id = d.household_id;
  select count(*) into total_members from household_members where household_id = d.household_id;
  select count(*) into approve_count from dharma_ratifications where dharma_id = p_dharma_id and stage = 'voting' and vote = 'approve';
  select count(*) into veto_count from dharma_ratifications where dharma_id = p_dharma_id and stage = 'voting' and vote = 'veto';

  if h.veto_enabled and veto_count > 0 then
    return; -- blocked by veto; stays in voting stage
  end if;

  if h.quorum_type = 'unanimous' then
    quorum_met := approve_count >= total_members;
  else
    quorum_met := approve_count > total_members / 2.0;
  end if;

  if quorum_met then
    update dharma_ratification_state set stage = 'cooling_off', stage_started_at = now() where dharma_id = p_dharma_id;
  end if;
end;
$$;

-- ---------- Ratification workflow: cooling-off + ratification ----------
create or replace function public.finalize_ratification(p_dharma_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  st record;
begin
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'cooling_off' then
    raise exception 'not in the cooling-off stage';
  end if;
  if st.stage_started_at > now() - interval '24 hours' then
    raise exception 'the 24-hour cooling-off period has not elapsed yet';
  end if;
  update dharma_ratification_state set stage = 'ratified' where dharma_id = p_dharma_id;
  update dharmas set status = 'ACTIVE' where id = p_dharma_id and status = 'PROPOSED';
end;
$$;



-- ---------- DHARMA CHECK-INS (tracking lives on the dharma itself) ----------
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

create policy "users see their own dharma checkins"
  on dharma_checkins for select
  using (user_id = auth.uid());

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

create policy "users update their own dharma checkins"
  on dharma_checkins for update
  using (user_id = auth.uid());

-- ---------- DHARMA REFLECTIONS (journal) ----------
create table if not exists dharma_reflections (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid references dharma_checkins(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  note text not null check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

alter table dharma_reflections enable row level security;

create policy "users see their own dharma reflections"
  on dharma_reflections for select
  using (user_id = auth.uid());

create policy "users insert their own dharma reflections"
  on dharma_reflections for insert
  with check (user_id = auth.uid());

-- ---------- VIOLATION DETECTION + CONSEQUENCE EXECUTION ----------
create table if not exists dharma_consequence_events (
  id uuid primary key default gen_random_uuid(),
  dharma_id uuid not null references dharmas(id) on delete cascade,
  checkin_id uuid references dharma_checkins(id) on delete set null,
  tier text not null,
  consequence_type text not null check (consequence_type in ('reflect','cooldown','review_trigger','household_escalation','restorative_action')),
  detail jsonb,
  created_at timestamptz not null default now()
);

alter table dharma_consequence_events enable row level security;

create policy "see consequence events on dharma you can see"
  on dharma_consequence_events for select
  using (
    dharma_id in (
      select id from dharmas
      where (space = 'personal' and owner_id = auth.uid())
         or (space = 'shared' and public.is_household_member(household_id))
    )
  );
-- no insert policy: rows are only ever written by the security-definer
-- trigger below, so RLS default-denies client-side inserts.

-- severity_tiers convention: a jsonb array of
--   { "tier": "Minor"|"Moderate"|"Major"|"Critical",
--     "trigger": { "count": <int> },   -- lapses within a rolling 30-day window
--     "consequence": { "type": "reflect"|"cooldown"|"review_trigger"|"household_escalation"|"restorative_action", ... } }
-- On a lapse, the highest tier whose trigger count is met fires automatically.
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
